import { Zip, ZipPassThrough, strToU8 } from 'fflate';
import { buildStandalonePlayerHtml } from './player-html.js';

// Only browser-local files can be included without a host export grant.
export async function publishZip(story, progress, signal) {
  const payload = {
    ...story,
    passages: story.passages.map((node) => ({
      ...node,
      media: node.media && { ...node.media },
    })),
  };
  const sources = new Map();
  for (const { media, title } of payload.passages) {
    if (!media) continue;
    if (media.kind === 'demo') {
      media.url = null;
      media.reference = null;
      continue;
    }
    if (media.reference || !media.url?.startsWith('blob:'))
      throw new Error('请先为「' + title + '」重新绑定本地文件，云端素材可先另存为磁盘项目。');
    if (!sources.has(media.url)) {
      const ext = media.name.match(/\.(mp4|webm|mov|m4v|ogv|png|jpe?g|gif|webp|avif|bmp)$/i)?.[1];
      if (!ext) throw new Error('「' + title + '」文件格式不支持打包，请换用常见视频或图片。');
      sources.set(
        media.url,
        (media.kind === 'image' ? 'images/' : 'videos/') + (sources.size + 1) + '.' + ext.toLowerCase(),
      );
    }
    media.url = './' + sources.get(media.url);
  }
  const chunks = [];
  const zip = new Zip((err, bytes) => {
    if (err) throw err;
    chunks.push(bytes);
  });
  function entry(path) {
    const file = new ZipPassThrough(path);
    zip.add(file);
    return file;
  }
  let count = 0,
    size = 0;
  for (const [url, path] of sources) {
    progress(++count, sources.size);
    const response = await fetch(url, { signal });
    if (!response.ok || !response.body) throw new Error('本地素材读取失败，请重新绑定后重试。');
    const reader = response.body.getReader();
    const file = entry(path);
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 512 * 1024 * 1024) {
        await reader.cancel();
        throw new Error('素材超过 512 MB，请使用磁盘项目和相对路径导出。');
      }
      file.push(value);
    }
    file.push(new Uint8Array(), true);
  }
  entry('index.html').push(strToU8(buildStandalonePlayerHtml(payload)), true);
  entry('README.txt').push(
    strToU8('解压后将整个目录部署到静态网站，通过 HTTP 或 HTTPS 访问 index.html。请保留所有相对路径。'),
    true,
  );
  zip.end();
  return new Blob(chunks, { type: 'application/zip' });
}
