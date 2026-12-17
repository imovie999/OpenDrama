import { interactionPlugins } from "./interaction-plugins.js";
import { markerColor, markerIcon } from './marker-art.js';
import { activities } from './activities.js';
import { swipeAngle } from './gesture.js';
import { createPanorama, panoramaCoverage } from './panorama.js';
import { preparePanorama } from './panorama-image.js';
const names = { click: '单次点击', repeat: '连续点击', hold: '长按', swipe: '滑动', delivery:'拖拽交付', panorama:'360°环视' };

const games = activities();
for (const [key,[name]] of Object.entries(games)) names[key] = name;
const catalog = [
  ['☝','单次点击','click'], ['↟','连续点击','repeat'], ['◷','长按','hold'],
  ['↗','滑动','swipe'], ['♧',names.fishing,'fishing'], ['♨',names.rhythm,'rhythm'],
  ['☞',names.anywhere,'anywhere'], ['➤',names.trace,'trace'], ['⊕',names.points,'points'],
  ['ϟ',names.dodge,'dodge'], ['☷',names.quiz,'quiz'], ['ϟ',names.auto,'auto'],
  ['▣',names.photo,'photo'], ['◇',names.puzzle,'puzzle'], ['◎','360°环视','panorama'],
  ['▱',names.inspect,'inspect'], ['♧',names.scene,'scene'], ['➤',names.chase,'chase'],
  ['⬡','拖拽交付','delivery'], ['✎',names.map,'map'],
  ...Array.from(interactionPlugins.values(),p=>[p.icon,p.name,p.id]),
  ['♧','Unity小游戏'], ['✧','AI配方选择'], ['◌','AI对话','dialogue']
];

