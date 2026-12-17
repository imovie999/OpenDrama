// Kept self-contained so standalone HTML exports use the same media feedback.
export function createSegmentIndicator(video, image) {
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  status.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:24;padding:10px 16px;border-radius:12px;background:#0f172ae6;color:white;pointer-events:none;white-space:nowrap';
  const spinner = document.createElement('span');
  spinner.className = 'drama-loading-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  status.append(spinner, label);
  video.after(status);
  let kind;
  function update(message, failed = false) {
    status.hidden = !message;
    spinner.hidden = failed;
    label.textContent = message;
  }
  function ready() { update(''); }
  function failed() { update('片段加载失败', true); }
  ready();
  return {
    begin(nextKind) {
      kind = nextKind;
      video.onwaiting = video.onplaying = video.oncanplay = video.onerror = null;
      image.onload = image.onerror = null;
      update(kind === 'video' || kind === 'image' ? '片段加载中…' : '');
    },
    bind() {
      if (kind === 'video') {
        video.onwaiting = () => update('片段缓冲中…');
        video.oncanplay = video.onplaying = ready;
        video.onerror = failed;
      } else if (kind === 'image') {
        image.onload = ready;
        image.onerror = failed;
      }
    },
    ready,
    failed
  };
}
