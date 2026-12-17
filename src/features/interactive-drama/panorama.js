import { renderGestureMarker } from './gesture.js';
export function createPanorama(stage) {
  const canvas = document.createElement('canvas');
  const toggle = document.createElement('button');
  const angle = document.createElement('input');
  toggle.type = 'button';
  toggle.textContent = '‹ 环顾四周 ›';
  angle.type = 'range';
  angle.min = '-180';
  angle.max = '180';
  angle.setAttribute('aria-label', '水平视角');
  const controls = document.createElement('div');
  controls.className = 'panorama-controls';
  canvas.className = 'panorama-canvas';
  controls.append(toggle, angle);
  stage.append(canvas, controls);
  let media, gl, program, texture, frame, cleanup, pendingEnd;
  let yaw = 0, pitch = 0, drag, onExplore;
  let decoder, gifTimer, gifFrame, gifGeneration = 0;
  async function animateGif(src) {
    const generation = ++gifGeneration;
    try {
      const bytes = Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)),c => c.charCodeAt(0));
      const current = new ImageDecoder({type:'image/gif',data:bytes});
      decoder = current;
      await current.tracks.ready;
      const track = current.tracks.selectedTrack;
      let loops = 0;
      async function next(index) {
        try {
          const {image} = await current.decode({frameIndex:index});
          if (generation !== gifGeneration || !canvas.isConnected) {
            image.close();
            if (generation === gifGeneration) reset();
            return;
          }
          gifFrame?.close();
          gifFrame = image;
          uploadedTime = undefined;
          draw();
          if (generation !== gifGeneration || canvas.hidden) return;
          const following = (index+1) % track.frameCount;
          if (!following && loops++ >= track.repetitionCount) return;
          gifTimer = setTimeout(() => next(following),Math.max(20,(image.duration || 100000)/1000));
        } catch { if (generation === gifGeneration) close(); }
      }
      if (generation === gifGeneration && track.frameCount > 1) await next(0);
    } catch { /* The decoded first frame remains available. */ }
  }
  function close() {
    gifGeneration++;
    clearTimeout(gifTimer);
    decoder?.close();
    decoder = null;
    gifFrame?.close();
    gifFrame = null;
    cancelAnimationFrame(frame);
    canvas.hidden = angle.hidden = true;
    drag = null;
    toggle.textContent = '‹ 环顾四周 ›';
    toggle.setAttribute('aria-pressed', 'false');
  }
  function reset() {
    onExplore = null;
    close();
    cleanup?.();
    controls.hidden = true;
    pendingEnd = media = null;
  }
  function initialize() {
    gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) throw new Error();
    const shader = (type, source) => {
      const object = gl.createShader(type);
      gl.shaderSource(object, source);
      gl.compileShader(object);
      if (!gl.getShaderParameter(object, gl.COMPILE_STATUS)) throw new Error();
      return object;
    };
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec2 point; varying vec2 uv; void main(){uv=point;gl_Position=vec4(point,0.,1.);}'));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying vec2 uv;
      uniform float aspect, yaw, pitch;
      uniform sampler2D scene;
      void main(){
        vec3 d=normalize(vec3(uv.x*aspect,uv.y,1.));
        vec3 r=vec3(d.x,d.y*cos(pitch)+d.z*sin(pitch),d.z*cos(pitch)-d.y*sin(pitch));
        float u=fract(0.5+(atan(r.x,r.z)+yaw)/6.2831853);
        gl_FragColor=texture2D(scene,vec2(u,0.5-asin(clamp(r.y,-1.,1.))/3.1415927));
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error();
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program,'point');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
  }
  let uploadedTime;
  function draw() {
    if (canvas.hidden) return;
    if (!canvas.isConnected) { reset(); return; }
    try {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0,0,width,height);
      const time = media.currentTime ?? -1;
      if (uploadedTime !== time) {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,gifFrame || media);
        uploadedTime = time;
      }
      for (const [name,value] of [['yaw',yaw*Math.PI/180],['pitch',pitch*Math.PI/180],['aspect',width/Math.max(1,height)]]) {
        gl.uniform1f(gl.getUniformLocation(program,name),value);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if (media.tagName === 'VIDEO') frame = requestAnimationFrame(draw);
      if (width && height) onExplore?.(yaw,pitch,width/height);
    } catch { unavailable(); }
  }
  function unavailable() {
    close();
    toggle.textContent = '当前设备无法显示全景';
    toggle.disabled = true;
    pendingEnd?.();
    pendingEnd = null;
  }
  toggle.onclick = () => {
    if (!canvas.hidden) {
      close();
      pendingEnd?.();
      pendingEnd = null;
      return;
    }
    try {
      if (!program) initialize();
      yaw = pitch = 0;
      angle.value = '0';
      uploadedTime = undefined;
      canvas.hidden = angle.hidden = false;
      toggle.textContent = '退出环顾';
      toggle.setAttribute('aria-pressed','true');
      draw();
      if (!canvas.hidden && media.src?.startsWith('data:image/gif;') && typeof ImageDecoder !== 'undefined') void animateGif(media.src);
    } catch { unavailable(); }
  };
  canvas.onpointerdown = e => {
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drag = { x:e.clientX, y:e.clientY };
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    const delta = (drag.x-e.clientX)*0.25;
    yaw = ((yaw + delta + 540) % 360 + 360) % 360 - 180;
    pitch = Math.max(-89,Math.min(89,pitch+(e.clientY-drag.y)*0.25));
    angle.value = String(yaw);
    drag = { x:e.clientX, y:e.clientY };
    if (media?.tagName !== 'VIDEO') draw();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  angle.oninput = () => { yaw = Number(angle.value); if (media?.tagName !== 'VIDEO') draw(); };
  reset();
  return {
    reset,
    explore(onMove,focus = true) {
      onExplore = onMove;
      toggle.click();
      toggle.hidden = true;
      if (focus) angle.focus();
    },
    deferEnd(callback) {
      if (canvas.hidden) return false;
      pendingEnd = callback;
      return true;
    },
    bind(element) {
      reset();
      media = element;
      toggle.disabled = false;
      const event = element.tagName === 'VIDEO' ? 'loadedmetadata' : 'load';
      const update = () => {
        const ratio = (element.videoWidth || element.naturalWidth) / (element.videoHeight || element.naturalHeight);
        controls.hidden = !(Math.abs(ratio - 2) < 0.04);
      };
      element.addEventListener(event,update);
      cleanup = () => element.removeEventListener(event,update);
      update();
    },
  };
}
export function panoramaCoverage() {
  // Equal-size cells in the source image (equirectangular UV coordinates).
  const radians = Math.PI / 180;
  const cells = [];
  for (let latitude = -88.75; latitude < 90; latitude += 2.5) {
    const lat = latitude * radians;
    for (let longitude = -178.75; longitude < 180; longitude += 2.5) {
      const lon = longitude * radians;
      cells.push([Math.cos(lat)*Math.sin(lon), Math.sin(lat), Math.cos(lat)*Math.cos(lon)]);
    }
  }
  const total = cells.length;
  return (yaw,pitch,aspect) => {
    const cy = Math.cos(yaw*radians), sy = Math.sin(yaw*radians);
    const cp = Math.cos(pitch*radians), sp = Math.sin(pitch*radians);
    // Invert the shader's camera rotation and test against the visible viewport.
    for (let i = cells.length-1; i >= 0; i--) {
      const [x,y,z] = cells[i];
      const forward = x*sy + z*cy;
      const depth = forward*cp + y*sp;
      if (depth <= 0 || Math.abs(x*cy-z*sy) > aspect*depth || Math.abs(y*cp-forward*sp) > depth) continue;
      cells[i] = cells[cells.length-1];
      cells.pop();
    }
    return Math.floor(100*(total-cells.length)/total);
  };
}

