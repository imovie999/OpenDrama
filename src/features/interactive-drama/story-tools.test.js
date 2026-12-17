import { expect, it, vi } from 'vitest';
import { cloneGroup, inspectStory, matchesMedia } from './story-tools.js';
import { bindTimeline, triggerTime } from './timeline.js';

const node = (id, choices = []) => ({
  id,
  title: id,
  isStart: id === 'start',
  x: 10,
  y: 100,
  media: { kind: 'demo' },
  choices,
});

it('keeps terminal scenes and self-contained interactions valid', () => {
  expect(
    inspectStory([
      node('start', [
        { gesture: 'delivery' },
        { gesture: 'swipe' },
        { gesture: 'panorama', panoramaImage: 'image' },
      ]),
    ]),
  ).toEqual([]);
  expect(inspectStory([])[0].message).toContain('起点');
});

it('reports invalid links, disconnected scenes, missing media and out-of-range timings', () => {
  const start = node('start', [
    { label: '跳转', targetNodeId: 'lost', timing: 'at', atSeconds: 10 },
    { gesture: 'click' },
  ]);
  start.media = { kind: 'video', url: 'blob:movie' };
  const other = node('other');
  other.media = { missingLocalMedia: true };
  const issues = inspectStory([start, other], new Map([['blob:movie', 8]]));
  expect(issues.map((i) => i.message)).toEqual([
    '跳转目标不存在',
    '触发时间超出视频范围',
    '分支未连接',
    '素材缺失或读取失败',
    '从起点无法到达',
  ]);
  expect(issues[0].choice).toBe(start.choices[0]);
  expect(issues.at(-1).warning).toBe(true);
});

it('treats a closed loop as a warning and recognizes a failure exit', () => {
  const nodes = [node('start', [{ targetNodeId: 'b' }]), node('b', [{ targetNodeId: 'start' }])];
  expect(inspectStory(nodes).filter((i) => i.warning)).toHaveLength(2);
  nodes[1].choices[0].failTarget = 'end';
  nodes.push(node('end'));
  expect(inspectStory(nodes)).toEqual([]);
});

it('copies a group with fresh IDs and maps both internal routes, retaining external targets', () => {
  let id = 0;
  const nodes = [
    node('start', [{ targetNodeId: 'b', failTarget: 'end' }]),
    node('b', [{ failTarget: 'start' }]),
  ];
  const [a, b] = cloneGroup(nodes, (prefix) => prefix + ++id, 50, -30);
  expect(a).toMatchObject({ isStart: false, x: 60, y: 70 });
  expect(a.choices[0]).toMatchObject({ targetNodeId: b.id, failTarget: 'end' });
  expect(b.choices[0].failTarget).toBe(a.id);
  expect(a.choices[0].id).not.toBe(b.choices[0].id);
  expect(nodes[0].choices[0].targetNodeId).toBe('b');
});

it('combines text, type and reference filters', () => {
  const asset = { name: '旅行.MP4', kind: 'video' };
  expect(matchesMedia(asset, ' mp4 ', 'video', false)).toBe(true);
  expect(matchesMedia(asset, '旅行', 'unused', true)).toBe(false);
  expect(matchesMedia(asset, '', 'used', true)).toBe(true);
  expect(matchesMedia(asset, '', 'image', false)).toBe(false);
});

it('uses the playback timing modes and only commits changes at the end of a drag', () => {
  expect(triggerTime({ timing: 'last3s' }, 2)).toBe(0);
  expect(triggerTime({ timing: 'always' }, 5)).toBe(0);
  expect(triggerTime({ timing: 'ended' }, 5)).toBe(5);
  const el = document.createElement('div');
  const video = Object.assign(new EventTarget(), {
    duration: 10,
    dataset: { loadedUrl: 'blob:v' },
    pause: vi.fn(),
  });
  const select = vi.fn();
  const durations = new Map();
  const timeline = bindTimeline(el, video, durations, select);
  const choice = { label: '调查', timing: 'last3s' };
  timeline.update({ media: { kind: 'video', url: 'blob:v' }, choices: [choice] });
  const input = el.querySelector('input');
  expect(input.value).toBe('7');
  input.value = '4.5';
  input.dispatchEvent(new Event('input'));
  expect(video.currentTime).toBe(4.5);
  expect(select).not.toHaveBeenCalled();
  input.dispatchEvent(new Event('change'));
  expect(select).toHaveBeenCalledWith(choice, 4.5);
  expect(durations.get('blob:v')).toBe(10);
  timeline.update(node('end'));
  expect(el.hidden).toBe(true);
});
