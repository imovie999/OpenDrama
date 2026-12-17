import { standalone, choiceIsDue, pausesOnReveal } from './choice-timing.js';
import { bindDelivery, bindGesture } from './gesture.js';

export function bindStageDeliveries(video, overlay, choices, jump) {
  const shown = new Set();
  const waiting = new Set();
  const layers = new Set();
  let running = false;

  function reset() {
    running = false;
    overlay.classList.remove('preview-timed-deliveries');
    for (const layer of layers) layer.remove();
    layers.clear();
    waiting.clear();
    shown.clear();
  }

  function reveal() {
    if (!running) return;
    for (const choice of choices()) {
      const interactive = standalone(choice);
      if (!interactive && !(choice.gesture === 'delivery' && choice.timing === 'at')) continue;
      const timings = video.ended ? ['at','always','ended'] : ['at','always'];
      if (video.duration - video.currentTime <= 3) timings.push('last3s');
      if (shown.has(choice.id) || !choiceIsDue(choice, timings, video.currentTime, false)) continue;
      shown.add(choice.id);
      const layer = document.createElement('div');
      layer.className = 'absolute inset-0 pointer-events-none';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'drama-btn absolute pointer-events-auto';
      Object.assign(button.style, {
        left: choice.x + '%', top: choice.y + '%', width: choice.widthPct + '%',
        transform: 'translate(-50%, -50%)', opacity: String(choice.opacity ?? 1)
      });
      layer.append(button);
      overlay.parentElement.append(layer);
      layer.style.zIndex = '26';
      layers.add(layer);
      if (pausesOnReveal(choice)) {
        waiting.add(choice.id);
        video.pause();
      }
      function finish(target) {
        layer.remove();
        layers.delete(layer);
        const wasWaiting = waiting.delete(choice.id);
        if (target) {
          video.pause();
          reset();
          jump(target);
        } else if (wasWaiting && !waiting.size && !video.ended) {
          void video.play().catch(() => {});
        }
      }
      const success = () => finish(choice.targetNodeId);
      if (interactive) {
        bindGesture(button, choice, video, finish);
        button.onclick = success;
      } else bindDelivery(button, choice, layer, success);
    }
  }

  video.addEventListener('play', () => {
    running = true;
    overlay.classList.add('preview-timed-deliveries');
    reveal();
  });
  video.addEventListener('timeupdate', reveal);
  video.addEventListener('seeking', reset);
  video.addEventListener('seeked', () => {
    if (!video.paused) {
      running = true;
      overlay.classList.add('preview-timed-deliveries');
      reveal();
    }
  });
  video.addEventListener('pause', () => { if (!waiting.size && !video.ended) reset(); });
  video.addEventListener('ended', () => {
    if (running) reveal();
  });
  video.addEventListener('emptied', reset);
}