export function panoramaVisits(points = []) {
  const seen = new Set();
  const radians = Math.PI / 180;
  return (yaw,pitch) => {
    points.forEach((point,index) => {
      const alignment = Math.sin(pitch*radians)*Math.sin(point.pitch*radians)
        + Math.cos(pitch*radians)*Math.cos(point.pitch*radians)*Math.cos((yaw-point.yaw)*radians);
      if (alignment >= Math.cos(12*radians)) seen.add(index);
    });
    return seen.size;
  };
}

export function bindPanoramaChoice(button,choice,video,complete,stage = button.parentElement) {
  renderGestureMarker(button,choice);
  button.onclick = async () => {
    if (button.disabled || !choice.panoramaImage) return;
    const host = stage || button.parentElement;
    if (!host || host.querySelector('.panorama-explore')) return;
    const layer = document.createElement('div');
    layer.className = 'panorama-explore';
    host.append(layer);
    const wasPlaying = video && !video.paused;
    video?.pause();
    const viewer = createPanorama(layer);
    const status = document.createElement('span');
    status.className = 'panorama-playback-hud';
    status.textContent = '正在载入全景…';
    const exit = document.createElement('button');
    exit.textContent = '退出环视';
    layer.append(status,exit);
    let timer;
    function close(done) {
      clearTimeout(timer);
      viewer.reset(); layer.remove();
      if (wasPlaying && (!done || choice.panoramaPosition || !choice.targetNodeId)) video.play().catch(() => {});
      if (done) complete();
      else button.focus();
    }
    exit.onclick = () => close(false);
    const image = new Image();
    image.src = choice.panoramaImage;
    try {
      await image.decode();
      if (!layer.isConnected) return;
      viewer.bind(image);
      const target = choice.coveragePercent ?? 100;
      const position = choice.panoramaPosition;
      const measure = position ? null : panoramaCoverage();
      const progress = document.createElement('progress');
      progress.max = 100;
      progress.value = 0;
      progress.setAttribute('aria-label','已探索的全景比例');
      const readout = document.createElement('span');
      readout.textContent = '‹ ' + (choice.label || '环顾四周') + ' ›';
      status.replaceChildren(readout,progress);
      const points = choice.requiredViews ?? [];
      const visit = panoramaVisits(points);
      function report(percent, seen) {
        readout.textContent = '已观看图片 ' + percent + '% / ' + target + '%'
          + (points.length ? ' · 必看位置 ' + seen + '/' + points.length : '');
        progress.value = percent;
        progress.setAttribute('aria-valuetext','已观看图片 ' + percent + '%，目标 ' + target + '%');
      }
      const reached = position && panoramaVisits([position]);
      if (position) {
        readout.textContent = choice.label || '环顾四周，寻找指定位置';
        progress.remove();
      } else report(0,0);
      viewer.explore((yaw,pitch,aspect) => {
        if (position) {
          if (timer === undefined && reached(yaw,pitch)) {
            readout.textContent = position.prompt;
            timer = setTimeout(() => {
              if (layer.isConnected) close(true);
            },position.seconds * 1000);
          }
          return;
        }
        const percent = measure(yaw,pitch,aspect);
        const seen = visit(yaw,pitch);
        report(percent,seen);
        if (percent >= target && seen === points.length) close(true);
      });
      if (layer.querySelector('.panorama-canvas').hidden) status.textContent = '当前设备无法显示全景，请退出后重试';
      else if (video) exit.hidden = true;
    } catch { status.textContent = '全景图片加载失败，请退出后重试'; }
  };
}

export function startPanoramaWhenReady(button) {
  const host = button.parentElement;
  function start() {
    if (!button.isConnected) { observer.disconnect(); return; }
    if (button.disabled || host.querySelector('.panorama-explore')) return;
    observer.disconnect();
    button.click();
  }
  const observer = new MutationObserver(start);
  observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  start();
}
