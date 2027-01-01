// 单页分段语法检查：按 <script> 分段，跳过带 src 的段，逐段 new Function。
// 放仓库里而不是 /tmp——/tmp 会被清，脚本一丢每轮都要重建。
const fs = require('fs');
const f = process.argv[2];
if (!f) { console.log('用法: node _local/chk.js <page.html>'); process.exit(1); }
const html = fs.readFileSync(f, 'utf8');
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
let m, i = 0, bad = 0;
while ((m = re.exec(html))) {
  const attrs = m[1] || '', body = m[2] || '';
  if (/\bsrc\s*=/.test(attrs) || !body.trim()) continue;
  i++;
  try { new Function(body); } catch (e) { bad++; console.log('段 ' + i + ' 语法错误: ' + e.message); }
}
console.log(bad === 0 ? '语法 OK，段数 ' + i : '有 ' + bad + ' 段错');
