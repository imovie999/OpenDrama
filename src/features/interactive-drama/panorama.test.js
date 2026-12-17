import { expect, it } from 'vitest';
import { createPanorama } from './panorama.js';

it('offers panoramic controls for 2:1 images and drops stale load listeners on reset', () => {
  const stage = document.createElement('div');
  const viewer = createPanorama(stage);
  const image = document.createElement('img');
  Object.defineProperties(image, {naturalWidth:{value:2048}, naturalHeight:{value:1024}});
  viewer.bind(image);
  const controls = stage.querySelector('.panorama-controls');
  expect(controls.hidden).toBe(false);
  viewer.reset();
  image.dispatchEvent(new Event('load'));
  expect(controls.hidden).toBe(true);
  viewer.bind(document.createElement('video'));
  expect(controls.hidden).toBe(true);
});
it('counts the visible image area once, including upper and lower views', async () => {
  const { panoramaCoverage } = await import('./panorama.js');
  const measure = panoramaCoverage();
  const initial = measure(0,0,1);
  expect(initial).toBeGreaterThan(0);
  expect(measure(0,0,1)).toBe(initial);
  expect(measure(360,0,1)).toBe(initial);
  expect(measure(0,0,2)).toBeGreaterThan(initial);
  for (let yaw = 0; yaw <= 360; yaw += 10) measure(yaw,0,2);
  const middle = measure(0,0,2);
  expect(middle).toBeLessThan(100);
  expect(measure(0,80,2)).toBeGreaterThan(middle);
  for (const pitch of [-80,-45,45,80]) {
    for (let yaw = 0; yaw <= 360; yaw += 10) measure(yaw,pitch,2);
  }
  expect(measure(0,0,2)).toBe(100);
});
it('opens a revealed panorama automatically only after its clue gate unlocks', async () => {
  const { startPanoramaWhenReady } = await import('./panorama.js');
  const host = document.body.appendChild(document.createElement('div'));
  const button = host.appendChild(document.createElement('button'));
  let opens = 0;
  button.onclick = () => { opens++; };
  button.disabled = true;
  startPanoramaWhenReady(button);
  expect(opens).toBe(0);
  button.disabled = false;
  await Promise.resolve();
  expect(opens).toBe(1);
  host.remove();
});
it('preserves the original GIF data and rejects non-panoramic GIFs', async () => {
  const { preparePanorama } = await import('./panorama-image.js');
  const { vi } = await import('vitest');
  // fetch returns Node's Blob in this test environment.
  vi.stubGlobal('FileReader',class {
    async readAsDataURL(blob) {
      this.result = 'data:' + blob.type + ';base64,' + btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
      this.onload();
    }
  });
  let width = 200;
  vi.stubGlobal('Image',class {
    naturalWidth = width;
    naturalHeight = 100;
    async decode() {}
  });
  try {
    const src = 'data:image/gif;base64,R0lGODlh';
    expect(await preparePanorama(src)).toBe(src);
    width = 100;
    await expect(preparePanorama(src)).rejects.toThrow('2:1');
  } finally { vi.unstubAllGlobals(); }
});

it('counts distinct required views across the panorama seam and at different elevations', async () => {
  const { panoramaVisits } = await import('./panorama.js');
  const visit = panoramaVisits([{yaw:179,pitch:0},{yaw:0,pitch:60}]);
  expect(visit(0,0)).toBe(0);
  expect(visit(-179,0)).toBe(1);
  expect(visit(178,0)).toBe(1);
  expect(visit(0,40)).toBe(1);
  expect(visit(0,60)).toBe(2);
});
