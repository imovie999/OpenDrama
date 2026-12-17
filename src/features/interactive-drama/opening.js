export function createOpeningCover(root, title, status, button, nodes, startId, cache) {
  const start = nodes.find(node => node.id === startId);
  const media = start?.media;
  const video = document.createElement('video');
  video.className = 'opening-video';
  video.loop = video.muted = video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  const content = document.createElement('section');
  content.className = 'opening-copy';
  const description = document.createElement('p');
  description.textContent = media?.desc || '';
  const stats = document.createElement('div');
  stats.className = 'opening-stats';
  const ids = new Set(nodes.map(node => node.id));
  const counts = nodes.map(node => (node.choices || []).filter(choice => ids.has(choice.targetNodeId)).length);
  for (const label of [nodes.length + ' 个节点', counts.filter(n => n > 1).length + ' 个分支点', counts.filter(n => !n).length + ' 个结局']) {
    const badge = document.createElement('span');
    badge.textContent = label;
    stats.append(badge);
  }
  // Keep the loading indicator and its existing status element together.
  const progress = Array.from(root.children).filter(el => el === status || el.contains(status) || el.tagName === 'PROGRESS');
  content.append(title, description, ...progress, button, stats);
  root.replaceChildren(video, content);
  root.classList.add('opening-cover');
  let hls;
  let version = 0;
  return {
    async show() {
      if (media?.kind !== 'video') return;
      const request = ++version;
      try {
        if (!video.hasAttribute('src') && !hls) {
          const url = await cache.get(media);
          if (request !== version || !url) return;
          if (url.includes('.m3u8') && window.Hls?.isSupported()) {
            hls = new window.Hls();
            hls.loadSource(url);
            hls.attachMedia(video);
          } else video.src = url;
        }
        await video.play();
      } catch { /* The cover remains usable when the preview is unavailable. */ }
    },
    hide() { version++; video.pause(); },
    dispose() { version++; video.pause(); hls?.destroy(); video.removeAttribute('src'); },
  };
}
