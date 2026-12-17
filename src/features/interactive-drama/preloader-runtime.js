/** Self-contained so the same cache engine can be embedded in exported HTML. */
export function createDramaPreloader(options = {}) {
  const entries = new Map();
  const resources = new Map();
  const objectUrls = new Set();
  let generation = 0;
  let plan = [];
  const keyOf = media => media.reference ? `${media.reference.type}:${media.reference.id}` : media.url;
  const aborted = () => new DOMException('Cache cancelled', 'AbortError');
  function progress() {
    const rows = plan.map(media => entries.get(keyOf(media)));
    const value = { total: rows.length, ready: rows.filter(row => row?.status === 'ready').length, failed: rows.filter(row => row?.status === 'failed').length };
    options.onProgress?.(value);
    return value;
  }
  function blobUrl(blob, playlist = false) {
    const url = URL.createObjectURL(blob);
    objectUrls.add(url);
    return playlist ? `${url}#drama.m3u8` : url;
  }
  async function download(url, signal, ancestors = []) {
    if (ancestors.includes(url) || ancestors.length > 8) throw new Error('Invalid media playlist');
    const existing = resources.get(url);
    if (existing && !existing.signal.aborted) return existing.promise;
    const task = (async () => {
      const response = await fetch(url, { signal, credentials: 'omit', cache: 'no-store' });
      if (!response.ok) throw new Error('Media download failed');
      const blob = await response.blob();
      if (signal.aborted) throw aborted();
      if (!blob.size) throw new Error('Empty media');
      const head = await blob.slice(0, 32).text();
      if (!head.trimStart().startsWith('#EXTM3U')) return blobUrl(blob);
      let manifest = await blob.text();
      if (!manifest.includes('#EXT-X-STREAM-INF') && !manifest.includes('#EXT-X-ENDLIST')) throw new Error('Live streams cannot be fully cached');
      const lines = manifest.split(/\r?\n/);
      for (let index = 0; index < lines.length; index++) {
        const line = lines[index].trim();
        if (!line) continue;
        const next = async relative => {
          const target = new URL(relative, url);
          if (!['http:', 'https:', 'blob:'].includes(target.protocol)) throw new Error('Unsupported media URI');
          return download(target.href, signal, [...ancestors, url]);
        };
        if (!line.startsWith('#')) lines[index] = await next(line);
        else {
          let rewritten = lines[index];
          for (const match of line.matchAll(/URI="([^"]+)"/g)) rewritten = rewritten.replace(match[0], `URI="${await next(match[1])}"`);
          lines[index] = rewritten;
        }
      }
      manifest = lines.join('\n');
      return blobUrl(new Blob([manifest], { type: 'application/vnd.apple.mpegurl' }), true);
    })();
    const resource = { promise: task, signal };
    resources.set(url, resource);
    try { return await task; } catch (error) { if (resources.get(url) === resource) resources.delete(url); throw error; }
  }
  function get(media, force = false) {
    if (!media || media.kind === 'demo') return Promise.resolve(null);
    const key = keyOf(media);
    let old = entries.get(key);
    if (force && old) {
      if (old.status === 'pending') old.controller.abort();
      if (old.source) resources.delete(old.source);
      entries.delete(key); old = null;
    }
    if (old?.status === 'ready') return Promise.resolve(old.url);
    const shared = !force && options.getCached?.(media);
    if (shared) {
      entries.set(key, { status: 'ready', url: shared });
      progress();
      return Promise.resolve(shared);
    }
    if (old?.status === 'pending' && !old.controller.signal.aborted) return old.promise;
    const controller = new AbortController();
    const row = { status: 'pending', controller, url: null, promise: null, source: null };
    entries.set(key, row);
    row.promise = (async () => {
      try {
        let source = options.resolve ? await options.resolve(media, controller.signal) : media.url;
        if (controller.signal.aborted) throw aborted();
        if (!source) throw new Error('Media URL unavailable');
        row.source = source;
        let url;
        try { url = await download(source, controller.signal); }
        catch (error) {
          if (!options.retryDownload || controller.signal.aborted) throw error;
          // A failed signed download gets one new authorization, never an old-URL fallback.
          source = await options.resolve(media, controller.signal);
          if (!source || controller.signal.aborted) throw error;
          row.source = source;
          url = await download(source, controller.signal);
        }
        if (controller.signal.aborted) throw aborted();
        row.url = url;
        row.status = 'ready';
        return url;
      } catch (error) { row.status = 'failed'; throw error; }
      finally { if (entries.get(key) === row) progress(); }
    })();
    return row.promise;
  }
  async function warmAll(nodes, startId) {
    const revision = ++generation;
    const byId = new Map(nodes.map(node => [node.id, node]));
    const ordered = [], visited = new Set(), queue = [startId];
    while (queue.length) {
      const id = queue.shift(), node = byId.get(id);
      if (!node || visited.has(id)) continue;
      visited.add(id); ordered.push(node);
      for (const choice of node.choices || []) if (choice.targetNodeId) queue.push(choice.targetNodeId);
    }
    ordered.push(...nodes.filter(node => !visited.has(node.id)));
    const unique = new Map();
    for (const node of ordered) if (node.media && node.media.kind !== 'demo') unique.set(keyOf(node.media), node.media);
    plan = [...unique.values()];
    progress();
    let cursor = 0;
    async function worker() {
      while (revision === generation && cursor < plan.length) {
        const media = plan[cursor++];
        try { await get(media); } catch (error) { if (error?.name === 'AbortError') throw error; }
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, plan.length) }, worker));
    if (revision !== generation) throw aborted();
    const result = progress();
    if (result.failed) throw Object.assign(new Error('Some media could not be cached'), { progress: result });
    return result;
  }
  function pause() {
    generation++;
    for (const row of entries.values()) if (row.status === 'pending') row.controller.abort();
  }
  function dispose() {
    pause();
    for (const url of objectUrls) URL.revokeObjectURL(url);
    objectUrls.clear(); entries.clear(); resources.clear();
  }
  function peek(media) {
    const row = media && entries.get(keyOf(media));
    return row?.status === 'ready' ? row.url : null;
  }
  return { get, peek, warmAll, pause, dispose };
}
