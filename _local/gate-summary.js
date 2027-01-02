// 全站闸门汇总：两层结论分开报
// 契约层 = 这一页有没有画错/越界/总线接不接得上（fails 必须为空）
// 水位层 = 这一页单独拿出来像不像一款大型游戏：九项里被覆盖了几项，
//          「已证 N/9」是硬证据（可复算），量化与结构只是有量法、强度更高；
//          只有 9/9 全被覆盖（不论强度）才算「这一页被验过」
const fs = require('fs');
const path = require('path');
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate-all.json'), 'utf8'));

let failPages = 0, failItems = 0, cPass = 0, cNa = 0;
const waterFull = [], waterGap = [];
const weak = [];
for (const r of rows) {
  const m = /契约 (\d+)\/(\d+)/.exec(r.sum || '');
  if (m) { cPass += +m[1]; cNa += (r.na || 0); }
  if ((r.fails || []).length) { failPages++; failItems += r.fails.length; }
  const w = /水位 已证 (\d+)\/9(?:（其中 (\d+) 项体裁不适）)?(?: \+ 量化在 (\d+))?(?: \+ 结构在 (\d+))?/.exec(r.sum || '');
  // 九项都要有交代：已证 / 量化 / 结构 / 体裁不适（这一项名字承诺的事里本来就没有这一态）。
  // 「不适」也算交代过，但它在表上永远是「不适」，不会被当成「已证」
  const cov = w ? (+w[1] + (+w[2] || 0) + (+w[3] || 0) + (+w[4] || 0)) : 0;
  const hard = w ? +w[1] : 0;
  const naT = w ? (+w[2] || 0) : 0;
  // 实验台页多了一项 lab（十项）：九项是被验过，第十项是「这一屏能被亲手改」。
  // 只认 cov===9 会把 29 个实验台页全记成「溢出」，所以要放宽到 9 或 10。
  if (cov === 9 || cov === 10) { waterFull.push(r.page); weak.push({ page: r.page, hard: hard, na: naT }); }
  else waterGap.push({ page: r.page, cov: cov, sum: r.sum });
}

console.log('页数 ' + rows.length);
console.log('契约层：PASS ' + cPass + ' · FAIL 页 ' + failPages + '（' + failItems + ' 条） · 记 N/A ' + cNa);
console.log('水位层：九项全覆盖 ' + waterFull.length + ' · 有缺口 ' + waterGap.length);
if (failPages) {
  console.log('\n契约 FAIL：');
  for (const r of rows) if ((r.fails || []).length) console.log('  ' + r.page + ' — ' + r.fails.join(' / '));
}
if (waterGap.length) {
  console.log('\n水位有缺口：');
  for (const g of waterGap) console.log('  ' + g.page + ' [' + g.cov + '/9] ' + g.sum);
}
// 强度分布：硬证据少的页要单独看，不能拿「结构」冒充「已验」
weak.sort((a, b) => a.hard - b.hard);
const dist = {};
for (const w of weak) dist[w.hard] = (dist[w.hard] || 0) + 1;
console.log('\n硬证据条数分布（已证 N 中的 N → 页数）：' + JSON.stringify(dist));
const lowHard = weak.filter((w) => w.hard <= 1);
console.log('硬证据 ≤1 条的页 ' + lowHard.length + '：' + lowHard.map((w) => w.page + '(' + w.hard + ')').join(' '));
