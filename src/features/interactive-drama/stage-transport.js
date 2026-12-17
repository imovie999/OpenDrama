export function shouldOpenInteraction(interact, node, record) {
  return interact.mode === 'drag-stage-btn' && !interact.moved &&
    !!record && !record.interactions &&
    interact.stageContainerEl === record.controls.get('inspector-stage-container') &&
    !!node?.choices.find(choice => choice.id === interact.choiceId)?.gesture;
}

export function bindStageTransport(bar, video, play) {
  const seek = bar.querySelector('input');
  const toggle = bar.querySelector('[data-action="play"]');
  const clock = bar.querySelector('output');
  const format = seconds => Math.floor(seconds/60) + ':' + String(Math.floor(seconds%60)).padStart(2,'0');
  function sync() {
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const time = video.currentTime || 0;
    seek.disabled = !duration;
    seek.max = String(duration);
    seek.value = String(time);
    const label = format(time) + ' / ' + format(duration);
    clock.textContent = label;
    seek.setAttribute('aria-valuetext',label);
    toggle.textContent = video.paused ? '▷' : 'Ⅱ';
    toggle.title = video.paused ? '播放' : '暂停';
    toggle.setAttribute('aria-label',toggle.title);
    for (const btn of bar.querySelectorAll('[data-offset]')) btn.disabled = !duration;
  }
  for (const event of ['timeupdate','durationchange','loadedmetadata','play','pause','ended','emptied','seeked']) video.addEventListener(event,sync);
  toggle.onclick = () => { if (video.paused) play(); else video.pause(); };
  seek.oninput = () => { if (!seek.disabled) video.currentTime = seek.valueAsNumber; sync(); };
  for (const btn of bar.querySelectorAll('[data-offset]')) btn.onclick = () => {
    const offset = btn.dataset.offset;
    const to = offset === 'start' ? 0 : offset === 'end' ? video.duration : video.currentTime + Number(offset);
    video.currentTime = Math.min(video.duration,Math.max(0,to));
    sync();
  };
  sync();
}
