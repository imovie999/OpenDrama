// Fixed geometry only. User captions and images are added separately by the renderer.
const markerFrames = {
  ring: 'M24 2a22 22 0 1 1 0 44a22 22 0 1 1 0-44',
  tile: 'M13 3H35Q45 3 45 13V35Q45 45 35 45H13Q3 45 3 35V13Q3 3 13 3Z',
  hex: 'M21 3Q24 1 27 3L42 11Q44 12 44 16V32Q44 36 42 37L27 45Q24 47 21 45L6 37Q4 36 4 32V16Q4 12 6 11Z',
  pill: 'M17 8H31a16 16 0 0 1 0 32H17a16 16 0 0 1 0-32',
  cut: 'M11 4H44V37L37 44H4V11Z',
  badge: 'M24 2L43 9V24Q43 38 24 46Q5 38 5 24V9Z',
  bubble: 'M11 5H37Q45 5 45 13V30Q45 38 37 38H22L12 45V38Q3 38 3 30V13Q3 5 11 5Z',
  speed: 'M12 7H45L36 41H3Z',
  camera: 'M7 11H15L18 6H30L33 11H41Q46 11 46 16V36Q46 41 41 41H7Q2 41 2 36V16Q2 11 7 11Z',
};

// Accent, silhouette, white pictogram, animated accent, instruction.
const markerDesigns = {
  click: ['#ef4444','ring','M21 26V15a3 3 0 0 1 6 0V23L31 24L36 27V32L32 38H22L14 28Q13 24 17 25L21 29','M14 18a10 10 0 1 1 20 0','点一下'],
  repeat: ['#ff8540','pill','M10 24h4m-2-2v4M22 24h4m-2-2v4M34 24h4m-2-2v4','M17 16l6-3m-6 19 6 3M28 16l5-3m-5 19 5 3','连续点击'],
  hold: ['#a78bfa','ring','M21 24v-6a3 3 0 0 1 6 0v6m-11 2v-7a8 8 0 0 1 16 0v8m-13 5q2-4 2-8m6 0q0 6-3 10m6-2 2-5','M24 6a18 18 0 1 1-18 18','按住再松开'],
  swipe: ['#22c3ff','pill','M13 24H37M28 15l9 9-9 9','M7 20v8','沿箭头滑动'],
  fishing: ['#2dd4bf','ring','M27 16v11a7 7 0 0 1-14 0v-5l5 4m9-16a3 3 0 1 0 0 6a3 3 0 1 0 0-6','M34 11Q46 24 34 37M24 40h-5','按住直到满圈'],
  rhythm: ['#ff914d','tile','M10 24h21a10 9 0 0 1-20 0m20 0 8-5M16 38h11','M15 18q-4-3 0-7m6 7q-4-4 0-10m6 10q-4-3 0-7','跟拍翻面'],
  anywhere: ['#facc15','cut','M19 16l15 10-7 1-3 7Z','M10 17v-7h7M31 10h7v7M38 31v7h-7M17 38h-7v-7','点任意位置'],
  trace: ['#38bdf8','hex','M11 31C25 31 10 15 23 15S24 33 36 25','M31 22l6 2-2 6M10 29v4','沿线拖动'],
  points: ['#c084fc','tile','M11 28h8v8h-8zM20 10h8v8h-8zM30 28h8v8h-8z','M15 23l2-4m14 0 2 4M23 32h3','按顺序点亮'],
  dodge: ['#f43f5e','speed','M17 17l-7 7 5 7m16-14 6 7-9 7','M27 13l-9 12h9l-7 10','左右躲闪'],
  quiz: ['#818cf8','bubble','M17 17a7 6 0 1 1 10 5q-3 1-3 4','M24 31v1','选择答案'],
  auto: ['#60a5fa','ring','M24 14v11l7 4M18 9a16 16 0 1 0 12 0','M31 7l6 5-7 2','倒计时触发'],
  photo: ['#fbbf24','camera','M24 15a10 10 0 1 1 0 20a10 10 0 1 1 0-20','M19 25q0-5 5-5m13-3h2','定格拍照'],
  puzzle: ['#34d399','tile','M10 17h7a5 5 0 1 1 9 0h6v7a5 5 0 1 1 0 9v5H10v-7a5 5 0 1 0 0-9Z','M20 24v7m-3-3 3 3 3-3','交换拼块'],
  inspect: ['#22d3ee','hex','M24 10l11 6v12l-11 6-11-6V16Zm0 24V22l11-6m-11 6-11-6','M10 31q11 13 27 1m0 0-2 6','拖动旋转'],
  scene: ['#facc15','hex','M20 12a10 10 0 1 1 0 20a10 10 0 1 1 0-20m8 17 9 9','M20 17v10m-5-5h10','旋转寻物'],
  chase: ['#fb7185','cut','M17 15h20v14H17zM17 20h20M27 26l8 8-5-1-2 4Z','M9 22h4m-5 6h5m-2 6h8','追着点击'],
  note: ['#f59e0b','tile','M23 11H11v26h24v-9M18 30l2-7 13-13 5 5-13 13Z','M30 14l4 4','输入文字'],
  map: ['#84cc16','cut','M9 13l10-4 10 5 10-4v25l-10 4-10-5-10 4Zm10-4v11m0 10v4m10-20v6m0 12v7','M14 28q8-12 13-3l6-5','画线连地标'],
  lock: ['#fbbf24','badge','M16 21v-4a8 8 0 0 1 16 0v4M13 21h22v14H13Z','M24 26v4','输入密码'],
  delivery: ['#fb923c','hex','M11 17l13-7 13 7v14l-13 7-13-7ZM11 17l13 7 13-7M24 24v14','M18 14l13 7v6','拖入目标'],
  panorama: ['#2dd4bf','ring','M10 20a15 6 0 1 0 28 0M12 16q12-7 24 0','M32 20l6 1-1-6','环顾四周'],
  dialogue: ['#a78bfa','bubble','M13 22h2m8 0h2m8 0h2','','交谈'],
};

export function markerColor(kind) {
  return markerDesigns[kind]?.[0] || '#ef4444';
}

export function markerIcon(kind) {
  const [,frame,icon,accent,help] = markerDesigns[kind] || markerDesigns.click;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 48 48');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('marker-art');
  svg.dataset.kind = kind;
  svg.dataset.hint = help;
  for (const [role,d] of [['frame',markerFrames[frame]],['symbol',icon],['detail',accent]]) {
    const part = document.createElementNS(ns,'path');
    part.setAttribute('d',d);
    part.classList.add('marker-'+role);
    svg.append(part);
  }
  return svg;
}
