import { markerColor, markerIcon } from './marker-art.js';
import { activities, bindActivity } from './activities.js';
export function swipeAngle(choice) {
  return choice.swipeAngle ?? ({right:0, down:90, left:180, up:270}[choice.direction] ?? 0);
}

export function renderGestureMarker(button, choice, editing = false) {
  if (choice.gesture === 'delivery') {
    button.classList.add('delivery-item');
    const item = choice.buttonImage ? document.createElement('img') : document.createElement('span');
    if (choice.buttonImage) { item.src = choice.buttonImage; item.alt = ''; item.draggable = false; }
    else {
      item.className = 'delivery-default';
      item.style.setProperty('--marker-color',choice.accentColor || markerColor('delivery'));
      item.append(markerIcon('delivery'));
    }
    const label = document.createElement('small');
    label.textContent = choice.label || '道具';
    button.replaceChildren(item,label);
    return;
  }
  if (choice.gesture === 'panorama') {
    button.classList.add('panorama-marker');
    button.style.setProperty('--marker-color',choice.accentColor || markerColor('panorama'));
    button.textContent = '360°';
    button.title = choice.label || '环顾四周';
    button.setAttribute('aria-label',button.title);
    return;
  }
  const defaults = { click: '点击', repeat: '连点', hold: '长按', swipe: '滑动' };
  if (Object.hasOwn(activities(),choice.gesture)) defaults[choice.gesture] = activities()[choice.gesture][0];
  if (!Object.hasOwn(defaults, choice.gesture)) return;
  button.classList.add('gesture-marker');
  const caption = document.createElement('span');
  caption.className = 'gesture-caption';
  caption.textContent = choice.label === '单次点击' ? '点击' : choice.label || defaults[choice.gesture];
  button.replaceChildren(caption);
  button.dataset.gesture = choice.gesture;
  button.style.setProperty('--marker-color',choice.accentColor || markerColor(choice.gesture));
  const art = markerIcon(choice.gesture);
  button.title = art.dataset.hint;
  button.setAttribute('aria-label',caption.textContent + ' · ' + button.title);
  if (choice.buttonImage && /^data:image\/(png|jpeg|webp);base64,/i.test(choice.buttonImage)) {
    const icon = document.createElement('img');
    icon.src = choice.buttonImage; icon.alt = ''; icon.draggable = false;
    button.append(icon);
    art.classList.add('marker-badge');
  }
  if (choice.gesture === 'swipe') {
    art.classList.add('gesture-guide');
    art.style.rotate = swipeAngle(choice) + 'deg';
  }
  button.append(art);
  if (choice.guide) {
    const hint = document.createElement('span');
    hint.className = 'marker-instruction';
    hint.textContent = art.dataset.hint;
    button.append(hint);
  }
  if (editing) {
    const coords = document.createElement('span');
    coords.className = 'gesture-coordinates';
    coords.textContent = coordinateLabel(choice);
    button.append(coords);
  }
}

export function coordinateLabel(choice) {
  return '(' + (choice.x / 100).toFixed(2) + ', ' + (choice.y / 100).toFixed(2) + ')';
}

function bindFishing(button, choice, fail) {
  const duration = choice.periodMs || 2000;
  const caption = button.querySelector('.gesture-caption');
  const label = caption.textContent;
  const hint = '长按 ' + duration / 1000 + ' 秒自动完成';
  button.title = hint;
  button.setAttribute('aria-label',label + ' · ' + hint);
  const ring = document.createElementNS('http://www.w3.org/2000/svg','circle');
  ring.setAttribute('cx','24');
  ring.setAttribute('cy','24');
  ring.setAttribute('r','22');
  ring.setAttribute('pathLength','100');
  ring.classList.add('fishing-progress');
  button.querySelector('.marker-art').append(ring);
  let active = null, began, frame, timer, timeout;
  let completed = false, passing = false;
  button.addEventListener('click',event => {
    if (!passing) event.stopImmediatePropagation();
  },true);
  function reset() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    active = null;
    button.style.removeProperty('--charge-offset');
    caption.textContent = label;
  }
  function finish() {
    if (active === null || completed || !button.isConnected || button.disabled) return reset();
    completed = true;
    clearTimeout(timeout);
    reset();
    button.style.setProperty('--charge-offset','0');
    passing = true;
    button.click();
    passing = false;
  }
  function begin(source) {
    if (active !== null || completed || button.disabled) return;
    active = source;
    began = performance.now();
    timer = setTimeout(finish,duration);
    if (choice.timeLimit && !timeout) {
      timeout = setTimeout(() => {
        timeout = undefined;
        if (completed || !button.isConnected || button.disabled) return;
        reset();
        if (choice.failTarget && fail) fail(choice.failTarget);
        else caption.textContent = '超时 · 重新按住';
      },Math.max(duration,choice.timeLimit * 1000));
    }
    function update() {
      if (!button.isConnected || button.disabled) return reset();
      const remaining = Math.max(0,duration - (performance.now() - began));
      button.style.setProperty('--charge-offset',String(100 * remaining / duration));
      caption.textContent = label + ' · ' + (Math.ceil(remaining / 100) / 10).toFixed(1) + ' 秒';
      if (remaining > 0) frame = requestAnimationFrame(update);
    }
    update();
  }
  function release(source) {
    if (active !== source) return;
    if (performance.now() - began >= duration) finish();
    else reset();
  }
  button.onpointerdown = e => {
    if (e.button !== 0 || active !== null || completed) return;
    button.setPointerCapture?.(e.pointerId);
    begin(e.pointerId);
  };
  button.onpointerup = e => release(e.pointerId);
  button.onpointercancel = button.onlostpointercapture = e => {
    if (active === e.pointerId) reset();
  };
  button.onblur = () => { if (active !== null) reset(); };
  button.oncontextmenu = e => e.preventDefault();
  button.onkeydown = e => {
    if (!['Enter',' '].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) begin(e.key);
  };
  button.onkeyup = e => release(e.key);
}

