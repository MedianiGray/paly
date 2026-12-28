const fs = require('fs');
const p = '_local/pages.js';
let s = fs.readFileSync(p, 'utf8');

// ascent 的 drive：跑完原流程后补 feel / shell / deep
const OLDD = "    drive: '__jump(0,0); __bot(1); __kernel.Clock.tick(1.2); __drop(); __kernel.Clock.tick(0.6); ({ st: __state(), lv: __levels(), diag: __diag() })',";
const NEWD = "    drive: '__jump(0,0); __bot(1); __kernel.Clock.tick(1.2); __drop(); __kernel.Clock.tick(0.6); var st0=__state(), lv0=__levels(), dg0=__diag(), fe=__feel(), sh=__shell(), dp=__deep(); ({ st: st0, lv: lv0, diag: dg0, feel: fe, shell: sh, deep: dp })',";
if (s.indexOf(OLDD) < 0) throw new Error('ascent drive anchor missing');
s = s.replace(OLDD, NEWD);

const OLDW = `      world: { strength: 'manual', why: '竖屏塔身与氛围层，只能真机像素判' },
      entry: { strength: 'structural', why: '开局三拍内不给操作，且驱动后能进 run', probe: (b) => !!(b.driveResult && b.driveResult.st && b.driveResult.st.mode === 'run') },
      feel: { strength: 'structural', why: '固定步长下逻辑时间在走；延迟没量', probe: (b) => !!(b.driveResult && b.driveResult.st && b.driveResult.st.timeUsed > 0) },
      polish: { strength: 'proven', why: '配色层次与渐变在用', probe: (b) => b.frame.colors >= 8 && b.frame.gradients >= 1 },
      tension: { strength: 'proven', why: '五章关卡可枚举出具体章数', probe: (b) => !!(b.driveResult && Array.isArray(b.driveResult.lv) && b.driveResult.lv.length >= 5) },
      depth: { strength: 'structural', why: '成就 30 / 图鉴 14 / 四种能力已存在', probe: () => true },
      readable: { strength: 'proven', why: '坠落能读出「哪一跳没接住」和下次怎么改', probe: (b) => !!(b.driveResult && b.driveResult.diag && b.driveResult.diag.last && b.driveResult.diag.last.cause) },
      settle: { strength: 'structural', why: '结算入口存在', probe: (b) => (b.hooks || []).includes('__forceEnd') },
      shell: { strength: 'manual', why: '暂停/重开/静音是否条条有出路，需人走一遍' }`;

const NEWW = `      world: { strength: 'measured', why: '竖屏塔身与氛围层：颜色层次与出界比例已量化，像不像一座塔仍需人看', probe: (b) => b.frame.colors >= 14 && b.frame.outsideRatio <= 0.6 },
      entry: { strength: 'proven', why: '开场仪式期（0.9 秒）内输入被锁，仪式走完才能动，之后驱动可进 run', probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(b.driveResult && b.driveResult.st && b.driveResult.st.mode === 'run' && f && f.rite >= 0.5 && f.riteSteps >= 100); }, read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? ('仪式 ' + f.rite + 's / ' + f.riteSteps + ' 步后解锁') : 'n/a'; } },
      feel: { strength: 'proven', why: '按下跳键到 y 真的变化，只用了几个逻辑步', probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(f && f.moved && f.ms <= 60); }, read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? (f.ms + 'ms / ' + f.steps + ' 步（dy ' + f.dy + '）') : 'n/a'; } },
      polish: { strength: 'proven', why: '配色层次与渐变在用', probe: (b) => b.frame.colors >= 8 && b.frame.gradients >= 1 },
      tension: { strength: 'proven', why: '五章关卡可枚举出具体章数', probe: (b) => !!(b.driveResult && Array.isArray(b.driveResult.lv) && b.driveResult.lv.length >= 5), read: (b) => { const lv = b.driveResult && b.driveResult.lv; return lv ? (lv.length + ' 关') : 'n/a'; } },
      depth: { strength: 'proven', why: '成就/图鉴/能力真在存档结构里，且换种子关卡必换一套', probe: (b) => { const d = b.driveResult && b.driveResult.deep; return !!(d && d.achTotal >= 20 && d.codexTotal >= 8 && d.lvCount >= 50 && d.seedDiff); }, read: (b) => { const d = b.driveResult && b.driveResult.deep; return d ? ('成就 ' + d.ach + '/' + d.achTotal + ' 图鉴 ' + d.codex + '/' + d.codexTotal + ' 关卡 ' + d.lvCount + ' 换种子换套=' + d.seedDiff) : 'n/a'; } },
      readable: { strength: 'proven', why: '坠落能读出「哪一跳没接住」和下次怎么改', probe: (b) => !!(b.driveResult && b.driveResult.diag && b.driveResult.diag.last && b.driveResult.diag.last.cause) },
      settle: { strength: 'proven', why: '通关进结算层，且同时给出「下一关/再来一局」与「回地图」两条出路', probe: (b) => { const s = b.driveResult && b.driveResult.shell; if (!s) return false; const m = {}; s.steps.forEach((x) => { m[x.n] = x.ok; }); return !!(m['通关→结算层'] && m['结算层有「下一关/再来」'] && m['结算层有「回地图」']); } },
      shell: { strength: 'proven', why: '暂停/继续/重开本关/静音/通关结算，十步逐个走通', probe: (b) => { const s = b.driveResult && b.driveResult.shell; return !!(s && s.ok); }, read: (b) => { const s = b.driveResult && b.driveResult.shell; return s ? (s.ok ? s.steps.length + ' 步全通' : '卡在 ' + (s.bad || []).join(',')) : 'n/a'; } }`;

if (s.indexOf(OLDW) < 0) throw new Error('ascent water anchor missing');
s = s.replace(OLDW, NEWW);

fs.writeFileSync(p, s);
console.log('drive=' + (s.indexOf('fe=__feel()') >= 0) + ' water=' + /feel: \{ strength: 'proven'/.test(s));
