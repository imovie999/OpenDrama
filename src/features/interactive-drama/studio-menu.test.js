import { expect, it, vi } from 'vitest';
import { bindStudioMenu } from './studio-menu.js';

it('switches menus, skips disabled actions, restores focus and updates commands on reopen', () => {
  document.body.innerHTML = '<header><div><nav></nav></div></header>';
  const root = document.querySelector('nav');
  const run = vi.fn();
  let disabled = true;
  bindStudioMenu(root, {
    文件: () => [null, { label: '导入', run }],
    编辑: () => [{ label: '撤销', disabled, run }, { label: '<片段>', run }],
  });
  const popup = document.querySelector('[role=menu]');
  const key = value => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
  root.firstChild.focus();
  key('ArrowDown');
  expect(document.activeElement.textContent).toBe('导入');
  key('ArrowRight');
  expect(document.activeElement.textContent).toBe('<片段>');
  popup.firstChild.click();
  expect(run).not.toHaveBeenCalled();
  key('Escape');
  expect(popup.hidden).toBe(true);
  expect(document.activeElement).toBe(root.lastChild);
  disabled = false;
  root.lastChild.click();
  window.dispatchEvent(new Event('resize'));
  expect(popup.hidden).toBe(false);
  popup.firstChild.click();
  expect(run).toHaveBeenCalledOnce();
  expect(popup.hidden).toBe(true);
  root.firstChild.click();
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(popup.hidden).toBe(true);
});

it('opens menus by number, runs enabled shortcuts once and skips text editing', () => {
  document.body.innerHTML = '<header><div><nav></nav></div></header><input>';
  const root = document.querySelector('nav');
  const run = vi.fn();
  bindStudioMenu(root, {
    导航: () => [
      { label: '定位起点', hint: 'Alt+S', run },
      { label: '不可用', hint: 'Alt+U', disabled: true, run },
      { label: '第一段', number: 1, run },
      { label: '第十二段', number: 12, run },
    ],
  });
  const alt = (key, repeat = false) => document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { key, altKey: true, repeat, bubbles: true, cancelable: true })
  );
  alt('1');
  expect(document.activeElement.textContent).toContain('定位起点');
  for (const key of ['1', '2']) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  expect(document.activeElement.textContent).toBe('第十二段');
  alt('u');
  alt('s', true);
  expect(run).not.toHaveBeenCalled();
  alt('s');
  expect(run).toHaveBeenCalledOnce();
  document.querySelector('input').focus();
  alt('s');
  expect(run).toHaveBeenCalledOnce();
});

it('routes compact menu commands and shortcuts through the visible trigger', () => {
  document.body.innerHTML = '<header><nav style="display:none"></nav><button data-menu="菜单"></button><button data-menu="试玩"></button></header>';
  const run = vi.fn();
  const root = document.querySelector('nav');
  bindStudioMenu(root, {
    视图: () => [{ label: '小地图', run }],
    试玩: () => [{ label: '从选中片段试玩', run }],
    菜单: () => [{ label: '视图', submenu: '视图' }],
  });
  const compact = document.querySelector('[data-menu="菜单"]');
  const play = document.querySelector('[data-menu="试玩"]');
  const popup = document.querySelector('[role=menu]');
  compact.click();
  popup.firstChild.click();
  expect(popup.lastChild).toHaveTextContent('小地图');
  popup.firstChild.click();
  expect(popup.firstChild).toHaveTextContent('视图');
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '1', altKey: true, bubbles: true }));
  expect(compact).toHaveAttribute('aria-expanded', 'true');
  popup.lastChild.click();
  expect(document.activeElement).toBe(compact);
  play.click();
  expect(popup).toHaveTextContent('从选中片段试玩');
  popup.firstChild.click();
  expect(run).toHaveBeenCalledTimes(2);
});
