const fs = require('fs');
const p = '_local/pages.js';
let s = fs.readFileSync(p, 'utf8');

// drive 末尾追加 entry 探测（它自己会 resetRun，必须最后）
s = s.replace('mode:s2.mode,shell:__shell()}', 'mode:s2.mode,shell:__shell(),entry:__entryAll()}');

// 世界：量化子项 —— 本帧绘制种类数与颜色层次；主观像不像仍留给人
s = s.replace(
  "world: { strength: 'manual', why: '景别、氛围层、HUD 克制，只能真机像素判' },",
  "world: { strength: 'measured', why: '景别/氛围层/HUD 克制已量化（本帧实体种类数 + 颜色层次 + 视口覆盖），像不像一个世界仍待人看',\n        probe: (b) => { const s = b.scene; return !!(s && s.kinds >= 8 && b.frame && b.frame.colors >= 40 && b.frame.viewCover >= 0.99); },\n        read: (b) => { const s = b.scene; return s ? (s.kinds + ' 类实体 / ' + (b.frame ? b.frame.colors : '?') + ' 色 / 覆盖 ' + (b.frame ? b.frame.viewCover : '?')) : 'n/a'; } },"
);

// 开场：横幅 + 未开始时按键无效
s = s.replace(
  "entry: { strength: 'manual', why: '首屏三秒是否读懂目标，只能人看' },",
  "entry: { strength: 'measured', why: '开局第一帧就给出章节横幅，且未开始时按键推不动人；是否真的「入戏」仍待人看',\n        probe: (b) => { const e = b.driveResult && b.driveResult.entry; return !!(e && e.shown && e.locked); },\n        read: (b) => { const e = b.driveResult && b.driveResult.entry; return e ? ('横幅「' + e.text + '」 未开始时位移 ' + e.moved) : 'n/a'; } },"
);

fs.writeFileSync(p, s);
console.log('entry=' + (s.indexOf('entry:__entryAll()') >= 0) + ' worldMeasured=' + /world: \{ strength: 'measured'/.test(s) + ' entryMeasured=' + /entry: \{ strength: 'measured'/.test(s));
