// 组装 games/wild.html：kernel.js 内联 + 8 个分片按占位符填入。
// BUILD = 源码指纹@本次时间。源码指纹可复算（node _local\srcid.js），
// 不再用 git HEAD —— HEAD 在 assemble 之后才前进，徽标会永远落后一版。
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { srcId } = require('./srcid');

const ROOT = path.resolve(__dirname, '..');
const PARTS = path.join(ROOT, 'games', '_parts');
const OUT = path.join(ROOT, 'games', 'wild.html');

let head = 'nogit';
try { head = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { }
const d = new Date();
const pad = (n) => String(n).padStart(2, '0');
const BUILD = srcId('wild') + '@' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());

let shell = fs.readFileSync(path.join(PARTS, 'wild-1.html'), 'utf8');
const kernel = fs.readFileSync(path.join(ROOT, 'assets', 'kernel.js'), 'utf8');

if (kernel.includes('</script')) throw new Error('kernel 里出现了 </script');

shell = shell.replace('/*__KERNEL__*/', () => kernel);

for (let i = 2; i <= 8; i++) {
  const src = fs.readFileSync(path.join(PARTS, `wild-${i}.js`), 'utf8');
  if (src.includes('</script')) throw new Error(`wild-${i}.js 里出现了 </script`);
  const tag = `/*__PART${i}__*/`;
  if (!shell.includes(tag)) throw new Error(`缺少占位 ${tag}`);
  shell = shell.replace(tag, () => src);
}

if (!shell.includes('__BUILD__')) throw new Error('分片里没有 __BUILD__ 占位');
shell = shell.split('__BUILD__').join(BUILD);

fs.writeFileSync(OUT, shell, 'utf8');
const st = fs.statSync(OUT);
console.log(`OUT ${OUT}  ${st.size} B  ${shell.split('\n').length} lines  build=${BUILD}`);
fs.writeFileSync(path.join(__dirname, 'build.txt'), BUILD + ' ' + head, 'utf8');
