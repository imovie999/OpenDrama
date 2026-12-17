import { arrangeNodes, bindDockWidths } from './canvas-layout.js';
import { inspectStory } from './story-tools.js';
import './workspace-tools.css';

const byId = (id) => document.getElementById(id);

export function bindWorkspace(state, locate, fit, render, selected, dimensions, durations, commit) {
  const root = byId('workspace');
  const viewport = byId('canvas-viewport');
  bindDockWidths(root);
  const arrange = byId('arrange-tools');
  arrange.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const nodes = state.nodes.filter((n) => selected.has(n.id));
    if (arrangeNodes(nodes, dimensions, button.dataset.axis, button.dataset.align)) {
      commit();
      render();
    }
  };
  const map = byId('overview-map');
  const dialog = byId('node-finder');
  const query = dialog.querySelector('input');
  const results = byId('finder-results');
  const check = () => inspectStory(state.nodes, durations);
  function applyMode(mode) {
    root.dataset.layout = mode;
    delete root.dataset.drawer;
    for (const button of document.querySelectorAll('.drawer-toggle')) button.hidden = mode !== 'dock';
  }
  let saved;
  try {
    saved = localStorage.getItem('opendrama.layout');
  } catch {
    /* use default */
  }
  applyMode(['free', 'focus'].includes(saved) ? saved : 'dock');
  function changeMode(mode) {
    applyMode(mode);
    try {
      localStorage.setItem('opendrama.layout', mode);
    } catch {
      /* session only */
    }
    render();
    fit();
  }
  byId('drawer-media').onclick = () => {
    if (byId('media-panel').classList.contains('hidden')) byId('btn-toggle-media-panel').click();
    root.dataset.drawer = root.dataset.drawer === 'media' ? '' : 'media';
  };
  byId('drawer-detail').onclick = () => {
    if (root.dataset.drawer === 'detail') {
      delete root.dataset.drawer;
      return;
    }
    const n = state.nodes.find((n) => n.id === state.selectedNodeId);
    if (!n) {
      byId('find-node').click();
      return;
    }
    if (!byId('inspector-panel')) locate(n);
    root.dataset.drawer = 'detail';
  };
  byId('quick-export').onclick = () => byId('btn-export-share').click();
  byId('finder-close').onclick = () => dialog.close();
  function find(title, rows, action = locate) {
    byId('finder-title').textContent = title;
    query.value = '';
    query.oninput = () => {
      results.replaceChildren();
      for (const { node, choice, message, warning } of rows) {
        const name = node?.title || '未命名片段';
        if (
          ![name, node?.media?.name, message, ...(node?.choices || []).map((c) => c.label)]
            .join(' ')
            .toLowerCase()
            .includes(query.value.trim().toLowerCase())
        )
          continue;
        const item = document.createElement('button');
        item.disabled = !node;
        item.textContent = message
          ? (warning ? '提醒 · ' : '错误 · ') +
            message +
            (node ? ' — ' + name : '') +
            (choice ? ' / ' + (choice.label || '无文字选项') : '')
          : name + (node.media ? ' · ' + node.media.name : '');
        item.onclick = () => {
          dialog.close();
          action(node, choice);
        };
        results.append(item);
      }
      if (!results.childElementCount) results.textContent = rows.length ? '没有匹配项' : '暂无记录';
    };
    query.oninput();
    query.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        results.querySelector('button')?.click();
      }
    };
    dialog.showModal();
    query.focus();
  }
  byId('find-node').onclick = () =>
    find(
      '查找片段',
      state.nodes.map((node) => ({ node })),
    );
  byId('check-story').onclick = () => {
    const issues = check();
    find(issues.length ? '剧情检查 · ' + issues.length + ' 项' : '剧情检查 · 未发现问题', issues);
  };
  byId('export-check').onclick = () => {
    byId('btn-close-export').click();
    byId('check-story').click();
  };

  let frame, bounds, drag;
  function draw() {
    frame = 0;
    const nodes = state.nodes;
    map.hidden = !nodes.length || byId('toggle-map').ariaPressed === 'false';
    byId('selection-info').textContent = nodes.length + ' 个片段';
    byId('selected-count').textContent = '已选 ' + selected.size;
    arrange.hidden = selected.size < 2;
    for (const space of arrange.querySelectorAll('[data-align=space]'))
      space.disabled = selected.size < 3;
    if (map.hidden) return;
    const width = map.clientWidth * 2,
      height = map.clientHeight * 2;
    if (!width || !height) return;
    if (map.width !== width) map.width = width;
    if (map.height !== height) map.height = height;
    const ctx = map.getContext('2d');
    const { x, y, scale } = state.viewport;
    const vx = -x / scale,
      vy = -y / scale;
    const w = viewport.clientWidth / scale,
      h = viewport.clientHeight / scale;
    let left = vx,
      top = vy,
      right = vx + w,
      bottom = vy + h;
    const rects = new Map();
    for (const n of nodes) {
      const [nw, nh] = dimensions(n);
      rects.set(n.id, [n.x, n.y, nw, nh]);
      left = Math.min(left, n.x);
      top = Math.min(top, n.y);
      right = Math.max(right, n.x + nw);
      bottom = Math.max(bottom, n.y + nh);
    }
    if (!drag) {
      const k = Math.min((width - 24) / (right - left), (height - 24) / (bottom - top));
      bounds = { k, ox: (width - (right + left) * k) / 2, oy: (height - (bottom + top) * k) / 2 };
    }
    const { k, ox, oy } = bounds;
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(k, 0, 0, k, ox, oy);
    ctx.strokeStyle = '#8995a9';
    ctx.lineWidth = 2 / k;
    ctx.beginPath();
    for (const n of nodes) {
      const [a, b, c, d] = rects.get(n.id);
      for (const choice of n.choices) {
        const dest = rects.get(choice.targetNodeId);
        if (!dest) continue;
        ctx.moveTo(a + c / 2, b + d / 2);
        ctx.lineTo(dest[0] + dest[2] / 2, dest[1] + dest[3] / 2);
      }
    }
    ctx.stroke();
    for (const n of nodes) {
      ctx.fillStyle =
        selected.has(n.id) || n.id === state.selectedNodeId
          ? '#377af5'
          : n.isStart
            ? '#159b76'
            : '#8995a9';
      ctx.fillRect(...rects.get(n.id));
    }
    ctx.fillStyle = '#578ef412';
    ctx.fillRect(vx, vy, w, h);
    ctx.strokeStyle = '#578ef4';
    ctx.strokeRect(vx, vy, w, h);
  }
  function refresh() {
    frame ||= requestAnimationFrame(draw);
  }
  byId('toggle-map').onclick = (e) => {
    e.currentTarget.ariaPressed = String(e.currentTarget.ariaPressed !== 'true');
    refresh();
  };
  const center = () => [
    (viewport.clientWidth / 2 - state.viewport.x) / state.viewport.scale,
    (viewport.clientHeight / 2 - state.viewport.y) / state.viewport.scale,
  ];
  map.onpointerdown = (e) => {
    if (!bounds || drag || e.button !== 0) return;
    map.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      center: center(),
      point: [(e.offsetX * 2 - bounds.ox) / bounds.k, (e.offsetY * 2 - bounds.oy) / bounds.k],
    };
  };
  map.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    locate(null, null, [drag.center[0] + (2 * dx) / bounds.k, drag.center[1] + (2 * dy) / bounds.k]);
  };
  map.onpointerup = (e) => {
    if (drag?.id === e.pointerId && !drag.moved) locate(null, null, drag.point);
  };
  map.onlostpointercapture = () => {
    drag = null;
    refresh();
  };
  map.onkeydown = (e) => {
    const step = (e.shiftKey ? 160 : 40) / state.viewport.scale;
    const delta = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    locate(
      null,
      null,
      center().map((v, i) => v + delta[i]),
    );
  };
  new ResizeObserver(refresh).observe(viewport);
  return { refresh, changeMode, find, check, locate };
}

export function bindZipExport(build) {
  const download = byId('download-zip');
  const status = byId('zip-status');
  let current;
  byId('btn-close-export').addEventListener('click', () => current?.abort());
  download.onclick = async () => {
    if (current) return;
    current = new AbortController();
    download.disabled = true;
    status.textContent = '正在准备发布包…';
    try {
      const story = build();
      if (!story.passages.length) throw new Error('请先创建片段。');
      const { publishZip } = await import('./publish-zip.js');
      const blob = await publishZip(
        story,
        (i, n) => {
          status.textContent = '正在打包素材 ' + i + ' / ' + n;
        },
        current.signal,
      );
      current.signal.throwIfAborted();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'drama-web.zip';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      status.textContent = '已生成，请解压并部署整个目录到静态网站。';
    } catch (error) {
      status.textContent = current.signal.aborted
        ? '已取消打包'
        : error instanceof TypeError
          ? '打包失败，请检查素材是否可读取后重试。'
          : error.message;
    } finally {
      current = null;
      download.disabled = false;
    }
  };
}
