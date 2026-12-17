import { afterEach, expect, it, vi } from 'vitest';
import template from './editor.html?raw';
import { bindWorkspace, bindZipExport } from './workspace-tools.js';

afterEach(() => {
  localStorage.removeItem('opendrama.layout');
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('switches layouts, restores the saved preference and locates check results', () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
    },
  );
  document.body.innerHTML = template;
  const node = {
    title: '门口',
    id: '1',
    isStart: true,
    media: { kind: 'demo' },
    choices: [{ label: '开门' }],
  };
  const locate = vi.fn();
  const fit = vi.fn();
  const bind = () =>
    bindWorkspace({ nodes: [node] }, locate, fit, vi.fn(), new Set(), vi.fn(), new Map());
  const get = (id) => document.getElementById(id);
  const dialog = get('node-finder');
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
  };
  const tools = bind();
  expect(get('quick-export').closest('header')).not.toBeNull();
  const onExport = vi.fn();
  get('btn-export-share').onclick = onExport;
  get('quick-export').click();
  expect(onExport).toHaveBeenCalledOnce();
  expect(get('workspace').dataset.layout).toBe('dock');
  tools.changeMode('free');
  expect(get('workspace').dataset.layout).toBe('free');
  tools.changeMode('focus');
  expect(fit).toHaveBeenCalledTimes(2);
  bind();
  expect(get('workspace').dataset.layout).toBe('focus');
  get('check-story').click();
  expect(get('finder-results')).toHaveTextContent('分支未连接');
  get('finder-results').firstChild.click();
  expect(locate).toHaveBeenCalledWith(node, node.choices[0]);
  get('find-node').click();
  const query = get('node-finder').querySelector('input');
  query.value = '没有';
  query.dispatchEvent(new Event('input'));
  expect(get('finder-results')).toHaveTextContent('没有匹配项');
  query.value = '开门';
  query.dispatchEvent(new Event('input'));
  const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
  query.dispatchEvent(enter);
  expect(enter.defaultPrevented).toBe(true);
  expect(get('node-finder').open).toBe(false);
  expect(locate).toHaveBeenLastCalledWith(node, undefined);
});

it('prevents repeated downloads while preparing and restores controls after refusal', async () => {
  document.body.innerHTML = template;
  const build = vi.fn(() => ({
    passages: [{ title: '素材', media: { url: 'blob:temp', reference: { id: 'private' } } }],
  }));
  bindZipExport(build);
  const button = document.getElementById('download-zip');
  const result = button.onclick();
  expect(button.disabled).toBe(true);
  expect(document.getElementById('zip-status')).toHaveTextContent('正在准备');
  await button.onclick();
  await result;
  expect(build).toHaveBeenCalledTimes(1);
  expect(button.disabled).toBe(false);
  expect(document.getElementById('zip-status')).toHaveTextContent('重新绑定');
});
