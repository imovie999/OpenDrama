export function triggerTime(choice, duration) {
  if (choice.timing === 'at') return Math.min(duration, Math.max(0, choice.atSeconds || 0));
  if (choice.timing === 'always') return 0;
  if (choice.timing === 'last3s') return Math.max(0, duration - 3);
  return duration;
}

export function bindTimeline(container, video, durations, select) {
  let node;
  function draw() {
    const duration = video.duration;
    container.hidden = true;
    container.replaceChildren();
    if (
      node?.media?.kind !== 'video' ||
      !Number.isFinite(duration) ||
      duration <= 0 ||
      node.media.url !== video.dataset.loadedUrl
    )
      return;
    durations.set(node.media.url, duration);
    if (!node.choices.length) return;
    container.hidden = false;
    container.append('互动时间轴 · 拖动改为指定时间');
    node.choices.forEach((choice, index) => {
      const row = document.createElement('label');
      const name = document.createElement('span');
      name.textContent = choice.label || '选项 ' + (index + 1);
      name.title = name.textContent;
      const track = document.createElement('input');
      track.type = 'range';
      track.min = '0';
      track.max = String(Math.floor(duration * 10) / 10);
      track.step = '0.1';
      track.value = String(triggerTime(choice, duration));
      track.setAttribute('aria-label', name.textContent + '触发秒数');
      const stamp = document.createElement('button');
      stamp.type = 'button';
      stamp.title = '定位到互动并编辑';
      stamp.textContent = triggerTime(choice, duration).toFixed(1) + 's';
      stamp.onclick = (e) => {
        e.preventDefault();
        video.currentTime = triggerTime(choice, duration);
        select(choice);
      };
      track.oninput = () => {
        video.pause();
        video.currentTime = track.valueAsNumber;
        stamp.textContent = track.valueAsNumber.toFixed(1) + 's';
      };
      track.onchange = () => {
        select(choice, track.valueAsNumber);
        container.querySelectorAll('input')[index]?.focus({ preventScroll: true });
      };
      row.append(name, track, stamp);
      container.append(row);
    });
  }
  video.addEventListener('durationchange', draw);
  video.addEventListener('loadedmetadata', draw);
  return {
    update(value) {
      node = value;
      draw();
    },
  };
}
