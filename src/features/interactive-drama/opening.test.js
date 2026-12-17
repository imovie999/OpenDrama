import { expect, it, vi } from 'vitest';
import { createOpeningCover } from './opening.js';

it('loops the cached start video, cancels a stale show and reuses the source on return', async () => {
  const root = document.createElement('div');
  root.innerHTML = '<h1>开场</h1><p></p><button>开始游玩</button>';
  const media = {kind: 'video'};
  const get = vi.fn().mockResolvedValue('blob:start');
  const opening = createOpeningCover(root, ...root.children, [{id: 'other'}, {id: 'start', media}], 'start', {get});
  const video = root.querySelector('video');
  video.play = vi.fn().mockResolvedValue();
  video.pause = vi.fn();
  const pending = opening.show();
  opening.hide();
  await pending;
  expect(video.hasAttribute('src')).toBe(false);
  await opening.show();
  expect(get).toHaveBeenCalledWith(media);
  expect(video.src).toBe('blob:start');
  expect(video.loop && video.muted && video.playsInline).toBe(true);
  expect(video.play).toHaveBeenCalledOnce();
  opening.hide();
  get.mockClear();
  await opening.show();
  expect(get).not.toHaveBeenCalled();
  expect(video.play).toHaveBeenCalledTimes(2);
});
