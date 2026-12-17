import { expect, it } from 'vitest';
import { arrangeNodes, dockSizes, snapAxis } from './canvas-layout.js';

it('keeps enough canvas visible when a saved desktop layout opens on a smaller screen', () => {
  const preference = { library: 450, detail: 560 };
  for (const width of [1000, 1100, 1280, 1600]) {
    const { library, detail } = dockSizes(width, preference);
    expect(width - library - detail).toBeGreaterThanOrEqual(360);
    expect(library).toBeGreaterThanOrEqual(282);
    expect(detail).toBeGreaterThanOrEqual(352);
  }
  expect(dockSizes(1600, preference)).toEqual(preference);
  expect(dockSizes(1920, {})).toEqual({ library: 334, detail: 414 });
});

const dimensions = (n) => [n.width, n.height];

it('aligns different sizes without changing the other axis, ignoring no-op updates', () => {
  const nodes = [
    { x: 10, y: 10, width: 80, height: 50 },
    { x: 120, y: 60, width: 40, height: 30 },
  ];
  expect(arrangeNodes(nodes, dimensions, 'x', '1')).toBe(true);
  expect(nodes.map((n) => n.x)).toEqual([80, 120]);
  expect(arrangeNodes(nodes, dimensions, 'x', '1')).toBe(false);
  expect(arrangeNodes(nodes, dimensions, 'y', '0.5')).toBe(true);
  expect(nodes.map((n) => n.y)).toEqual([25, 35]);
  expect(nodes.map((n) => n.x)).toEqual([80, 120]);
  expect(arrangeNodes(nodes, dimensions, 'x', 'space')).toBe(false);
});

it('distributes by edge gaps in position order without reordering story data', () => {
  const nodes = [
    { x: 320, width: 80 },
    { x: 10, width: 90 },
    { x: 210, width: 40 },
  ];
  arrangeNodes(nodes, dimensions, 'x', 'space');
  expect(nodes.map((n) => n.x)).toEqual([320, 10, 190]);
  for (const n of nodes) n.x = 0;
  arrangeNodes(nodes, dimensions, 'x', 'space');
  expect(nodes.map((n) => n.x)).toEqual([0, 104, 218]);
});

it('shows the nearest matching edge or center, including a guide at zero', () => {
  expect(
    snapAxis(
      3,
      80,
      [
        [6, 80],
        [0, 80],
        [4, 80],
      ],
      5,
    ),
  ).toEqual({ position: 4, guide: 4 });
  expect(snapAxis(42, 20, [[0, 100]], 5)).toEqual({ position: 40, guide: 50 });
  expect(snapAxis(-2, 40, [[0, 20]], 5)).toEqual({ position: 0, guide: 0 });
  expect(snapAxis(2, 40, [[0, 20]], 0)).toEqual({ position: 2 });
});
