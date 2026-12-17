import { standalone } from './choice-timing.js';

export function inspectStory(nodes, durations = new Map()) {
  const issues = [];
  const graph = new Map(nodes.map((n) => [n.id, []]));
  const reverse = new Map(nodes.map((n) => [n.id, []]));
  const starts = nodes.filter((n) => n.isStart);
  function add(node, message, choice, warning = false) {
    issues.push({ node, choice, message, warning });
  }
  if (starts.length !== 1) add(starts[0] || nodes[0], '请设置唯一的故事起点');
  const ends = [];
  for (const node of nodes) {
    const media = node.media;
    if (!media) add(node, '未绑定素材，可使用模拟画面', null, true);
    else if (
      media.missingLocalMedia ||
      media.uploadState === 'failed' ||
      (media.kind !== 'demo' && !media.url && !media.reference)
    )
      add(node, '素材缺失或读取失败');
    const duration = durations.get(media?.url);
    for (const c of node.choices) {
      if (!c.targetNodeId && !standalone(c) && !['delivery', 'panorama'].includes(c.gesture))
        add(node, '分支未连接', c);
      if (c.gesture === 'panorama' && !c.panoramaImage) add(node, '缺少全景图', c);
      for (const target of [c.targetNodeId, c.failTarget].filter(Boolean)) {
        if (!graph.has(target)) add(node, '跳转目标不存在', c);
        else {
          graph.get(node.id).push(target);
          reverse.get(target).push(node.id);
        }
      }
      if (c.timing === 'at' && (c.atSeconds < 0 || c.atSeconds > duration))
        add(node, '触发时间超出视频范围', c);
    }
    if (!graph.get(node.id).length) ends.push(node.id);
  }
  function walk(edges, seeds) {
    const seen = new Set(seeds);
    for (const id of seen) for (const next of edges.get(id)) seen.add(next);
    return seen;
  }
  const reachable = walk(
    graph,
    starts.map((n) => n.id),
  );
  const canExit = walk(reverse, ends);
  for (const node of nodes) {
    if (starts.length && !reachable.has(node.id)) add(node, '从起点无法到达', null, true);
    else if (!canExit.has(node.id)) add(node, '没有通往结局的路径，请确认循环设计', null, true);
  }
  return issues;
}

export function cloneGroup(nodes, uid, dx, dy) {
  const ids = new Map(nodes.map((n) => [n.id, uid('n')]));
  return structuredClone(nodes).map((n) => ({
    ...n,
    id: ids.get(n.id),
    isStart: false,
    title: n.title + ' (副本)',
    x: n.x + dx,
    y: n.y + dy,
    choices: n.choices.map((c) => ({
      ...c,
      id: uid('ch'),
      targetNodeId: ids.get(c.targetNodeId) || c.targetNodeId,
      failTarget: ids.get(c.failTarget) || c.failTarget,
    })),
  }));
}

export function matchesMedia(asset, query, kind, used) {
  if (!asset.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
  if (kind === 'used') return used;
  if (kind === 'unused') return !used;
  return !kind || kind === asset.kind;
}
