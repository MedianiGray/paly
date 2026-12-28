// 全站底子扫描：47 页逐页探测钩子/内核/外链/rAF，输出机器可读 JSON 与人读表
// 用途：闸门从 2 页推到全站之前，先知道每一页到底有什么、缺什么
const fs = require('fs');
const path = require('path');

const GAMES = path.join(__dirname, '..', 'games');
const files = fs.readdirSync(GAMES).filter(f => f.endsWith('.html')).sort();

// 页型判定：靠内容特征，不靠文件名猜
const EXPLAIN_KEYS = [
  'ownership', 'hooks', 'sched', 'vim', 'ssl', 'bytecode', 'redis', 'merge',
  'pg', 'btree', 'jupyter', 'frames', 'incparse', 'lru', 'layout', 'raster',
  'dsh', 'invert', 'git', 'gc', 'eventloop', 'react', 'cli', 'nginx', 'delay',
  'scrcpy', 'waste', 'find'
];

const rows = [];
for (const f of files) {
  const name = f.replace(/\.html$/, '');
  const src = fs.readFileSync(path.join(GAMES, f), 'utf8');
  const bytes = Buffer.byteLength(src, 'utf8');

  const ext = (src.match(/<script[^>]+src=["']([^"']+)["']/g) || [])
    .map(s => s.replace(/.*src=["']/, '').replace(/["']$/, ''));

  const has = re => re.test(src);

  rows.push({
    name,
    bytes,
    kind: EXPLAIN_KEYS.includes(name) ? 'explain' : 'game',
    audit: has(/__audit/),
    bot: has(/__bot/),
    pix: has(/__pix/),
    kernel: has(/paly kernel|K\.Clock/),
    rAF: has(/requestAnimationFrame/),
    keydown: has(/keydown/i),
    chapters: has(/chapter|章|level|关/),
    save: (src.match(/paly\.[a-z0-9]+\.v\d+/gi) || []).slice(0, 3),
    ext: ext.length,
    extList: ext.slice(0, 3),
    build: (src.match(/[0-9a-f]{7}@\d{8}-\d{4}/) || [])[0] || null,
  });
}

// ---- 汇总 ----
const N = rows.length;
const cnt = k => rows.filter(r => r[k]).length;

console.log('==== 全站底子扫描 ====\n');
console.log('页数 ' + N + '  |  游戏 ' + rows.filter(r => r.kind === 'game').length +
            '  |  图解 ' + rows.filter(r => r.kind === 'explain').length);
console.log('');
console.log('钩子覆盖：');
console.log('  __audit  ' + cnt('audit') + '/' + N);
console.log('  __bot    ' + cnt('bot') + '/' + N);
console.log('  __pix    ' + cnt('pix') + '/' + N);
console.log('  内核     ' + cnt('kernel') + '/' + N);
console.log('  外链脚本 ' + rows.filter(r => r.ext > 0).length + ' 页（应全部为 0）');
console.log('  build 徽标 ' + rows.filter(r => r.build).length + '/' + N);
console.log('');

const pad = (s, n) => String(s).padEnd(n);
console.log(pad('页', 14) + pad('型', 9) + pad('KB', 6) +
            pad('audit', 7) + pad('bot', 5) + pad('pix', 5) + pad('kernel', 8) +
            pad('ext', 5) + 'build');
console.log('-'.repeat(78));
for (const r of rows) {
  console.log(
    pad(r.name, 14) + pad(r.kind, 9) + pad((r.bytes / 1024).toFixed(0), 6) +
    pad(r.audit ? 'Y' : '-', 7) + pad(r.bot ? 'Y' : '-', 5) +
    pad(r.pix ? 'Y' : '-', 5) + pad(r.kernel ? 'Y' : '-', 8) +
    pad(r.ext || '-', 5) + (r.build || '-')
  );
}

const out = path.join(__dirname, 'survey-all.json');
fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), rows }, null, 2), 'utf8');
console.log('\n已写 ' + out);
