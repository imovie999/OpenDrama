import { createFramePreviews } from './frame-previews.js';

export function createInlinePlayer(attach) {
  const previews = createFramePreviews(attach);
  let active;

  function stop(container) {
    if (container) previews.release(container);
    if (!active || (container && !container.contains(active.video))) return;
    const { video, button } = active;
    active = null;
    video.onerror = null;
    video.pause();
    attach(video, null, 'inlineHls');
    video.remove();
    button.hidden = false;
  }

  function bind(slot, media) {
    if (!slot) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.title = media.name;
    button.setAttribute('aria-label', '播放 ' + media.name);
    button.textContent = media.url ? '▶' : '暂无视频';
    button.disabled = !media.url;
    slot.append(button);
    if (media.url) previews.observe(button, media.url);
    for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick', 'keydown']) {
      slot.addEventListener(type, event => event.stopPropagation());
    }
    const card = slot.closest('[draggable="true"]');
    if (card) button.draggable = true;
    button.onclick = () => {
      if (button.hidden || !media.url) return;
      stop();
      const video = document.createElement('video');
      video.controls = true;
      if (card) video.draggable = true;
      video.playsInline = true;
      video.setAttribute('aria-label', media.name);
      active = { video, button };
      button.hidden = true;
      slot.append(video);
      const failed = () => {
        if (active?.video !== video) return;
        stop();
        button.textContent = '播放失败，重试';
      };
      video.onerror = failed;
      const stream = attach(video, media.url, 'inlineHls');
      stream?.on(window.Hls.Events.ERROR, (_, data) => {
        if (data.fatal) failed();
      });
      video.play().catch(failed);
    };
  }

  return { bind, stop };
}
