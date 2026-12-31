// 读 gate-all.json，统计每页水位：已证/量化/结构/不适/不足
const fs = require('fs');
const path = require('path');
const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate-all.json'), 'utf8'));
const rows = j.pages || j;
let bad = [], n9 = 0;
for (const r of rows) {
  const w = r.water || r.watermarks || [];
  const miss = w.filter((x) => x.ok === false || x.status === 'unproved' || x.tag === '不足');
  if (miss.length) bad.push((r.page || r.name) + ' -> ' + miss.map((x) => x.name || x.key).join(','));
  else n9++;
}
console.log('pages ' + rows.length + ' · 全覆盖 ' + n9 + ' · 有缺口 ' + bad.length);
console.log(bad.join('\n'));
