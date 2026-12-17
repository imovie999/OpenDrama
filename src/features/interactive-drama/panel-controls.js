import './panel-controls.css';

export function bindLinkInput(panel) {
  const toggle = panel.querySelector('[data-url-toggle]');
  const row = panel.querySelector('.media-url');
  const input = row.querySelector('input');
  const submit = row.querySelector('button');
  function expand(open) {
    row.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      input.focus();
      input.select();
    } else toggle.focus();
  }
  toggle.onclick = () => expand(row.hidden);
  input.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      if (event.key === 'Enter') submit.click();
      else expand(false);
    }
  };
  submit.addEventListener('click', () => {
    if (input.value.trim()) expand(false);
  });
}

export function renderBranches(list, choices, nodes, activeId, select, locate) {
  const destinations = new Map(nodes.map((node) => [node.id, node]));
  const scroll = list.scrollTop;
  list.replaceChildren();
  if (!choices.length) {
    const hint = document.createElement('p');
    hint.className = 'pane-note';
    hint.textContent = '添加分支，或从画布节点的蓝点拖出连线。';
    list.append(hint);
    return;
  }

  for (const [i, choice] of choices.entries()) {
    const target = destinations.get(choice.targetNodeId);
    const row = document.createElement('div');
    row.className = 'branch-row';
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.setAttribute('aria-pressed', String(activeId === choice.id));
    const index = document.createElement('small');
    index.textContent = String(i + 1).padStart(2, '0');
    const label = document.createElement('span');
    label.textContent = choice.label || '无文字按键';
    pick.title = label.textContent;
    pick.append(index, label);
    pick.onclick = () => {
      const focused = document.activeElement === pick;
      select(choice.id);
      if (focused) list.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    };
    const link = document.createElement('button');
    link.type = 'button';
    link.disabled = !target;
    link.textContent = target
      ? '→ ' + (target.title || '未命名片段')
      : choice.targetNodeId
        ? '目标缺失'
        : '未连接';
    if (target) {
      link.title = '定位到' + (target.title || '未命名片段');
      link.onclick = () => locate(target);
    }
    row.append(pick, link);
    list.append(row);
  }
  list.scrollTop = scroll;
  const active = list.querySelector('[aria-pressed=true]')?.parentElement;
  if (active && list.clientHeight) {
    if (active.offsetTop < list.scrollTop) list.scrollTop = active.offsetTop;
    else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight;
  }
}
