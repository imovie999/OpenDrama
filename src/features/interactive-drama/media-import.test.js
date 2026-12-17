import { expect, it, vi } from 'vitest';
import { bindMediaImport } from './media-import.js';

function setup() {
  const panel = document.createElement('div');
  panel.innerHTML = '<input><div><button></button></div>';
  const file = vi.fn();
  const url = vi.fn();
  bindMediaImport(panel, file, url);
  function send(target, type, files, text = '') {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const data = { files, getData: () => text };
    Object.assign(event, type === 'paste' ? { clipboardData: data } : { dataTransfer: data });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { panel, file, url, send };
}

it.each(['paste', 'drop'])('imports files once from cards and empty space on %s', type => {
  const { panel, file, send } = setup();
  const files = [new File([], 'a.mp4'), new File([], 'b.png')];
  expect(send(panel.querySelector('button'), type, files)).toBe(true);
  expect(file.mock.calls).toEqual([[files[0], 0], [files[1], 1]]);
  expect(send(panel, type, [files[0]])).toBe(true);
  expect(file).toHaveBeenCalledTimes(3);
});

it('keeps native text editing and accepts direct video links on the list', () => {
  const { panel, url, send } = setup();
  const link = 'https://example.org/movie.m3u8?x=1';
  expect(send(panel.firstChild, 'paste', [], link)).toBe(false);
  expect(send(panel, 'paste', [], 'ordinary text')).toBe(false);
  expect(send(panel.lastChild, 'paste', [], link)).toBe(true);
  expect(url.mock.calls).toEqual([[link]]);
});

it('lets native paste proceed without triggering canvas shortcuts', () => {
  const { panel } = setup();
  const parent = document.createElement('div');
  parent.append(panel);
  parent.onkeydown = vi.fn();
  const key = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true });
  panel.dispatchEvent(key);
  expect(key.defaultPrevented).toBe(false);
  expect(parent.onkeydown).not.toHaveBeenCalled();
});
