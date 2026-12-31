// 缺口清单：按页列出「哪一项水位还不是已证」，以及它现在是量化、结构、不足还是不适。
// 目的不是给个分数，是把「这一页还没交出来的那几行证据」指出来，
// 让下一轮照着补，而不是对着 47 个页名猜。
const fs = require('fs');
const path = require('path');
const f = path.join(__dirname, 'gate-all.json');
if (!fs.existsSync(f)) { console.log('先跑 node _local/gate-all.js'); process.exit(2); }
const rows = JSON.parse(fs.readFileSync(f, 'utf8'));

const KEYS = ['world', 'entry', 'feel', 'polish', 'tension', 'depth', 'readable', 'settle', 'shell'];
const CLAIM = {
  world: '一屏一个完整的世界', entry: '开场即入戏', feel: '手感', polish: '表现与声音',
  tension: '张力曲线', depth: '系统深度', readable: '失败可读', settle: '结算完整', shell: '独立外壳'
};
const TAG = { proven: '已证', measured: '量化', structural: '结构', na: '不适', unproved: '未证', manual: '人判' };

const per = {}, tally = {}, softBy = {};
for (const r of rows) {
  const d = r.detail;
  if (!d) { per[r.page] = { err: '没有明细' }; continue; }
  const m = {};
  for (const w of d.water || []) m[w.key] = TAG[w.strength] || w.strength;
  per[r.page] = m;
  const soft = [];
  for (const k of KEYS) {
    const t = m[k];
    if (!t) continue;
    if (t !== '已证') { soft.push(k); tally[k] = (tally[k] || 0) + 1; }
  }
  softBy[r.page] = soft;
}

console.log('页 · 尚未拿到硬证据的水位项');
const order = Object.keys(softBy).sort((a, b) => softBy[b].length - softBy[a].length || a.localeCompare(b));
for (const p of order) {
  const m = per[p] || {};
  const s = softBy[p] || [];
  console.log('  ' + (p + '           ').slice(0, 12) + (s.length
    ? s.map((k) => CLAIM[k] + '(' + m[k] + ')').join(' ') : '—全部已证'));
}
console.log('\n按项统计（47 页中还不是「已证」的页数）:');
for (const k of KEYS) console.log('  ' + CLAIM[k] + '  ' + (tally[k] || 0));
