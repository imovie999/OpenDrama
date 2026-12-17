import { expect, it } from 'vitest';
import { choiceIsDue, pausesOnReveal } from './choice-timing.js';

it('reveals each interaction at its own video timestamp and handles a seek past it', () => {
  const choice = { timing:'at',atSeconds:3.5 };
  expect(choiceIsDue(choice,['at'],3.4,false)).toBe(false);
  expect(choiceIsDue(choice,['at'],3.5,false)).toBe(true);
  expect(choiceIsDue(choice,['at'],7,false)).toBe(true);
  expect(choiceIsDue({timing:'ended'},['at'],7,false)).toBe(false);
  expect(choiceIsDue(choice,['ended'],2,true)).toBe(true);
});

it('uses the current video clock and respects the per-choice playback setting', () => {
  expect(choiceIsDue({ timing: 'at', atSeconds: 0 }, ['always'], 20, false)).toBe(false);
  expect(pausesOnReveal({ timing: 'at' })).toBe(false);
  expect(pausesOnReveal({ timing: 'at', pauseOnAppear: false })).toBe(false);
  expect(pausesOnReveal({ timing: 'at', pauseOnAppear: true })).toBe(true);
  expect(pausesOnReveal({ timing: 'ended', pauseOnAppear: true })).toBe(false);
});