export function editInteractions(panel, select, addChoice, change, openDialogue) {
  let adding = true;
  let dialogueId;
  let disposeDialogue;

  function add(parent, tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const left = add(panel,'aside');
  left.className = 'interaction-list';
  left.setAttribute('aria-label','互动列表');
  const right = add(panel,'aside');
  right.className = 'gesture-settings';
  right.setAttribute('aria-label','互动详情');
  function fitDetails() {
      const room = (panel.parentElement?.clientWidth ?? 0) - panel.offsetLeft - panel.offsetWidth;
      panel.style.setProperty('--gesture-shift',Math.min(0,room - right.offsetWidth - 12) + 'px');
  }
  let options;
  function section(title) {
    options = add(right,'section');
    add(options,'h4',title);
  }
  function input(title,type,value,action,attrs = {}) {
    const el = add(add(options,'label',title),'input');
    Object.assign(el,{type},attrs);
    if (type === 'checkbox') el.checked = value;
    else el.value = value;
    el.onchange = () => action(type === 'checkbox' ? el.checked : el.value);
  }
  function button(parent,text,action) {
    const el = add(parent,'button',text);
    el.type = 'button';
    el.onclick = action;
    return el;
  }
  function field(title,entries,value,action) {
    const el = add(add(options,'label',title),'select');
    for (const [key,name] of entries) el.add(new Option(name,key));
    el.value = value;
    el.onchange = () => action(el.value);
  }
  return {
    update(node,id,nodes = [],assets = []) {
      left.replaceChildren();
      const header = add(left,'header');
      add(header,'strong','⚡ 互动列表');
      add(header,'small',String(node.choices.length));
      button(header,adding ? '返回列表' : '＋ 添加',() => {
        adding = !adding;
        this.update(node,id,nodes,assets);
      });
      if (adding) {
        add(left,'h4','选择要添加的玩法');
        const grid = add(left,'div');
        grid.className = 'interaction-palette';
        for (const [symbol,name,key] of catalog) {
          const tile = button(grid,name,() => {
            if (key === 'dialogue') {
              disposeDialogue?.();
              right.replaceChildren();
              right.hidden = false;
              dialogueId = id;
              fitDetails();
              disposeDialogue = openDialogue(right, () => {
                disposeDialogue?.();
                disposeDialogue = undefined;
                this.update(node,id,nodes,assets);
              });
              return;
            }
            adding = false;
            addChoice(key,name);
          });
          tile.disabled = !key;
          if (!key) tile.title = '暂未接入';
          const icon = document.createElement('span');
          icon.ariaHidden = 'true';
          if (key) {
            icon.style.setProperty('--marker-color',markerColor(key));
            icon.append(markerIcon(key));
          } else icon.textContent = symbol;
          tile.prepend(icon);
        }
      } else for (const c of node.choices) {
        button(left,c.label || names[c.gesture || 'click'],() => select(c.id)).setAttribute('aria-pressed',String(c.id === id));
      }
      if (disposeDialogue && dialogueId === id && adding) return;
      disposeDialogue?.();
      disposeDialogue = undefined;
      right.replaceChildren();
      const c = node.choices.find(item => item.id === id);
      right.hidden = !c?.gesture;
      if (right.hidden) { panel.style.removeProperty('--gesture-shift'); return; }
      fitDetails();
      add(right,'h3','互动详情 · ' + names[c.gesture]);
      section('玩法与判定');
      const picker = add(options,'details');
      add(picker,'summary',names[c.gesture] + ' · 切换玩法');
      const descriptions = { click:'点击标记一次', repeat:'达到指定点击次数', hold:'持续按住后松开', swipe:'沿指定方向滑动', delivery:'将道具拖入交付区域', panorama:'探索全景画面的左右两侧' };
      for (const [key,name] of Object.entries(names)) {
        const row = button(picker,'',() => change(c.id,'gesture',key));
        row.className = 'gesture-preset';
        row.setAttribute('aria-pressed',String(key === c.gesture));
        const icon = add(row,'i');
        icon.style.setProperty('--marker-color',markerColor(key));
        icon.append(markerIcon(key));
        const text = add(row,'span');
        add(text,'strong',name);
        add(text,'small',descriptions[key] || games[key]?.[1]);
      }
      if (c.gesture === 'repeat' || c.gesture === 'hold') {
        const repeat = c.gesture === 'repeat';
        const values = repeat ? [2,3,4,5,8,10] : [500,800,1000,1500,2000,3000];
        field(repeat ? '判定 · 点击次数' : '判定 · 长按时长',values.map(v => [v,repeat ? v + ' 次' : v / 1000 + ' 秒']),
          repeat ? c.clickCount || 3 : c.holdMs || 800,v => change(c.id,repeat ? 'clickCount' : 'holdMs',Number(v)));
      }
      const set = (key,value) => change(c.id,key,value);
      if (c.gesture === 'delivery') {
        section('交付物品');
        input('物品名称','text',c.label,v => set('label',v),{maxLength:60});
        const uploadItem = button(options,c.buttonImage ? '更换道具图片' : '上传道具图片',() => panel.querySelector('input[id^="cse-image-upload"]').click());
        uploadItem.className = 'delivery-upload';
        if (c.buttonImage) {
          const thumbnail = document.createElement('img');
          thumbnail.src = c.buttonImage; thumbnail.alt = '当前道具图片';
          uploadItem.prepend(thumbnail);
        }
        add(options,'small','PNG、JPG 或 WebP，最大 10 MB');
        input('物品大小','range',c.widthPct || 18,v => set('widthPct',Number(v)),{min:4,max:60});
        section('交付区域');
        const uploadZone = button(options,c.deliveryImage ? '更换区域图片' : '上传区域图片',
          () => panel.querySelector('input[id^="delivery-image-upload"]').click());
        uploadZone.className = 'delivery-upload';
        if (c.deliveryImage) {
          const thumbnail = document.createElement('img');
          thumbnail.src = c.deliveryImage;
          thumbnail.alt = '当前交付区域图片';
          uploadZone.prepend(thumbnail);
          button(options,'移除区域图片',() => set('deliveryImage',''));
        }
        const area = {left:50,top:7,width:40,height:35,...c.deliveryArea};
        for (const [key,title,min,max] of [
          ['left','左边距',0,100-area.width],['top','上边距',0,100-area.height],
          ['width','宽度',5,100-area.left],['height','高度',5,100-area.top]
        ]) {
          const label = add(options,'label');
          const caption = add(label,'span',title + '（' + area[key] + '%）');
          const slider = add(label,'input');
          Object.assign(slider,{type:'range',min,max,step:0.1,value:area[key]});
          slider.oninput = () => {
            caption.textContent = title + '（' + slider.value + '%）';
            for (const zone of document.querySelectorAll('.delivery-zone-editable')) {
              if (zone.dataset.nodeId === node.id && zone.dataset.choiceId === c.id) {
                zone.style[key] = slider.value + '%';
              }
            }
          };
          slider.onchange = () => set('deliveryArea',{...area,[key]:Number(slider.value)});
        }
        section('交付完成后');
        field('执行效果',[['','继续播放'],...nodes.map(n => [n.id,'跳转到 · ' + n.title])],c.targetNodeId || '',v => set('targetNodeId',v || null));
        return;
      }
      if (c.gesture === 'panorama') {
        section('两端共同配置');
        input('提示文字','text',c.label,v => set('label',v),{maxLength:60});
        const title = add(options,'div');
        title.className = 'panorama-setting-title';
        add(title,'strong','360° 全景图');
        add(title,'small','需 2:1 全景图，支持 GIF');
        const sources = add(options,'div');
        sources.className = 'panorama-sources';
        const position = c.panoramaPosition;
        const points = c.requiredViews ?? [];
        let direction;
        const mark = button(options,position ? '将画面中心设为触发位置' : '将画面中心设为必看位置',() => {
          if (position && direction) set('panoramaPosition',{...position,...direction});
          else if (direction && points.length < 32) set('requiredViews',[...points,direction]);
        });
        mark.disabled = true;
        for (const [index,point] of (position ? [] : points).entries()) {
          button(options,'移除位置 ' + (index+1) + '（水平 ' + point.yaw + '°，俯仰 ' + point.pitch + '°）',
            () => set('requiredViews',points.filter((_,i) => i !== index)));
        }
        if (c.panoramaImage) {
          const surface = add(options,'div');
          surface.className = 'panorama-inline-preview';
          const preview = add(surface,'img');
          preview.alt = '当前全景图';
          preview.draggable = false;
          const readout = add(options,'small','按住画面拖动环视');
          preview.onload = () => {
            if (!surface.isConnected) return;
            const viewer = createPanorama(surface);
            const measure = panoramaCoverage();
            viewer.bind(preview);
            viewer.explore((yaw,pitch,aspect) => {
              direction = {yaw:Math.round(yaw),pitch:Math.round(pitch)};
              if (position) readout.textContent = '当前视角：水平 ' + direction.yaw + '°，俯仰 ' + direction.pitch + '°';
              else readout.textContent = '已观看图片 ' + measure(yaw,pitch,aspect) + '% · 目标 ' + (c.coveragePercent ?? 100) + '%';
            },false);
            if (surface.querySelector('canvas').hidden) readout.textContent = '当前设备无法显示全景';
            else {
              direction = {yaw:0,pitch:0};
              mark.disabled = !position && points.length >= 32;
            }
          };
          preview.src = c.panoramaImage;
        }
        const upload = add(options,'input');
        upload.type = 'file'; upload.accept = 'image/png,image/jpeg,image/webp,image/gif'; upload.hidden = true;
        function sourceTile(text,path,action) {
          const tile = button(sources,text,action);
          const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
          svg.setAttribute('viewBox','0 0 24 24');
          svg.setAttribute('aria-hidden','true');
          const line = document.createElementNS(svg.namespaceURI,'path');
          line.setAttribute('d',path);
          svg.append(line);
          tile.prepend(svg);
          return tile;
        }
        sourceTile('本地上传','M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',() => upload.click());
        const message = add(options,'p');
        message.setAttribute('role','status');
        async function load(source) {
          message.textContent = '正在处理图片…';
          try {
            const data = await preparePanorama(source);
            if (message.isConnected) set('panoramaImage',data);
          } catch (err) { message.textContent = /2:1|GIF/.test(err.message) ? err.message : '无法读取图片，请检查格式或改用本地上传'; }
        }
        upload.onchange = async () => {
          if (!upload.files[0]) return;
          const url = URL.createObjectURL(upload.files[0]);
          try { await load(url); } finally { URL.revokeObjectURL(url); }
        };
        const images = assets.filter(a => a.kind === 'image' && a.url);
        const library = add(options,'div');
        library.hidden = true;
        const browse = sourceTile('从资产库选择','M3 18V5h7l2 3h8v3M3 19l3-8h16l-3 8z',() => {
          library.hidden = !library.hidden;
          browse.setAttribute('aria-expanded',String(!library.hidden));
          if (!library.hidden) library.querySelector('select')?.focus();
        });
        browse.setAttribute('aria-expanded','false');
        if (images.length) {
          const selectImage = add(library,'select');
          selectImage.setAttribute('aria-label','资产库全景图');
          selectImage.add(new Option('选择图片',''));
          for (const image of images) selectImage.add(new Option(image.name,image.id));
          selectImage.onchange = () => {
            const asset = images.find(a => a.id === selectImage.value);
            if (asset) void load(asset.url);
          };
        } else add(library,'small','资产库暂无图片');
        const note = add(options,'p',position ? '拖动全景预览，将目标移到画面中心，再点击设置触发位置。' : '将 2:1 全景图渲染为球形环境。用鼠标或手指拖动画面，将必看位置拖到画面中心后标记。玩家需看齐所有标记位置，并达到设定的图片观看比例。');
        note.className = 'panorama-setting-note';
        section('反应规则');
        field('触发条件',[['coverage','观看比例'],['position','看到指定位置']],position ? 'position' : 'coverage',mode =>
          set('panoramaPosition',mode === 'position' ? {yaw:0,pitch:0,prompt:'已找到指定位置',seconds:3} : null));
        if (position) {
          add(options,'small','触发位置：水平 ' + position.yaw + '°，俯仰 ' + position.pitch + '°');
          input('到达后的提示语','text',position.prompt,v => set('panoramaPosition',{...position,prompt:v}),{maxLength:120});
          input('提示停留秒数','number',position.seconds,v => set('panoramaPosition',{...position,seconds:Math.min(3600,Math.max(0,Number(v)||0))}),{min:0,max:3600,step:'any'});
          add(options,'small','提示结束后从断点继续播放');
          return;
        }
        const threshold = add(options,'label');
        const value = add(threshold,'strong');
        const slider = add(threshold,'input');
        Object.assign(slider,{type:'range',min:1,max:100,step:1,value:c.coveragePercent ?? 100});
        slider.setAttribute('aria-label','完成所需图片观看比例');
        const showThreshold = () => { value.textContent = '完成所需图片观看比例 · ' + slider.value + '%'; };
        slider.oninput = showThreshold;
        slider.onchange = () => set('coveragePercent',Number(slider.value));
        showThreshold();
        const rules = add(options,'div');
        rules.className = 'panorama-rules';
        const heading = add(rules,'div');
        heading.className = 'panorama-setting-title';
        add(heading,'strong','环顾完成后执行');
        add(heading,'small','1 项效果');
        const effect = add(rules,'div');
        effect.className = 'panorama-effect';
        const result = add(effect,'select');
        result.setAttribute('aria-label','环顾完成后执行');
        result.add(new Option('▶  继续播放',''));
        for (const n of nodes) result.add(new Option('跳转到 · ' + n.title,n.id));
        result.value = c.targetNodeId || '';
        result.onchange = () => set('targetNodeId',result.value || null);
        add(effect,'small',c.targetNodeId ? '完成环视后进入所选分支' : '从断点继续播放视频');
        return;
      }
      if (c.gesture === 'swipe') {
        const row = add(options,'div');
        const title = add(row,'div');
        const dial = add(row,'div');
        dial.style.cssText = 'display:grid;place-items:center;width:76px;height:76px;margin:6px auto;border-radius:50%;border:1px solid #93baff;background:#eff6ff;color:#155eef;touch-action:none;cursor:grab;user-select:none';
        const arrow = add(dial,'span','⟶');
        arrow.style.fontSize = '32px';
        const range = add(row,'input');
        range.type = 'range';
        range.max = '359';
        range.setAttribute('aria-label','滑动方向（度）');
        function rotate(angle) {
          range.value = String(angle);
          title.textContent = '滑动方向 · ' + angle + '°（拖动箭头旋转）';
          arrow.style.transform = 'rotate(' + angle + 'deg)';
        }
        rotate(swipeAngle(c));
        function drag(e) {
          const box = dial.getBoundingClientRect();
          const x = e.clientX - box.left - box.width/2;
          const y = e.clientY - box.top - box.height/2;
          if (Math.hypot(x,y) > 4) rotate((Math.round(Math.atan2(y,x)*180/Math.PI)+360)%360);
        }
        dial.onpointerdown = e => { dial.setPointerCapture(e.pointerId); drag(e); };
        dial.onpointermove = e => { if (dial.hasPointerCapture(e.pointerId)) drag(e); };
        dial.onpointerup = e => { drag(e); range.onchange(); };
        dial.onpointercancel = () => rotate(swipeAngle(c));
        range.oninput = () => rotate(range.valueAsNumber);
        range.onchange = () => set('swipeAngle',range.valueAsNumber);
      }
      if (games[c.gesture]) {
        add(options,'small',games[c.gesture][1]);
        if (['points','chase','rhythm','dodge'].includes(c.gesture)) {
          input('目标次数','number',c.clickCount || 3,v => set('clickCount',Math.min(10,Math.max(2,Math.round(Number(v)) || 3))),{min:2,max:10});
        }
        const periods = {auto:'延迟',dodge:'每次反应时间',chase:'移动间隔',rhythm:'每拍时长',fishing:'长按时长'};
        if (periods[c.gesture]) {
          input(periods[c.gesture]+'（秒）','number',(c.periodMs || 2000)/1000,
            v => set('periodMs',Math.max(500,Math.min(60000,Math.round(Number(v)*1000)))),{min:0.5,max:60,step:0.1});
        }
        if (['quiz','lock','note'].includes(c.gesture)) {
          input('题目或提示','text',c.prompt || '',v => set('prompt',v),{maxLength:200});
        }
        if (c.gesture === 'quiz') {
          add(options,'small','默认题目：哪种颜色由红色和黄色混合而成？');
          const answers = (c.answers || '橙色|蓝色|紫色').split('|');
          answers.forEach((answer,i) => input('选项 '+(i+1),'text',answer,v => {
            answers[i] = v.trim().replaceAll('|','｜') || answer;
            set('answers',answers.join('|'));
          },{maxLength:60}));
          field('正确答案',answers.map((a,i)=>[i,a]),c.correctIndex || 0,v=>set('correctIndex',Number(v)));
        }
        interactionPlugins.get(c.gesture)?.settings?.({input,c,set});
        if (['inspect','scene'].includes(c.gesture)) button(options,'上传方块贴图',()=>panel.querySelector('input[id^="cse-image-upload"]').click());
      }
      if (c.gesture !== 'auto') input('限时完成','checkbox',!!c.timeLimit,v => set('timeLimit',v ? 5 : 0));
      if (c.timeLimit && c.gesture !== 'auto') input('时间窗（秒）','number',c.timeLimit,v => set('timeLimit',Math.min(60,Math.max(1,Number(v)||5))),{min:1,max:60});
      section('外观与文案');
      input('文案','text',c.label,v => set('label',v),{maxLength:60});
      input('整体大小','range',c.widthPct || 18,v => set('widthPct',Number(v)),{min:10,max:54});
      const colorRow = add(options,'div');
      colorRow.className = 'gesture-color-row';
      add(colorRow,'span','主题色');
      const custom = add(colorRow,'label');
      custom.className = 'gesture-custom-color';
      const colorPicker = add(custom,'input');
      colorPicker.type = 'color';
      colorPicker.value = c.accentColor || markerColor(c.gesture);
      colorPicker.setAttribute('aria-label','自定义颜色');
      add(custom,'span','自定义颜色');
      const hex = add(colorRow,'output',colorPicker.value);
      colorPicker.oninput = () => { hex.textContent = colorPicker.value; };
      colorPicker.onchange = () => set('accentColor',colorPicker.value);
      const palette = add(options,'div');
      palette.className = 'gesture-color-presets';
      palette.setAttribute('role','group');
      palette.setAttribute('aria-label','常用主题色');
      for (const [name,color] of [['墨黑','#0f172a'],['石板灰','#475569'],['白','#ffffff'],['天蓝','#0ea5e9'],['青绿','#14b8a6'],['绿','#22c55e'],['橙','#f59e0b'],['红','#ef4444'],['紫','#8b5cf6'],['粉','#ec4899']]) {
        const swatch = button(palette,'',() => set('accentColor',color));
        swatch.style.backgroundColor = color;
        swatch.title = name + ' ' + color;
        swatch.setAttribute('aria-label',swatch.title);
        swatch.setAttribute('aria-pressed',String(colorPicker.value === color));
      }
      if (c.gesture === 'repeat' || c.gesture === 'hold') input('显示进度读数','checkbox',c.readout !== false,v => set('readout',v));
      input('手势引导','checkbox',!!c.guide,v => set('guide',v));
      section('互动结果');
      field('交互时视频播放模式',[['free','自由播放'],['pause','暂停']],c.videoMode || 'free',v => set('videoMode',v));
      const targets = [['','选择分支'],...nodes.map(n => [n.id,n.title])];
      field('成功时跳转',targets,c.targetNodeId || '',v => set('targetNodeId',v || null));
      if (c.gesture !== 'auto' && (c.timeLimit || games[c.gesture])) field('失败时',[['','重新尝试'],...targets.filter(([id]) => id)],c.failTarget || '',v => set('failTarget',v));
    },
    close() {
      disposeDialogue?.();
      left.remove(); right.remove(); panel.style.removeProperty('--gesture-shift');
    }
  };
}
