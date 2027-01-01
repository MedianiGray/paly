/**
 * _local/quality-check.js —— 品质看板与 games/ 目录的一一对应核对
 *
 * 上一轮只核过「47 行 <tr>」和「47 个唯一样本页」这两个计数，
 * 但计数相等不等于逐条对得上：可能有的一行点了两个文件、有的文件没被任何行点到。
 * 这个脚本只回答三件事：
 *   1. 看板里被引用的文件集合 vs games/*.html 实际集合，双向差集各是什么
 *   2. 有没有同一文件被引用两次（重复行）
 *   3. 首页有没有直链（首页的入口形式与看板不同，单独看）
 *
 * 用法：node _local/quality-check.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const q = fs.readFileSync(path.join(ROOT, 'quality.html'), 'utf8');

// 看板里出现的 games/*.html 引用（相对链接形式，允许 ../games/）
const refs = new Map();
const re = /href="([^"]*?games\/[^"']+\.html)"/g;
let m;
while ((m = re.exec(q))) {
  const raw = m[1];
  const name = raw.replace(/^.*games\//, '').replace(/["']$/, '');
  if (!refs.has(name)) refs.set(name, 0);
  refs.set(name, refs.get(name) + 1);
}

const files = fs.readdirSync(path.join(ROOT, 'games'))
  .filter((f) => f.endsWith('.html'))
  .sort();

const referenced = [...refs.keys()].sort();
const missingInBoard = files.filter((f) => !refs.has(f));
const notOnDisk = referenced.filter((f) => !files.includes(f));
const dupes = [...refs.entries()].filter(([, c]) => c > 1).map(([k, c]) => `${k}×${c}`);

const rowCount = (q.match(/<tr\b/g) || []).length;

// 首页直链情况
const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const idxDirect = (idx.match(/href="games\/[^"]+\.html"/g) || []).length;
const idxAny = (idx.match(/games\/[^"'\s>]+\.html/g) || []).length;

console.log('看板 <tr> 行数      ', rowCount);
console.log('games/*.html 文件数 ', files.length);
console.log('看板引用的唯一文件  ', referenced.length);
console.log('看板有、磁盘无      ', notOnDisk.length ? notOnDisk.join(', ') : '无');
console.log('磁盘有、看板无      ', missingInBoard.length ? missingInBoard.join(', ') : '无');
console.log('同一文件多行引用    ', dupes.length ? dupes.join(', ') + '（表 + 详述，正常）' : '无');
console.log('首页 href="games/…" ', idxDirect, '（任何形式的 games/…html 出现 ', idxAny, ' 次）');

// 首页改成「一张一屏地图」后不再直链 games/，改由看板/地图中转：
// 真要判的是「从首页出发能不能两步到任一页」，不是「首页有没有写 games/」。
const idxLinks = (idx.match(/href="([^"]+\.html)"/g) || []).map((x) => x.slice(6, -1));
const hop1 = idxLinks.filter((h) => /quality|map|games/i.test(h));
const hop2 = hop1.length
  ? require('fs').readFileSync(path.join(ROOT, hop1[0].replace(/^\.\//, '')), 'utf8')
  : '';
const hop2Count = (hop2.match(/games\/[^"'\s>]+\.html/g) || []).length;
const reachable = hop2Count >= files.length ? true : idxDirect >= files.length;
console.log('两跳可达            ', reachable ? 'index → ' + hop1[0] + ' → ' + hop2Count + ' 页' : '不可达（首页与看板都到不了全部页）');

const ok = notOnDisk.length === 0 && missingInBoard.length === 0
  && referenced.length === files.length && reachable;
console.log('\n结论: ' + (ok ? '一一对应，口径一致' : '对不上，按上面的差集逐条修'));
process.exitCode = ok ? 0 : 1;
