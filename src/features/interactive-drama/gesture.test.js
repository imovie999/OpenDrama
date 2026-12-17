import { expect, it, vi } from 'vitest';
import { bindGesture, renderGestureMarker } from './gesture.js';
import { editInteractions } from './interaction-editor.js';

it('advances after the configured click count', () => {
  const btn = document.createElement('button');
  const advance = vi.fn();
  btn.onclick = advance;
  bindGesture(btn, {gesture: 'repeat', clickCount: 3});
  btn.click(); btn.click();
  expect(advance).not.toHaveBeenCalled();
  btn.click();
  expect(advance).toHaveBeenCalledOnce();
});

it('opens the palette alongside the unmodified inspector', () => {
  const frame = document.createElement('div');
  const body = frame.appendChild(document.createElement('main'));
  const styles = body.appendChild(document.createElement('section'));
  const add = vi.fn();
  const sides = editInteractions(frame,vi.fn(),add,vi.fn());
  sides.update({choices:[]},null);
  expect(styles.parentElement).toBe(body);
  expect(frame.querySelectorAll('.interaction-palette button')).toHaveLength(25);
  frame.querySelector('.interaction-palette button:nth-child(3)').click();
  expect(add).toHaveBeenCalledWith('hold','长按');
  sides.close();
  expect(styles.parentElement).toBe(body);
  expect(frame.children.length).toBe(1);
});

