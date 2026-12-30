// 钩子矩阵：外壳/自报/状态 三组关键钩子逐页在位情况
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const WANT = ['__audit', '__bot', '__jump', '__levels', '__geo', '__rite', '__state', '__report', '__json',
  '__md', '__export', '__replay', '__ov', '__close', '__forceEnd', '__shell', '__attr', '__deep',
  '__level', '__sim', '__solve', '__track', '__world', '__pause', '__freeze', '__err', '__probe'];
const targets = process.argv.slice(2);
const head = 'page'.padEnd(12) + WANT.map(w => w.replace('__', '').padEnd(6)).join('');
console.log(head);
for (const t of targets) {
  const name = t.replace(/\.html$/, '');
  let o;
  try {
    const out = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6
    });
    o = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch (e) { console.log(name.padEnd(12) + '崩'); continue; }
  const h = o.hooks || [];
  console.log(name.padEnd(12) + WANT.map(w => (h.includes(w) ? '  ●   ' : '  ·   ')).join(''));
}
console.log('\n● = 有  · = 无');
