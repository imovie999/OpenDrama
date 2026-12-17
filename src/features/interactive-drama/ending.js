export function showEnding(root, nodes, node, decisions, rewind, exit, restart) {
  root.replaceChildren();
  const add = (parent, tag, text, className) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    parent.append(el);
    return el;
  };
  const main = add(root, 'section', '', 'ending-content');
  const badge = add(main, 'div', '☠', 'ending-icon');
  badge.setAttribute('aria-hidden', 'true');
  add(main, 'strong', node.title?.match(/坏结局|好结局|隐藏结局|普通结局/)?.[0] || '剧情结局');
  add(main, 'h2', node.title || '未命名结局');
  if (node.media?.desc) add(main, 'p', node.media.desc);
  const visited = new Set([...decisions.map(step => step.id), node.id]);
  const stats = add(main, 'div', '', 'ending-stats');
  for (const [value, label] of [[visited.size, '经过节点'], [Math.round(100 * visited.size / nodes.length) + '%', '探索率'], [decisions.length, '关键决定']]) {
    const item = add(stats, 'div', '');
    add(item, 'b', value);
    add(item, 'small', label);
  }
  if (decisions.length) {
    const card = add(main, 'div', '', 'ending-card');
    add(card, 'b', '关键决定');
    add(card, 'small', '点任意一步，回到那里重新选');
    decisions.forEach((step, index) => {
      const row = add(card, 'button', '', 'ending-step');
      row.type = 'button';
      add(row, 'i', index + 1);
      const copy = add(row, 'span', '');
      add(copy, 'small', step.title || '未命名片段');
      add(copy, 'b', step.label);
      add(row, 'small', '↶ 回到这里');
      row.onclick = () => { decisions.splice(index); rewind(step.id, index); };
    });
  }
  const leave = add(main, 'button', '×　退出', 'ending-exit');
  leave.type = 'button';
  leave.onclick = exit;
  const reset = add(main, 'button', '↻ 重新开始', 'ending-reset');
  reset.type = 'button';
  reset.onclick = restart;
  root.scrollTop = 0;
}