export function bindGesture(button, choice, video, fail) {
  renderGestureMarker(button,choice);
  const type = choice.gesture;
  if (!type) return;
  if (type === 'fishing') return bindFishing(button,choice,fail);
  if (Object.hasOwn(activities(),type)) return bindActivity(button,choice,video,fail);
  const caption = button.querySelector('.gesture-caption');
  const label = caption.textContent;
  const amount = type === 'repeat' ? choice.clickCount || 3 : choice.holdMs || 800;
  const hint = type === 'repeat' ? '连点 ' + amount + ' 次' : type === 'click' ? '点击' : type === 'swipe' ? '沿箭头滑动' : '长按 ' + amount / 1000 + ' 秒后松开';
  button.title = hint;
  button.setAttribute('aria-label', label + ' · ' + hint);
  let count = 0;
  let start = null;
  let ready = false;
  let frame;
  function down() {
    start = performance.now(); ready = false;
    if (choice.readout === false) return;
    function update() {
      if (start === null || !button.isConnected) return;
      const percent = Math.min(100, Math.floor((performance.now() - start) / amount * 100));
      button.style.setProperty('--hold-offset',String(85 * (1-percent/100)));
      caption.textContent = label + ' · ' + percent + '%';
      if (percent < 100) frame = requestAnimationFrame(update);
    }
    cancelAnimationFrame(frame);
    update();
  }
  function up() { button.style.removeProperty('--hold-offset'); ready = start !== null && performance.now() - start >= amount; start = null; caption.textContent = label; }
  let timer;
  let expired = false;
  function arm() {
    clearTimeout(timer);
    if (choice.timeLimit) timer = setTimeout(() => {
      if (!button.isConnected || button.disabled || !button.getClientRects().length) return;
      count = 0; ready = false; start = null; expired = true;
      if (choice.failTarget && fail) fail(choice.failTarget);
      else caption.textContent = '超时 · 点击重试';
    }, choice.timeLimit * 1000);
  }
  if (type !== 'swipe' && choice.videoMode === 'pause') video?.pause();
  arm();
  if (type === 'swipe') {
    const angle = swipeAngle(choice);
    const radians = angle * Math.PI / 180;
    const x = Math.cos(radians), y = Math.sin(radians);
    const direction = ['Right','Down','Left','Up'][Math.round(angle / 90) % 4];
    button.style.touchAction = 'none';
    button.onpointerdown = e => {
      start = [e.clientX,e.clientY]; ready = false;
      button.setPointerCapture?.(e.pointerId);
    };
    button.onpointercancel = () => { start = null; ready = false; };
    button.onpointerup = e => {
      if (!start) return;
      const dx = e.clientX-start[0], dy = e.clientY-start[1];
      const distance = dx*x + dy*y;
      ready = distance >= 24 && distance > Math.abs(dx*y - dy*x) + 1e-8;
      start = null;
    };
    button.onkeydown = e => {
      if (e.key === 'Arrow' + direction) {
        e.preventDefault(); ready = true; button.click();
      }
    };
  }
  if (type === 'hold') {
    button.onpointerdown = down;
    button.onpointerup = up;
    button.onpointercancel = button.onblur = () => { button.style.removeProperty('--hold-offset'); start = null; ready = false; caption.textContent = label; };
    button.onkeydown = e => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) down();
    };
    button.onkeyup = e => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      up();
      button.click();
    };
  }
  button.addEventListener('click', e => {
    if (expired) {
      e.stopImmediatePropagation(); expired = false; ready = false;
      caption.textContent = label; arm(); return;
    }
    if (type === 'repeat' ? ++count < amount : type !== 'click' && !ready) {
      e.stopImmediatePropagation();
      if (type === 'repeat' && choice.readout !== false) caption.textContent = label + ' · ' + count + '/' + amount;
    } else clearTimeout(timer);
    ready = false;
  }, true);
}
export function deliveryZone(host,choice,onMoveEnd) {
  const area = choice.deliveryArea || {};
  const zone = document.createElement('div');
  zone.className = 'delivery-zone';
  const width = area.width ?? 40, height = area.height ?? 35;
  Object.assign(zone.style,{
    left:Math.min(area.left ?? 50,100-width)+'%',top:Math.min(area.top ?? 7,100-height)+'%',
    width:width+'%',height:height+'%'
  });
  const label = document.createElement('span');
  label.textContent = '交付区域';
  if (choice.deliveryImage) {
    const image = document.createElement('img');
    image.src = choice.deliveryImage;
    image.alt = '交付区域';
    image.draggable = false;
    zone.append(image);
  } else zone.append(label);
  if (onMoveEnd) {
    zone.classList.add('delivery-zone-editable');
    zone.title = '拖动交付区域';
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'delivery-zone-resize';
    handle.title = '拖动调整交付区域大小';
    handle.textContent = '◢';
    zone.append(handle);
    let drag;
    function position(e) {
      const clamp = (n,max) => Math.max(0,Math.min(max,Math.round(n*10)/10));
      if (drag.resize) {
        const w = Math.max(5,clamp(width + (e.clientX-drag.x)*100/drag.rect.width,100-drag.left));
        const h = Math.max(5,clamp(height + (e.clientY-drag.y)*100/drag.rect.height,100-drag.top));
        zone.style.width = w+'%';
        zone.style.height = h+'%';
        return {left:drag.left,top:drag.top,width:w,height:h};
      }
      const left = clamp(drag.left+(e.clientX-drag.x)*100/drag.rect.width,100-width);
      const top = clamp(drag.top+(e.clientY-drag.y)*100/drag.rect.height,100-height);
      zone.style.left = left+'%';
      zone.style.top = top+'%';
      return {left,top,width,height};
    }
    zone.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      const rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      e.preventDefault();
      e.stopPropagation();
      drag = {resize:e.target === handle,id:e.pointerId,x:e.clientX,y:e.clientY,left:parseFloat(zone.style.left),top:parseFloat(zone.style.top),rect};
      zone.setPointerCapture(e.pointerId);
    };
    zone.onpointermove = e => { if (drag?.id === e.pointerId) position(e); };
    zone.onpointerup = e => {
      if (drag?.id !== e.pointerId) return;
      const next = position(e);
      const changed = next.left !== drag.left || next.top !== drag.top || next.width !== width || next.height !== height;
      drag = null;
      if (changed) onMoveEnd(next);
    };
    zone.onlostpointercapture = zone.onpointercancel = e => {
      if (drag?.id !== e.pointerId) return;
      zone.style.width = width+'%';
      zone.style.height = height+'%';
      zone.style.left = drag.left+'%';
      zone.style.top = drag.top+'%';
      drag = null;
    };
  }
  host.prepend(zone);
  return zone;
}

