import { expect, it, vi } from 'vitest';
import { createDialogue } from './dialogue.js';

it('reads answers automatically and rolls back clues gathered after a revisited decision', () => {
  const speak = vi.fn();
  vi.stubGlobal('speechSynthesis',{getVoices:() => [],speak,cancel:vi.fn()});
  vi.stubGlobal('SpeechSynthesisUtterance',class { constructor(text) { this.text = text; } });
  HTMLDialogElement.prototype.showModal = () => {};
  try {
    const stage = document.createElement('div');
    const player = createDialogue(stage,() => null);
    const node = {dialogue:{name:'药引',rate:0.8,pitch:0.7,topics:[{question:'是谁？',answer:'别抬头。',clue:'提醒'}]}};
    player.mount(node,1);
    const choice = document.createElement('button');
    player.gate(choice,'提醒');
    expect(choice.disabled).toBe(true);
    stage.querySelector('.role-hotspot').click();
    stage.querySelector('.role-topics button').click();
    expect(speak.mock.calls[0][0]).toMatchObject({text:'别抬头。',rate:0.8,pitch:0.7});
    expect(choice.disabled).toBe(false);
    player.mount({},0);
    player.gate(choice,'提醒');
    expect(choice.disabled).toBe(true);
  } finally { delete HTMLDialogElement.prototype.showModal; vi.unstubAllGlobals(); }
});
