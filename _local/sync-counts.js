// 口径统一：从 assets/works.js 算出真实条数，再把白名单页面里的中文计数替换成同一组数。
// 用法: node _local/sync-counts.js [--write]
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/works.js'), 'utf8'), sandbox);

const WORKS = sandbox.window.WORKS || [];
const total = WORKS.filter((w) => w.kind !== 'hub').length;   // 页面数按「可玩项」算，入口账不算一页
const hub = WORKS.filter((w) => w.kind === 'hub').length;
const playable = WORKS.filter((w) => w.kind !== 'hub').length;
const pending = WORKS.filter((w) => w.kind !== 'hub' && w.status === 'pending').length;

const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
function cn(n) {
  if (n < 10) return CN[n];
  if (n < 20) return '十' + (n % 10 ? CN[n % 10] : '');
  if (n < 100) return CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '');
  return String(n);
}

const T = cn(total), P = cn(playable), H = cn(pending);
const map = [
  ['四十七条在册、四十六条可玩', T + '条在册、' + P + '条可玩'],
  ['四十七条', T + '条'],
  ['四十六页逐格实测', P + '页逐格实测'],
  ['四十六页', P + '页'],
  ['四十六条', P + '条'],
  ['四十六舱', P + '舱'],
  ['四十七页', T + '页'],
  ['46 个可玩页', playable + ' 个可玩页'],
  ['47 个文件', total + ' 个文件']
];

const files = ['index.html', 'verify.html', '404.html', 'core.html', 'quality.html', 'README.md', 'PLAN.md'];
const write = process.argv.includes('--write');
const log = [];
for (const f of files) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  for (const [from, to] of map) {
    if (s.indexOf(from) < 0) continue;
    let n = 0;
    s = s.split(from).join(to);
    n = before.split(from).length - 1;
    log.push(f + ' :: ' + from + ' -> ' + to + ' x' + n);
  }
  if (write && s !== before) fs.writeFileSync(p, s, 'utf8');
}

console.log('WORKS total=' + total + ' playable=' + playable + ' hub=' + hub + ' pending=' + pending);
console.log('cn: total=' + T + ' playable=' + P + ' pending=' + H);
console.log(log.length ? log.join('\n') : '(no change)');
console.log(write ? 'WRITTEN' : 'DRY-RUN (add --write)');