export function bindDelivery(button,choice,host,complete) {
  renderGestureMarker(button,choice);
  const zone = deliveryZone(host,choice);
  let drag;
  button.onpointerdown = e => {
    if (drag || button.disabled || e.button !== 0) return;
    e.preventDefault();
    const rect = button.getBoundingClientRect();
    drag = {id:e.pointerId,dx:e.clientX-rect.left-rect.width/2,dy:e.clientY-rect.top-rect.height/2,left:button.style.left,top:button.style.top};
    button.setPointerCapture(e.pointerId);
  };
  function move(e) {
    const stage = host.getBoundingClientRect();
    const x = Math.max(0,Math.min(stage.width,e.clientX-drag.dx-stage.left));
    const y = Math.max(0,Math.min(stage.height,e.clientY-drag.dy-stage.top));
    button.style.left = x/stage.width*100+'%';
    button.style.top = y/stage.height*100+'%';
    const target = zone.getBoundingClientRect();
    const inside = stage.left+x >= target.left && stage.left+x <= target.right && stage.top+y >= target.top && stage.top+y <= target.bottom;
    zone.classList.toggle('delivery-ready',inside);
    return inside;
  }
  function reset() {
    if (!drag) return;
    button.style.left = drag.left;
    button.style.top = drag.top;
    drag = null;
    zone.classList.remove('delivery-ready');
  }
  button.onpointermove = e => { if (drag?.id === e.pointerId) move(e); };
  button.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const inside = move(e);
    reset();
    if (inside) { button.disabled = true; zone.remove(); complete(); }
  };
  button.onlostpointercapture = button.onpointercancel = reset;
}
