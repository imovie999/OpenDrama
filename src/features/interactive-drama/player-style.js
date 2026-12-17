export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function applyCustomButtonStyle(btnEl, choice) {
  if (choice.backgroundColor) btnEl.style.background = choice.backgroundColor;
  if (choice.textColor) btnEl.style.color = choice.textColor;
  if (choice.radius) btnEl.style.borderRadius = `${choice.radius}px`;
  if (choice.buttonImage) {
    btnEl.style.background = 'transparent';
    btnEl.style.border = '0';
    btnEl.style.borderRadius = choice.radius ? `${choice.radius}px` : '0';
    btnEl.style.boxShadow = 'none';
    btnEl.style.backdropFilter = 'none';
    btnEl.style.clipPath = 'none';
    btnEl.style.backgroundImage = `url("${choice.buttonImage}")`;
    btnEl.style.backgroundSize = '100% 100%';
    btnEl.style.backgroundRepeat = 'no-repeat';
  }
  if (choice.heightPct) { btnEl.style.height = `${choice.heightPct}%`; btnEl.style.minHeight = '0'; btnEl.style.padding = '0'; }
  btnEl.style.rotate = `${choice.rotation || 0}deg`;
}

