// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { publishZip } from './publish-zip.js';

afterEach(() => vi.unstubAllGlobals());

function story(...items) {
  return {
    meta: { title: 'test' },
    passages: items.map((media, i) => ({
      title: '片段' + i,
      id: String(i),
      choices: [],
      media,
    })),
  };
}

it('deduplicates local URLs, isolates duplicate filenames and leaves the project untouched', async () => {
  const video = { url: 'blob:first', name: '../test.mp4', kind: 'video' };
  const input = story(
    video,
    video,
    { ...video, url: 'blob:second' },
    { kind: 'image', url: 'blob:third', name: 'img.png' },
  );
  const read = vi.fn(async (url) => new Response(url));
  vi.stubGlobal('fetch', read);
  const progress = vi.fn();
  const result = await publishZip(input, progress);
  const files = unzipSync(new Uint8Array(await result.arrayBuffer()));
  expect(Object.keys(files)).toEqual([
    'videos/1.mp4',
    'videos/2.mp4',
    'images/3.png',
    'index.html',
    'README.txt',
  ]);
  expect(strFromU8(files['videos/2.mp4'])).toBe('blob:second');
  expect(strFromU8(files['index.html'])).toContain('./images/3.png');
  expect(strFromU8(files['index.html'])).not.toContain('blob:first');
  expect(video.url).toBe('blob:first');
  expect(read).toHaveBeenCalledTimes(3);
  expect(progress).toHaveBeenLastCalledWith(3, 3);
});

it.each([
  { url: 'https://example.org/a.mp4' },
  { url: 'blob:x', reference: { id: 'private' } },
  { url: null },
])('refuses cloud, external or missing input before starting any reads', async (media) => {
  const read = vi.fn();
  vi.stubGlobal('fetch', read);
  await expect(publishZip(story({ name: 'a.mp4', url: 'blob:local' }, media), vi.fn())).rejects.toThrow(
    '本地文件',
  );
  expect(read).not.toHaveBeenCalled();
});

it('fails without creating a partial archive when a local file cannot be read', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
  await expect(publishZip(story({ name: 'a.mp4', url: 'blob:gone' }), vi.fn())).rejects.toThrow(
    '读取失败',
  );
});
