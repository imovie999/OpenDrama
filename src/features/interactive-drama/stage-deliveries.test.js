import { expect, it, vi } from 'vitest';
import { bindStageDeliveries } from './stage-deliveries.js';

it('waits at the delivery timestamp and resumes only after dropping inside the zone', () => {
  const host = document.createElement('div');
  const video = host.appendChild(document.createElement('video'));
  const overlay = host.appendChild(document.createElement('div'));
  video.pause = vi.fn();
  video.play = vi.fn().mockResolvedValue(undefined);
  const item = { id: 'item', gesture: 'delivery', timing: 'at', atSeconds: 16.3, pauseOnAppear: true };
  bindStageDeliveries(video, overlay, () => [item], vi.fn());
  video.currentTime = 16;
  video.dispatchEvent(new Event('play'));
  expect(host.querySelector('button')).toBeNull();
  video.currentTime = 16.3;
  video.dispatchEvent(new Event('timeupdate'));
  expect(video.pause).toHaveBeenCalledOnce();
  const btn = host.querySelector('button');
  btn.setPointerCapture = vi.fn();
  btn.parentElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  host.querySelector('.delivery-zone').getBoundingClientRect = () => ({ left: 50, top: 50, right: 90, bottom: 90 });
  const point = n => ({ pointerId: 1, button: 0, clientX: n, clientY: n, preventDefault() {} });
  btn.onpointerdown(point(0));
  btn.onpointerup(point(20));
  expect(video.play).not.toHaveBeenCalled();
  btn.onpointerdown(point(0));
  btn.onpointerup(point(70));
  expect(video.play).toHaveBeenCalledOnce();
  video.dispatchEvent(new Event('timeupdate'));
  expect(host.querySelector('button')).toBeNull();
});

it('pauses at 3 seconds until an unlinked diagonal swipe succeeds', () => {
  const host = document.createElement('div');
  const video = host.appendChild(document.createElement('video'));
  const overlay = host.appendChild(document.createElement('div'));
  video.pause = vi.fn();
  video.play = vi.fn().mockResolvedValue(undefined);
  const choice = { id:'s', gesture:'swipe', timing:'at', atSeconds:3, videoMode:'pause', swipeAngle:135 };
  bindStageDeliveries(video, overlay, () => [choice], vi.fn());
  video.dispatchEvent(new Event('play'));
  expect(video.pause).not.toHaveBeenCalled();
  video.currentTime = 3;
  video.dispatchEvent(new Event('timeupdate'));
  expect(video.pause).toHaveBeenCalledOnce();
  const btn = host.querySelector('button');
  expect(btn.querySelector('.gesture-guide').style.rotate).toBe('135deg');
  function swipe(x,y) {
    btn.onpointerdown({clientX:0,clientY:0});
    btn.onpointerup({clientX:x,clientY:y});
    btn.click();
  }
  swipe(30,-30);
  expect(video.play).not.toHaveBeenCalled();
  swipe(-30,30);
  expect(video.play).toHaveBeenCalledOnce();
});
