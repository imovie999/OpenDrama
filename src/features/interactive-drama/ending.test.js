import { expect, it, vi } from 'vitest';
import { showEnding } from './ending.js';

it('counts distinct nodes in a loop and rewinds the exact decision occurrence', () => {
  const root = document.createElement('div');
  const nodes = ['a', 'b', 'c', 'd'].map(id => ({ id }));
  const path = ['a', 'b', 'a'].map((id, i) => ({ id, title: id, label: String(i) }));
  const rewind = vi.fn();
  showEnding(root, nodes, nodes[2], path, rewind, vi.fn(), vi.fn());
  expect(root.querySelector('.ending-stats').textContent).toBe('3经过节点75%探索率3关键决定');
  root.querySelectorAll('.ending-step')[2].click();
  expect(path.map(step => step.id)).toEqual(['a', 'b']);
  expect(rewind).toHaveBeenCalledWith('a', 2);
});
