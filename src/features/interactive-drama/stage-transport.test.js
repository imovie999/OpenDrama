import { expect,it,vi } from 'vitest';
import { bindStageTransport, shouldOpenInteraction } from './stage-transport.js';

it('updates the clock during seeking and clamps steps to the video boundaries', () => {
  const video = document.createElement('video');
  Object.defineProperty(video,'duration',{value:24});
  const bar = document.createElement('div');
  bar.innerHTML = '<input type="range" step="any"><button data-action="play"></button><button data-offset="1"></button><button data-offset="start"></button><output></output>';
  const play = vi.fn();
  bindStageTransport(bar,video,play);
  const range = bar.querySelector('input');
  range.value = '23.5';
  range.dispatchEvent(new Event('input'));
  expect(video.currentTime).toBe(23.5);
  expect(bar.querySelector('output').textContent).toBe('0:23 / 0:24');
  bar.querySelector('[data-offset="1"]').click();
  expect(video.currentTime).toBe(24);
  bar.querySelector('[data-offset=start]').click();
  expect(video.currentTime).toBe(0);
  bar.querySelector('[data-action]').click();
  expect(play).toHaveBeenCalledOnce();
});

it('opens hidden interaction panels only on an inspector marker click', () => {
  const stage = document.createElement('div');
  const record = { controls:new Map([['inspector-stage-container',stage]]) };
  const node = { choices:[{id:'a',gesture:'fishing'},{id:'b'}] };
  const click = {mode:'drag-stage-btn',choiceId:'a',stageContainerEl:stage,moved:false};
  expect(shouldOpenInteraction(click,node,record)).toBe(true);
  expect(shouldOpenInteraction(click,node,{...record,interactions:{}})).toBe(false);
  for (const change of [{moved:true},{mode:'resize-stage-btn'},{choiceId:'b'},{stageContainerEl:null}]) {
    expect(shouldOpenInteraction({...click,...change},node,record)).toBe(false);
  }
});
