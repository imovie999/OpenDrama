import { afterEach, expect, it, vi } from 'vitest';
import template from './editor.html?raw';
import { bindLinkInput, renderBranches } from './panel-controls.js';

afterEach(() => document.body.replaceChildren());

it.each(['media-panel', 'inspector-panel'])(
  'shows optional link controls in %s and handles keyboard submission',
  (id) => {
    document.body.innerHTML = template;
    const panel = document.getElementById(id);
    bindLinkInput(panel);
    const toggle = panel.querySelector('[data-url-toggle]');
    const row = panel.querySelector('.media-url');
    const input = row.querySelector('input');
    const apply = vi.fn();
    row.querySelector('button').onclick = apply;
    expect(row.hidden).toBe(true);
    toggle.click();
    expect(document.activeElement).toBe(input);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    input.value = 'https://example.org/movie.mp4';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true }));
    expect(apply).not.toHaveBeenCalled();
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(apply).toHaveBeenCalledOnce();
    expect(row.hidden).toBe(true);
    toggle.click();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.activeElement).toBe(toggle);
    expect(apply).toHaveBeenCalledOnce();
  },
);

it('uses one shared editor and separate actions to choose a branch or locate its destination', () => {
  const list = document.createElement('div');
  const target = { id: 'b', title: '出口' };
  const pick = vi.fn(),
    locate = vi.fn();
  const choices = [
    { id: '1', label: '<打开>', targetNodeId: 'b' },
    { id: '2', label: '', targetNodeId: 'missing' },
  ];
  renderBranches(list, choices, [target], '1', pick, locate);
  expect(list.querySelector('input, drama-select')).toBeNull();
  expect(list.querySelector('[aria-pressed=true]')).toHaveTextContent('<打开>');
  const [first, second] = list.children;
  first.lastChild.click();
  expect(locate).toHaveBeenCalledWith(target);
  expect(pick).not.toHaveBeenCalled();
  second.firstChild.click();
  expect(pick).toHaveBeenCalledWith('2');
  expect(second.lastChild).toBeDisabled();
  expect(second).toHaveTextContent('目标缺失');
  renderBranches(list, [], [], null, pick, locate);
  expect(list.querySelector('button')).toBeNull();
  expect(list).toHaveTextContent('添加分支');
});
