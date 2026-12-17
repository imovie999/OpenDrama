export function choiceIsDue(choice, timings, seconds, ended) {
  const timing = choice.timing || 'ended';
  if (timing !== 'at') return timings.includes(timing);
  return ended || (timings.includes('at') && seconds >= (choice.atSeconds ?? 0));
}

export function standalone(choice) {
  return !!choice.gesture && !['click','repeat','hold','delivery','panorama'].includes(choice.gesture);
}

export function pausesOnReveal(choice) {
  return (choice.timing === 'at' && choice.pauseOnAppear === true)
    || (standalone(choice) && choice.videoMode === 'pause');
}

export function hasPendingInteraction(node, shown) {
  return (node.choices || []).some(c => standalone(c) && pausesOnReveal(c)
    && shown.has(c.id) && !shown.has('done:' + c.id));
}

export function finishInteraction(button, choice, shown, video, node, reveal, ended) {
  shown.add('done:' + choice.id);
  button.remove();
  if (pausesOnReveal(choice) && !ended && !video.ended && !hasPendingInteraction(node, shown)) {
    void video.play().catch(() => {});
  }
  reveal(node, [], ended || video.ended);
}
