const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function dockSizes(width, preferences) {
  const budget = Math.max(634, width - 360);
  const library = clamp(
    preferences.library || Math.min(334, Math.round(width * 0.22)),
    282,
    Math.min(460, budget - 352),
  );
  const detail = clamp(
    preferences.detail || Math.min(414, Math.round(width * 0.28)),
    352,
    Math.min(600, budget - library),
  );
  return { library, detail };
}

export function bindDockWidths(root) {
  const keys = ['library', 'detail'];
  const preferred = {};
  const storageKey = 'opendrama.dockWidths';
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const key of keys) if (Number.isFinite(saved?.[key])) preferred[key] = saved[key];
  } catch {
    /* The defaults also work without browser storage. */
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferred));
    } catch {
      /* session only */
    }
  }

  const handles = keys.map((key) => root.querySelector('[data-resize="' + key + '"]'));
  function apply() {
    const width = root.clientWidth;
    const sizes = dockSizes(width, preferred);
    handles.forEach((handle, i) => {
      const key = keys[i];
      root.style.setProperty('--' + key + '-width', sizes[key] + 'px');
      handle.setAttribute('aria-valuenow', sizes[key]);
      handle.setAttribute(
        'aria-valuemax',
        Math.max(i ? 352 : 282, Math.min(i ? 600 : 460, width - 360 - sizes[keys[1 - i]])),
      );
    });
  }

  handles.forEach((handle, i) => {
    const key = keys[i];
    const sign = i ? -1 : 1;
    let drag;
    const value = () => Number(handle.getAttribute('aria-valuenow'));
    function set(n) {
      preferred[key] = clamp(
        Math.round(n),
        i ? 352 : 282,
        Number(handle.getAttribute('aria-valuemax')),
      );
      apply();
    }
    handle.onpointerdown = (e) => {
      if (e.button !== 0 || drag) return;
      drag = { x: e.clientX, size: value(), id: e.pointerId };
      handle.setPointerCapture(e.pointerId);
    };
    handle.onpointermove = (e) => {
      if (drag?.id === e.pointerId) set(drag.size + (e.clientX - drag.x) * sign);
    };
    handle.onlostpointercapture = () => {
      drag = null;
      persist();
    };
    handle.ondblclick = () => {
      delete preferred[key];
      apply();
      persist();
    };
    handle.onkeydown = (e) => {
      if (e.key === 'Enter') return handle.ondblclick();
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      set(value() + (e.key === 'ArrowRight' ? 1 : -1) * sign * (e.shiftKey ? 32 : 8));
      persist();
    };
  });
  new ResizeObserver(apply).observe(root);
  apply();
}

// Align by the common bounding box. Distribution preserves the outer edges
// when there is room, otherwise extend the row/column to avoid overlaps.
export function arrangeNodes(nodes, dimensions, axis, mode) {
  if (nodes.length < (mode === 'space' ? 3 : 2)) return false;
  const items = nodes
    .map((n) => ({ n, size: dimensions(n)[axis === 'x' ? 0 : 1] }))
    .sort((a, b) => a.n[axis] - b.n[axis]);
  const start = items[0].n[axis];
  const end = Math.max(...items.map(({ n, size }) => n[axis] + size));
  const occupied = items.reduce((v, item) => v + item.size, 0);
  const gap = end - start < occupied ? 24 : (end - start - occupied) / (items.length - 1);
  let next = start;
  let changed = false;
  for (const { n, size } of items) {
    const position = Math.round(mode === 'space' ? next : start + (end - start - size) * Number(mode));
    changed ||= n[axis] !== position;
    n[axis] = position;
    next += size + gap;
  }
  return changed;
}

export function snapAxis(position, size, targets, tolerance) {
  let best = tolerance;
  let result = { position: Math.round(position) };
  for (const [start, length] of targets) {
    for (const anchor of [0, 0.5, 1]) {
      const guide = start + anchor * length;
      const shift = guide - (position + anchor * size);
      if (Math.abs(shift) < best) {
        best = Math.abs(shift);
        result = { position: Math.round(position + shift), guide };
      }
    }
  }
  return result;
}