it.each(['click','repeat','hold'])('renders a labelled %s marker with editing coordinates', gesture => {
  const button = document.createElement('button');
  renderGestureMarker(button,{gesture,label:'拍肩膀',x:50,y:65},true);
  expect(button.classList.contains('gesture-marker')).toBe(true);
  expect(button.querySelector('.gesture-caption').textContent).toBe('拍肩膀');
  expect(button.querySelector('.gesture-coordinates').textContent).toBe('(0.50, 0.65)');
});
it('requires the configured swipe direction before advancing', () => {
  const btn = document.createElement('button');
  const advance = vi.fn();
  btn.onclick = advance;
  bindGesture(btn,{gesture:'swipe',direction:'left'});
  btn.click();
  btn.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
  expect(advance).not.toHaveBeenCalled();
  btn.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}));
  expect(advance).toHaveBeenCalledOnce();
});
it('shows the selected theme hex and commits a custom color', () => {
  const workspace = document.createElement('div');
  const panel = workspace.appendChild(document.createElement('main'));
  const change = vi.fn();
  const editor = editInteractions(panel,vi.fn(),vi.fn(),change);
  editor.update({choices:[{id:'a',gesture:'click'}]},'a');
  const picker = panel.querySelector('input[type=color]');
  const hex = panel.querySelector('output');
  expect(hex.textContent).toBe('#ef4444');
  picker.value = '#12ab34';
  picker.dispatchEvent(new Event('input'));
  expect(hex.textContent).toBe('#12ab34');
  picker.dispatchEvent(new Event('change'));
  expect(change).toHaveBeenCalledWith('a','accentColor','#12ab34');
});
it('offers panorama image sources and completion rules for the selected interaction', () => {
  const panel = document.createElement('main');
  document.body.append(panel);
  const change = vi.fn();
  const ui = editInteractions(panel,vi.fn(),vi.fn(),change);
  ui.update({choices:[{id:'p',gesture:'panorama',label:'环顾四周'}]},'p',[{id:'next',title:'下一幕'}],[{id:'img',kind:'image',name:'大厅',url:'./hall.jpg'}]);
  const details = panel.querySelector('.gesture-settings');
  expect(details.querySelector('input[type=file]')).toBeTruthy();
  const selects = details.querySelectorAll('select');
  const browse = details.querySelector('.panorama-sources button:last-child');
  expect(selects[0].parentElement.hidden).toBe(true);
  browse.click();
  expect(browse.getAttribute('aria-expanded')).toBe('true');
  expect(selects[0].parentElement.hidden).toBe(false);
  expect(selects[0].options[1].textContent).toBe('大厅');
  const result = details.querySelector('[aria-label="环顾完成后执行"]');
  result.value = 'next';
  result.dispatchEvent(new Event('change'));
  expect(change).toHaveBeenCalledWith('p','targetNodeId','next');
  ui.close();
  panel.remove();
});
it('applies a preset to the current gesture and reflects it in the picker and hex readout', () => {
  const panel = document.createElement('div');
  document.createElement('main').append(panel);
  const choice = {id:'a', gesture:'click'};
  const node = {choices:[choice]};
  const ui = editInteractions(panel,vi.fn(),vi.fn(),(id,key,value) => {
    expect(id).toBe(choice.id);
    choice[key] = value;
    ui.update(node,id);
  });
  ui.update(node,'a');
  expect(panel.querySelectorAll('.gesture-color-presets button')).toHaveLength(10);
  panel.querySelector('[aria-label="天蓝 #0ea5e9"]').click();
  expect(panel.querySelector('output').textContent).toBe('#0ea5e9');
  expect(panel.querySelector('input[type=color]').value).toBe('#0ea5e9');
  expect(panel.querySelector('[aria-label="天蓝 #0ea5e9"]').getAttribute('aria-pressed')).toBe('true');
});
it('renders a delivery target using the configured stage percentages', async () => {
  const { deliveryZone } = await import('./gesture.js');
  const host = document.createElement('div');
  const zone = deliveryZone(host,{deliveryArea:{left:34,top:12,width:50,height:30}});
  expect(zone.style.left).toBe('34%');
  expect(zone.style.top).toBe('12%');
  expect(zone.style.width).toBe('50%');
  expect(zone.style.height).toBe('30%');
});
it('commits one bounded target move on release and discards a cancelled touch', async () => {
  const { deliveryZone } = await import('./gesture.js');
  const host = document.createElement('div');
  host.getBoundingClientRect = () => ({width:400,height:200});
  const commit = vi.fn();
  const zone = deliveryZone(host,{},commit);
  zone.setPointerCapture = vi.fn();
  const point = (x,y) => ({button:0,pointerId:1,clientX:x,clientY:y,preventDefault:vi.fn(),stopPropagation:vi.fn()});
  zone.onpointerdown(point(210,20));
  zone.onpointermove(point(250,50));
  zone.onpointercancel(point(250,50));
  expect(zone.style.left).toBe('50%');
  expect(commit).not.toHaveBeenCalled();
  zone.onpointerdown(point(210,20));
  zone.onpointerup(point(600,-100));
  expect(commit).toHaveBeenCalledExactlyOnceWith({left:60,top:0,width:40,height:35});
});
it('opens the image upload for the delivery item in its own inspector', () => {
  const panel = document.createElement('main');
  document.body.append(panel);
  const upload = panel.appendChild(document.createElement('input'));
  upload.id = 'cse-image-upload--current';
  upload.click = vi.fn();
  const ui = editInteractions(panel,vi.fn(),vi.fn(),vi.fn());
  ui.update({choices:[{id:'item',gesture:'delivery',label:'钥匙'}]},'item');
  const trigger = panel.querySelector('.delivery-upload');
  expect(trigger.textContent).toBe('上传道具图片');
  trigger.click();
  expect(upload.click).toHaveBeenCalledOnce();
  ui.close();
  panel.remove();
});
it('previews delivery bounds and percentage during slider input before committing', () => {
  const panel = document.body.appendChild(document.createElement('main'));
  const zone = panel.appendChild(document.createElement('div'));
  zone.className = 'delivery-zone-editable';
  Object.assign(zone.dataset,{nodeId:'scene',choiceId:'item'});
  const save = vi.fn();
  const ui = editInteractions(panel,vi.fn(),vi.fn(),save);
  ui.update({id:'scene',choices:[{id:'item',gesture:'delivery'}]},'item');
  const controls = [...panel.querySelectorAll('label')];
  for (const [title,key] of [['左边距','left'],['上边距','top'],['宽度','width'],['高度','height']]) {
    const label = controls.find(el => el.textContent.startsWith(title));
    const slider = label.querySelector('input');
    slider.value = '23.5';
    slider.dispatchEvent(new Event('input'));
    expect(zone.style[key]).toBe('23.5%');
    expect(label.textContent).toContain('23.5%');
  }
  expect(save).not.toHaveBeenCalled();
  controls.find(el => el.textContent.startsWith('高度')).querySelector('input').dispatchEvent(new Event('change'));
  expect(save).toHaveBeenCalledWith('item','deliveryArea',expect.objectContaining({height:23.5}));
  ui.close();
  panel.remove();
});

