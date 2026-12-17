export function editDialogue(host, node, save, close) {
  const role = node.dialogue || {};
  const form = document.createElement('form');
  host.append(form);
  function add(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  function field(parent, label, value, max, tag = 'input') {
    const el = add(add(parent,'label',label),tag,'');
    if (tag === 'input') el.type = 'text';
    el.value = value ?? '';
    el.maxLength = max;
    return el;
  }
  function number(parent,label,value,min,max,step) {
    const el = field(parent,label,value,10);
    Object.assign(el,{type:'number',min,max,step,required:true});
    return el;
  }
  function button(parent,text,action) {
    const el = add(parent,'button',text);
    el.type = 'button';
    el.onclick = action;
    return el;
  }
  function section(title) {
    const card = add(form,'section','');
    add(card,'h4',title);
    return card;
  }
  add(form,'h3','互动详情 · AI对话');
  const character = section('角色与热点');
  const name = field(character,'角色名',role.name,80);
  const x = number(character,'热点横向位置（%）',role.x ?? 50,3,97,1);
  const y = number(character,'热点纵向位置（%）',role.y ?? 65,3,97,1);
  const speech = section('对话语音');
  const voice = add(add(speech,'label','朗读声音'),'select','');
  function voices() {
    const selected = voice.value || role.voice || '';
    voice.replaceChildren(new Option('设备默认中文声音',''));
    const names = new Set((window.speechSynthesis?.getVoices() || []).map(v => v.name));
    if (selected) names.add(selected);
    for (const v of names) voice.add(new Option(v,v));
    voice.value = selected;
  }
  voices();
  window.speechSynthesis?.addEventListener('voiceschanged',voices);
  const rate = number(speech,'语速（1 为正常）',role.rate ?? 1,0.5,2,0.1);
  const pitch = number(speech,'音调（1 为正常）',role.pitch ?? 1,0.5,2,0.1);
  const delivery = add(add(speech,'label','语气预设'),'select','');
  const presets = [['自定义',null,null],['自然',1,1],['低沉缓慢',0.8,0.8],['轻快明亮',1.2,1.2],['急促紧张',1.4,1.1]];
  for (const [label] of presets) delivery.add(new Option(label,label));
  function reflectPreset() {
    delivery.value = presets.find(([,speed,tone]) => speed === +rate.value && tone === +pitch.value)?.[0] || '自定义';
  }
  reflectPreset();
  rate.oninput = pitch.oninput = reflectPreset;
  delivery.onchange = () => {
    const [,speed,tone] = presets[delivery.selectedIndex];
    if (speed !== null) { rate.value = speed; pitch.value = tone; }
  };
  const topicCard = section('对话话题');
  const topics = add(topicCard,'div','');
  const rows = new Map();
  function row(topic = {}) {
    const box = add(topics,'fieldset','');
    const question = field(box,'玩家提问',topic.question,240);
    const answer = field(box,'角色回答',topic.answer,2000,'textarea');
    question.required = answer.required = true;
    const clue = field(box,'获得线索（选填）',topic.clue,100);
    rows.set(box,{question,answer,clue});
    button(box,'删除话题',() => { rows.delete(box); box.remove(); });
  }
  for (const t of role.topics || []) row(t);
  button(topicCard,'添加话题',() => { if (rows.size < 32) row(); });
  let preview;
  button(speech,'试听回答',() => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    window.speechSynthesis.cancel();
    preview = new SpeechSynthesisUtterance(rows.values().next().value?.answer.value || '你好，有什么想问的吗？');
    preview.lang = 'zh-CN';
    preview.voice = window.speechSynthesis.getVoices().find(v => v.name === voice.value) || null;
    preview.rate = rate.valueAsNumber;
    preview.pitch = pitch.valueAsNumber;
    window.speechSynthesis.speak(preview);
  });
  const clues = node.choices.length ? section('线索条件') : null;
  const gates = node.choices.map(c => [c,field(clues,'「' + c.label + '」所需线索（选填）',c.requiresClue,100)]);
  const footer = add(form,'footer','');
  button(footer,'取消',close);
  add(footer,'button','保存').type = 'submit';
  form.onsubmit = e => {
    e.preventDefault();
    if (rows.size && !name.value.trim()) { name.focus(); name.setCustomValidity('请输入角色名'); name.reportValidity(); name.setCustomValidity(''); return; }
    if (rows.size) node.dialogue = {name:name.value.trim(),x:+x.value,y:+y.value,voice:voice.value,rate:+rate.value,pitch:+pitch.value,
      topics:[...rows.values()].map(r => ({question:r.question.value,answer:r.answer.value,clue:r.clue.value.trim()}))};
    else delete node.dialogue;
    for (const [c,el] of gates) { if (el.value.trim()) c.requiresClue = el.value.trim(); else delete c.requiresClue; }
    save();
    close();
  };
  return () => {
    if (preview) window.speechSynthesis?.cancel();
    window.speechSynthesis?.removeEventListener('voiceschanged',voices);
    form.remove();
  };
}
