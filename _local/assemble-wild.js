// 组装 games/wild.html：kernel.js 内联 + 8 个分片按占位符填入。
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PARTS = path.join(ROOT, 'games', '_parts');
const OUT = path.join(ROOT, 'games', 'wild.html');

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

fs.writeFileSync(OUT, shell, 'utf8');
const st = fs.statSync(OUT);
console.log(`OUT ${OUT}  ${st.size} B  ${shell.split('\n').length} lines`);