it('opens AI dialogue settings from the interaction palette', () => {
  const panel = document.createElement('main');
  const openDialogue = vi.fn();
  const addChoice = vi.fn();
  const ui = editInteractions(panel, vi.fn(), addChoice, vi.fn(), openDialogue);
  ui.update({ choices: [] });
  [...panel.querySelectorAll('button')].find(button => button.textContent.includes('AI对话')).click();
  expect(openDialogue).toHaveBeenCalledOnce();
  expect(addChoice).not.toHaveBeenCalled();
  ui.close();
});

it('resizes the pictured delivery target within the stage without moving the item', async () => {
  const { deliveryZone } = await import('./gesture.js');
  const host = document.createElement('div');
  host.getBoundingClientRect = () => ({width:400,height:200});
  const commit = vi.fn();
  const image = 'data:image/png;base64,aGVsbG8=';
  const zone = deliveryZone(host,{deliveryImage:image},commit);
  expect(zone.querySelector('img').src).toBe(image);
  zone.setPointerCapture = vi.fn();
  const event = {target:zone.querySelector('button'),button:0,pointerId:2,clientX:0,clientY:0,
    preventDefault() {},stopPropagation() {}};
  zone.onpointerdown(event);
  zone.onpointerup({...event,clientX:200,clientY:-100});
  expect(commit).toHaveBeenCalledExactlyOnceWith({left:50,top:7,width:50,height:5});
  expect(deliveryZone(host,{deliveryImage:image}).querySelector('button')).toBeNull();
});

it('edits AI dialogue inside the shared interaction details panel', async () => {
  const { editDialogue } = await import('./dialogue-editor.js');
  const panel = document.body.appendChild(document.createElement('main'));
  const node = { choices: [] };
  const save = vi.fn();
  const ui = editInteractions(panel, vi.fn(), vi.fn(), vi.fn(),
    (host, close) => editDialogue(host, node, save, close));
  ui.update(node);
  const click = name => [...panel.querySelectorAll('button')].find(b => b.textContent.includes(name)).click();
  click('AI对话');
  const form = panel.querySelector('.gesture-settings form');
  expect(form.querySelector('h3').textContent).toContain('AI对话');
  click('添加话题');
  form.querySelector('input[type=text]').value = '老师';
  form.querySelector('fieldset input').value = '去哪？';
  form.querySelector('textarea').value = '学校';
  ui.update(node);
  expect(panel.querySelector('form')).toBe(form);
  click('保存');
  expect(save).toHaveBeenCalledOnce();
  expect(node.dialogue.topics[0].answer).toBe('学校');
  expect(panel.querySelector('form')).toBeNull();
  ui.close();
  panel.remove();
});

it('loads legacy down as 90 degrees and saves arbitrary angles', () => {
  const panel = document.createElement('div').appendChild(document.createElement('main'));
  const change = vi.fn();
  editInteractions(panel,vi.fn(),vi.fn(),change).update({choices:[{id:'a',gesture:'swipe',direction:'down'}]},'a');
  const input = panel.querySelector('[aria-label="滑动方向（度）"]');
  expect(input.value).toBe('90');
  input.value = '237';
  input.oninput();
  input.onchange();
  expect(change).toHaveBeenCalledWith('a','swipeAngle',237);
});
