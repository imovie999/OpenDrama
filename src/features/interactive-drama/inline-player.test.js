import { afterEach, expect, it, vi } from 'vitest';
import { createInlinePlayer } from './inline-player.js';

afterEach(() => vi.restoreAllMocks());

it('loads on demand, isolates canvas gestures and releases the previous preview', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const attach = vi.fn();
  const player = createInlinePlayer(attach);
  const parent = document.createElement('div');
  parent.innerHTML = '<div draggable="true"><div></div></div><div></div>';
  const bin = parent.firstChild.firstChild;
  const node = parent.lastChild;
  parent.onclick = parent.onpointerdown = vi.fn();
  for (const slot of [bin, node]) player.bind(slot, { name: 'clip', url: 'clip.mp4' });
  expect(attach).not.toHaveBeenCalled();
  bin.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(bin.firstChild.draggable).toBe(true);
  bin.dispatchEvent(new Event('pointerup'));
  expect(bin.parentNode.draggable).toBe(true);
  bin.firstChild.click();
  bin.firstChild.click();
  expect(play).toHaveBeenCalledTimes(1);
  expect(bin.querySelector("video").draggable).toBe(true);
  node.firstChild.click();
  expect(parent.onclick).not.toHaveBeenCalled();
  expect(pause).toHaveBeenCalledOnce();
  expect(bin.querySelector('video')).toBeNull();
  expect(node.querySelector('video').controls).toBe(true);
  player.stop(node);
  expect(parent.querySelector('video')).toBeNull();
});

it('disables missing media and allows a retry after playback fails', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(new Error()).mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const player = createInlinePlayer(vi.fn());
  const empty = document.createElement('div');
  player.bind(empty, { name: 'missing' });
  expect(empty.firstChild.disabled).toBe(true);
  const slot = document.createElement('div');
  player.bind(slot, { name: 'clip', url: 'clip.m3u8' });
  slot.firstChild.click();
  await Promise.resolve();
  expect(slot.firstChild.textContent).toContain('重试');
  slot.firstChild.click();
  expect(play).toHaveBeenCalledTimes(2);
});
