export function bindMediaImport(panel, importFile, addUrl) {
  panel.tabIndex = 0;
  panel.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
      event.stopPropagation();
    }
  });

  function receive(event) {
    const data = event.clipboardData || event.dataTransfer;
    if (!data) return;
    const files = Array.from(data.files || []);
    if (files.length) {
      event.preventDefault();
      files.forEach((file, index) => importFile(file, index));
      return;
    }
    if (event.target.closest('input, textarea, [contenteditable]')) return;
    const url = data.getData('text/plain').trim();
    if (/^https?:\/\/[^\s?#]+\.(mp4|m3u8)(?:[?#]\S*)?$/i.test(url)) {
      event.preventDefault();
      addUrl(url);
    }
  }

  panel.addEventListener('paste', receive);
  panel.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types.includes('Files') && event.target.closest('input')) return;
    event.preventDefault();
    panel.classList.add('media-import-active');
  });
  panel.addEventListener('dragleave', event => {
    if (!panel.contains(event.relatedTarget)) panel.classList.remove('media-import-active');
  });
  panel.addEventListener('drop', event => {
    panel.classList.remove('media-import-active');
    receive(event);
  });
}
