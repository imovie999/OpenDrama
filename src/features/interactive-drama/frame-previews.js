export function createFramePreviews(attach) {
  const frames = new Map();
  const pending = new Map();
  const waiting = new Map();
  let loading = 0;

  function paint(button, frame) {
    if (!button.isConnected) return;
    const canvas = frame.cloneNode();
    canvas.getContext('2d').drawImage(frame, 0, 0);
    canvas.setAttribute('aria-hidden', 'true');
    button.prepend(canvas);
  }

  function pump() {
    while (loading < 3 && waiting.size) {
      const [url, buttons] = waiting.entries().next().value;
      waiting.delete(url);
      if (!buttons.some(button => button.isConnected)) continue;
      pending.set(url, buttons);
      loading++;
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      const key = Symbol('preview');
      const timer = setTimeout(finish, 15000);
      function finish() {
        if (pending.get(url) !== buttons) return;
        clearTimeout(timer);
        pending.delete(url);
        loading--;
        video.onloadeddata = video.onerror = null;
        attach(video, null, key);
        pump();
      }
      video.onerror = finish;
      video.onloadeddata = () => {
        try {
          if (!video.videoWidth || !video.videoHeight) return;
          const frame = document.createElement('canvas');
          const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
          frame.width = Math.max(1, Math.round(video.videoWidth * scale));
          frame.height = Math.max(1, Math.round(video.videoHeight * scale));
          frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
          if (frames.size >= 64) frames.delete(frames.keys().next().value);
          frames.set(url, frame);
          buttons.forEach(button => paint(button, frame));
        } finally {
          finish();
        }
      };
      const stream = attach(video, url, key);
      stream?.on(window.Hls.Events.ERROR, (_, data) => {
        if (data.fatal) finish();
      });
    }
  }

  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const { target: button, isIntersecting } of entries) {
      if (!isIntersecting || !button.isConnected) continue;
      observer.unobserve(button);
      const url = sources.get(button);
      if (frames.has(url)) paint(button, frames.get(url));
      else {
        const buttons = pending.get(url) || waiting.get(url);
        if (buttons) buttons.push(button);
        else waiting.set(url, [button]);
      }
    }
    pump();
  });
  const sources = new WeakMap();
  return {
    observe(button, url) {
      sources.set(button, url);
      observer?.observe(button);
    },
    release(container) {
      container.querySelectorAll('.inline-player > button').forEach(button => observer?.unobserve(button));
    },
  };
}
