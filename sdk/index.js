const channel = "opendrama/v1";

export function createStudio({ container, src, onReady, onError, adapter }) {
  const url = new URL(src, location.href);
  if (url.origin !== location.origin || !/^https?:$/.test(url.protocol))
    throw new Error("Studio requires a same-origin URL");
  const frame = document.createElement("iframe");
  frame.title = "互动剧工作台";
  frame.allowFullscreen = true;
  frame.allow = "fullscreen; clipboard-write";
  frame.style.cssText = "display:block;width:100%;height:100%;border:none";
  const pending = new Map();
  const post = (data) =>
    frame.contentWindow?.postMessage({ channel, ...data }, url.origin);
  const timeout = setTimeout(() => onError?.(), 30000);
  function receive(e) {
    if (
      e.source !== frame.contentWindow ||
      e.origin !== url.origin ||
      e.data?.channel !== channel
    )
      return;
    if (e.data.type === "ready") {
      clearTimeout(timeout);
      onReady?.(
        typeof e.data.project === "string" ? e.data.project : undefined,
      );
    } else if (e.data.type === "result") {
      pending.get(e.data.id)?.(e.data.ok === true);
    }
  }
  function command(type, file) {
    return new Promise((resolve, reject) => {
      if (!frame.isConnected) return reject(new Error("Studio disconnected"));
      const id = crypto.randomUUID();
      const timer = setTimeout(() => finish(false), 10000);
      function finish(ok) {
        pending.delete(id);
        clearTimeout(timer);
        if (ok) resolve();
        else reject(new Error("Studio command failed"));
      }
      pending.set(id, finish);
      post({ id, type, file });
    });
  }
  window.addEventListener("message", receive);
  if (adapter) {
    url.searchParams.set("hosted", "1");
    frame.onload = async () => {
      if (!frame.isConnected) return;
      try {
        const runtime = frame.contentWindow.openDramaStudio;
        if (!runtime || runtime.document !== frame.contentDocument)
          throw new Error("Invalid Studio runtime");
        clearTimeout(timeout);
        await adapter(runtime);
      } catch {
        if (frame.isConnected) onError?.();
      }
    };
  }
  frame.src = url.href;
  container.append(frame);
  return {
    preview: () => command("preview"),
    importFile: (file) => command("import", file),
    destroy() {
      clearTimeout(timeout);
      window.removeEventListener("message", receive);
      for (const finish of pending.values()) finish(false);
      frame.onload = null;
      frame.remove();
    },
  };
}
