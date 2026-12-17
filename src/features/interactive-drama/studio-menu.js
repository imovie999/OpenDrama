import './studio-menu.css';

const paths = {
  menu: 'M3 5h18M3 12h18M3 19h18',
  down: 'm6 9 6 6 6-6',
  panel: 'M3 4h18v16H3zM15 4v16',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  inspect: 'M4 3h16v18H4zM8 12l3 3 6-6',
  folder: 'M2 6h7l2 2h11v12H2z',
  plus: 'M12 4v16M4 12h16',
  import: 'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
  export: 'M12 15V2m-5 5 5-5 5 5M4 15v6h16v-6',
  undo: 'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 6 6v3',
  redo: 'm16 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v3',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  paste: 'M8 5H4v16h16V5h-4M8 3h8v4H8z',
  minus: 'M4 12h16',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  layout: 'M9 2h6v5H9zM2 16h6v5H2zm14 0h6v5h-6zM12 7v5m-7 4v-4h14v4',
  play: 'M6 3v18l15-9z',
  flag: 'M5 22V3h14l-3 5 3 5H5',
  next: 'M4 12h16m-6-6 6 6-6 6',
  check: 'm4 12 5 5L20 6',
};

export function bindStudioMenu(root, groups) {
  const toolbar = root.closest('header') || root;
  for (const button of toolbar.querySelectorAll('[data-icon]')) {
    button.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>');
    button.querySelector('path').setAttribute('d', paths[button.dataset.icon]);
  }
  const triggers = [];
  const visibleTrigger = button => {
    for (let el = button; el && el !== toolbar; el = el.parentElement) {
      if (getComputedStyle(el).display === 'none') return false;
    }
    return true;
  };
  const popup = document.createElement('div');
  popup.className = 'studio-popup';
  popup.id = 'studio-popup';
  popup.setAttribute('role', 'menu');
  popup.hidden = true;
  document.body.append(popup);
  let active, hovered, digits = '';
  const close = () => {
    active?.setAttribute('aria-expanded', 'false');
    digits = '';
    active = null;
    hovered = null;
    popup.hidden = true;
    popup.replaceChildren();
  };
  const items = () => [...popup.querySelectorAll('button:enabled')];
  function open(trigger, focus = false, labelName = trigger.dataset.menu) {
    close();
    active = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    popup.setAttribute('aria-label', labelName);
    const entries = [...groups[labelName]()];
    if (trigger.dataset.menu === '菜单' && labelName !== '菜单') {
      entries.unshift({ label: '返回菜单', submenu: '菜单', icon: 'undo' });
    }
    for (const item of entries) {
      if (!item) continue;
      const { label, icon, run, hint, disabled, divider } = item;
      if (divider && popup.childElementCount) popup.append(document.createElement('hr'));
      const row = document.createElement('button');
      row.type = 'button';
      row.setAttribute('role', item.role || 'menuitem');
      if (item.role) row.setAttribute('aria-checked', String(item.checked));
      if (item.submenu) row.setAttribute('aria-haspopup', 'menu');
      row.disabled = !!disabled;
      if (item.number) row.dataset.number = item.number;
      else if (hint) row.setAttribute('aria-keyshortcuts', hint.replace('Ctrl+', 'Control+'));
      row.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span><small></small>';
      row.querySelector('path').setAttribute('d', item.checked ? paths.check : paths[icon] || '');
      row.querySelector('span').textContent = label;
      row.querySelector('small').setAttribute('aria-hidden', 'true');
      row.querySelector('small').textContent = hint || '';
      row.onclick = () => {
        if (item.submenu) return open(trigger, true, item.submenu);
        close();
        trigger.focus({ preventScroll: true });
        run();
      };
      popup.append(row);
    }
    popup.hidden = false;
    position();
    popup.scrollTop = 0;
    if (focus) items()[0]?.focus();
  }
  function position() {
    if (!active) return;
    const rect = active.getBoundingClientRect();
    popup.style.left = Math.max(6, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 6)) + 'px';
    popup.style.top = rect.bottom + 6 + 'px';
  }
  for (const label of Object.keys(groups)) {
    let trigger = [...toolbar.querySelectorAll('[data-menu]')].find(el => el.dataset.menu === label);
    if (!trigger) {
      trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.textContent = label;
      trigger.dataset.menu = label;
      root.append(trigger);
    }
    triggers.push(trigger);
    if (root.contains(trigger) || label === '试玩') {
      const shortcut = 'Alt+' + triggers.length;
      trigger.title ||= label + ' (' + shortcut + ')';
      trigger.setAttribute('aria-keyshortcuts', shortcut);
    }
    trigger.onkeydown = keys;
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-controls', popup.id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.onclick = event => {
      if (active === trigger && hovered !== trigger) close();
      else open(trigger, !event.detail);
    };
    trigger.onpointerenter = event => {
      if (root.contains(active) && root.contains(trigger) && active !== trigger && event.pointerType === 'mouse') {
        open(trigger);
        hovered = trigger;
        trigger.focus({ preventScroll: true });
      }
    };
  }
  function keys(event) {
    const { key, target } = event;
    if (key === 'Tab') return close();
    if (!active && key !== 'ArrowDown') return;
    if (/^[0-9]$/.test(key) && !event.altKey && !event.ctrlKey && !event.metaKey && popup.querySelector('[data-number]')) {
      digits += key;
      let row = popup.querySelector('[data-number="' + digits + '"]');
      if (!row) {
        digits = key;
        row = popup.querySelector('[data-number="' + digits + '"]');
      }
      row?.focus();
      event.preventDefault();
      return;
    }
    digits = '';
    if (key === 'Escape') {
      active.focus();
      close();
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const visible = triggers.filter(visibleTrigger);
      const offset = key === 'ArrowLeft' ? -1 : 1;
      const next = visible[(visible.indexOf(active) + offset + visible.length) % visible.length];
      next.focus();
      open(next, true);
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      if (!active) open(target, true);
      else {
        const rows = items();
        const index = rows.indexOf(target);
        const step = key === 'ArrowDown' ? 1 : -1;
        rows[((index < 0 && step < 0 ? 0 : index) + step + rows.length) % rows.length]?.focus();
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }
  popup.onkeydown = keys;
  document.addEventListener('keydown', event => {
    if (!root.isConnected || event.defaultPrevented || event.isComposing) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable], [role="combobox"]')) return;
    if (document.querySelector('dialog[open], [aria-modal="true"]:not([hidden],.hidden), :is(#stage-modal,#player-modal,#export-modal):not(.hidden)')) return;
    // Existing Ctrl shortcuts retain the editor's context-sensitive canvas/stage behavior.
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      if (active && (event.ctrlKey || event.metaKey) && /^[czyvds]$/i.test(event.key)) close();
      return;
    }
    const key = event.code.replace(/^(Key|Digit)/, '') || event.key.toUpperCase();
    const shortcut = 'Alt+' + (key === 'Equal' ? '=' : key === 'Minus' ? '-' : key);
    const trigger = triggers.find(button => button.getAttribute('aria-keyshortcuts') === shortcut);
    if (trigger) {
      event.preventDefault();
      if (!event.repeat) {
        const compact = toolbar.querySelector('[data-menu="菜单"]');
        open(compact && !visibleTrigger(trigger) ? compact : trigger, true, trigger.dataset.menu);
      }
      return;
    }
    for (const group of Object.values(groups)) {
      const item = group().find(command => command?.hint === shortcut);
      if (!item) continue;
      event.preventDefault();
      if (!item.disabled && !event.repeat) {
        close();
        item.run();
      }
      return;
    }
  }, true);
  document.addEventListener('pointerdown', event => {
    if (active && !active.contains(event.target) && !popup.contains(event.target)) close();
  }, true);
  window.addEventListener('resize', () => {
    if (active && !visibleTrigger(active)) close();
    else position();
  });
  root.parentElement.parentElement.addEventListener('scroll', position);
}
