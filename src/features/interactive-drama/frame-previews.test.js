import { afterEach, expect, it, vi } from 'vitest';
import { createFramePreviews } from './frame-previews.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('decodes a visible video once for both previews, releases it and reuses the frame', () => {
  let intersect;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { intersect = callback; }
    observe() {}
    unobserve() {}
  });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage });
  const attach = vi.fn();
  const previews = createFramePreviews(attach);
  const buttons = [1, 2, 3].map(() => document.body.appendChild(document.createElement('button')));
  buttons.forEach(button => previews.observe(button, 'clip.mp4'));
  const entries = buttons.map(target => ({ target, isIntersecting: true }));
  expect(attach).not.toHaveBeenCalled();
  intersect(entries.slice(0, 2));
  expect(attach).toHaveBeenCalledOnce();
  const [video, , key] = attach.mock.calls[0];
  expect(video.paused).toBe(true);
  Object.defineProperties(video, { videoWidth: { value: 1920 }, videoHeight: { value: 1080 } });
  video.dispatchEvent(new Event('loadeddata'));
  expect(attach).toHaveBeenLastCalledWith(video, null, key);
  intersect(entries.slice(2));
  expect(attach).toHaveBeenCalledTimes(2);
  expect(drawImage).toHaveBeenCalledTimes(4);
  for (const button of buttons) {
    expect(button.firstChild.width).toBe(480);
    expect(button.firstChild.height).toBe(270);
  }
});
