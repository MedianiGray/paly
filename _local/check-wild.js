// 把 wild.html 里的每段 <script> 抽出来做语法检查，并统计规模。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = path.resolve(__dirname, '..', 'games', 'wild.html');
const html = fs.readFileSync(file, 'utf8');
const re = /<script>([\s\S]*?)<\/script>/g;
let m, i = 0, ok = 0, bad = 0;
while ((m = re.exec(html))) {
  i++;
  const code = m[1];
  try {
    new vm.Script(code, { filename: `wild-part${i}.js` });
    ok++;
    console.log(`part${i}: OK  ${code.length} chars`);
  } catch (e) {
    bad++;
    console.log(`part${i}: SYNTAX ERROR  ${e.message}`);
  }
}
console.log(`\nscripts=${i} ok=${ok} bad=${bad}`);
console.log(`size=${fs.statSync(file).size} B  lines=${html.split('\n').length}`);
process.exit(bad ? 1 : 0);
