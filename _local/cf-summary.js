// cf.json 汇总：把「照样绿」分成三类，别混成一句「判据在自欺」
//   ① 独立证据抹不掉：世界/表现这两项对纯 DOM 页用的是真机像素，抹画布本来就不该影响它
//   ② 反证不可及：这一页没有那个钩子，或者钩子写成 const 与 window 两份，破坏只改得到一份
//   ③ 判据在自欺：以上都不是，破坏打中了、判据还说好——这才是要修的
const fs = require('fs');
const path = require('path');
const o = JSON.parse(fs.readFileSync(path.join(__dirname, 'cf.json'), 'utf8'));
const PAGES = require('./pages.js');
const HOOK_OF = {
  entry: '__probe', depth: '__md', tension: '__levels',
  readable: '__report', settle: '__forceEnd', shell: '__close'
};
const KEYS = ['world', 'entry', 'feel', 'polish', 'tension', 'depth', 'readable', 'settle', 'shell'];
const CLAIM = {
  world: '一屏一个完整的世界', entry: '开场即入戏', feel: '手感', polish: '表现与声音',
  tension: '张力曲线', depth: '系统深度', readable: '失败可读', settle: '结算完整', shell: '独立外壳'
};

const by = { red: [], green: [], na: [], err: [] };
const greens = { evidence: [], unreachable: [], selfCheat: [] };
for (const p of Object.keys(o.pages || {})) {
  const cfg = PAGES[p] || {};
  for (const k of Object.keys(o.pages[p])) {
    const v = o.pages[p][k];
    if (v === 'red') by.red.push(p + '·' + k);
    else if (v === 'na' || /^na/.test(v)) by.na.push(p + '·' + k);
    else if (v === 'green') {
      by.green.push(p + '·' + k);
      const lv = cfg.live || null;
      const hasLive = !!(lv && ((lv.colors >= 10) || (lv.els >= 80)));
      if ((k === 'world' || k === 'polish') && hasLive && !cfg.frames) greens.evidence.push(p + '·' + k);
      else if (HOOK_OF[k]) greens.unreachable.push(p + '·' + k);
      else greens.selfCheat.push(p + '·' + k);
    } else by.err.push(p + '·' + k + '=' + v);
  }
}
const n = (a) => a.length;
console.log('反证 ' + (n(by.red) + n(by.green) + n(by.na) + n(by.err)) + ' 条：'
  + '转红 ' + n(by.red) + ' · 照样绿 ' + n(by.green) + ' · 记不适 ' + n(by.na) + ' · 其他 ' + n(by.err));
console.log('绿里再分：独立证据 ' + n(greens.evidence) + ' · 反证不可及 ' + n(greens.unreachable) + ' · 判据自欺 ' + n(greens.selfCheat));

console.log('\n逐项（转红 / 照样绿 中：证据+不可及+自欺 / 不适）');
for (const k of KEYS) {
  const red = by.red.filter((x) => x.endsWith('·' + k)).length;
  const ev = greens.evidence.filter((x) => x.endsWith('·' + k)).length;
  const un = greens.unreachable.filter((x) => x.endsWith('·' + k)).length;
  const sc = greens.selfCheat.filter((x) => x.endsWith('·' + k)).length;
  const na = by.na.filter((x) => x.endsWith('·' + k)).length;
  if (!(red + ev + un + sc + na)) continue;
  console.log('  ' + CLAIM[k] + '  红 ' + red + ' / 证据 ' + ev + ' · 不可及 ' + un + ' · 自欺 ' + sc + ' / 不适 ' + na);
}
if (greens.selfCheat.length) {
  console.log('\n[WARN] 判据自欺（破坏打中了还说好）：');
  for (const x of greens.selfCheat) console.log('  ' + x);
}
if (greens.unreachable.length) {
  console.log('\n反证不可及（缺钩子或钩子双份，这条对它做不了）：');
  for (const x of greens.unreachable) console.log('  ' + x);
}
