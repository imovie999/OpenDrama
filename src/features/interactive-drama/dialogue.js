import { markerIcon } from './marker-art.js';
export function createDialogue(stage, getVideo) {
  const clues = new Map(), gates = new Map();
  const elements = [];
  let panel, busy = false, deferred = [], finish, utterance, depth = 0;
  let muted = false;
  const synth = window.speechSynthesis;
  function stopVoice() {
    if (utterance) synth?.cancel();
    utterance = null;
  }
  function clear() {
    busy = false;
    deferred = [];
    finish = null;
    stopVoice();
    panel?.remove();
    panel = null;
    elements.splice(0).forEach(el => el.remove());
    gates.clear();
  }
  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    if (tag === 'button') el.type = 'button';
    parent.append(el);
    return el;
  }
  function gate(button, key) {
    if (!key) return;
    gates.set(button,key);
    button.disabled = !clues.has(key);
    button.title = button.disabled ? '需要线索：' + key : '';
  }
  function mount(node, index) {
    clear();
    depth = index;
    for (const [key, found] of clues) if (found > depth) clues.delete(key);
    const role = node.dialogue;
    if (!role?.topics?.length) return;
    const history = [];
    const trigger = add(stage,'button',role.name + ' · 交谈','role-hotspot');
    trigger.prepend(markerIcon('dialogue'));
    trigger.style.left = role.x + '%';
    trigger.style.top = role.y + '%';
    elements.push(trigger);
    trigger.onclick = () => {
      if (busy) return;
      busy = true;
      const video = getVideo();
      const resume = video && !video.paused && !video.ended;
      if (resume) video.pause();
      panel = add(stage,'dialog','','role-dialog');
      panel.setAttribute('aria-label','与' + role.name + '交谈');
      const head = add(panel,'header','');
      add(head,'strong',role.name);
      const sound = add(head,'button',muted ? '开启朗读' : '关闭朗读');
      sound.hidden = !synth;
      sound.onclick = () => { muted = !muted; if (muted) stopVoice(); sound.textContent = muted ? '开启朗读' : '关闭朗读'; };
      const leave = add(head,'button','返回剧情');
      const log = add(panel,'div','','role-log');
      log.setAttribute('role','log');
      const options = add(panel,'div','','role-topics');
      function append(topic, speak) {
        add(log,'p','我 · ' + topic.question);
        add(log,'p',role.name + ' · ' + topic.answer);
        if (topic.clue) add(log,'small','已获得线索 · ' + topic.clue);
        log.scrollTop = log.scrollHeight;
        if (speak && !muted && synth && window.SpeechSynthesisUtterance) {
          stopVoice();
          utterance = new SpeechSynthesisUtterance(topic.answer);
          utterance.lang = 'zh-CN';
          const voices = synth.getVoices();
          utterance.voice = voices.find(v => v.name === role.voice) || voices.find(v => /^zh/i.test(v.lang)) || null;
          utterance.rate = role.rate ?? 1;
          utterance.pitch = role.pitch ?? 1;
          synth.speak(utterance);
        }
      }
      for (const topic of history) append(topic,false);
      for (const topic of role.topics) {
        const question = add(options,'button',topic.question);
        question.onclick = () => {
          history.push(topic);
          if (topic.clue && !clues.has(topic.clue)) clues.set(topic.clue,depth);
          for (const [btn,key] of gates) gate(btn,key);
          append(topic,true);
        };
      }
      const dismiss = () => {
        stopVoice();
        busy = false;
        panel.remove();
        panel = null;
        trigger.focus();
        if (resume) video.play().catch(() => {});
        deferred.splice(0).forEach(fn => fn());
      };
      panel.oncancel = e => { e.preventDefault(); dismiss(); };
      leave.onclick = dismiss;
      panel.showModal();
    };
  }
  return { mount, clear, gate,
    restart() { clear(); clues.clear(); },
    hold(callback) { if (!busy) return false; deferred.push(callback); return true; },
    terminal(callback) {
      if (!elements.length) return false;
      if (!finish) {
        finish = add(stage,'button','查看结局','role-finish');
        elements.push(finish);
        finish.onclick = () => { clear(); callback(); };
      }
      return true;
    },
  };
}
