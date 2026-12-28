// 把页面里内联的 kernel 段同步为 assets/kernel.js 的最新内容。
// 用法：node _local/sync-kernel.js games/ascent.html
const fs = require('fs');
const file = process.argv[2];
if (!file) { console.log('usage: node _local/sync-kernel.js <page.html>'); process.exit(1); }

let s = fs.readFileSync(file, 'utf8');
const k = fs.readFileSync('assets/kernel.js', 'utf8');
if (k.indexOf('</script') >= 0) throw new Error('kernel 里有 </script');

const open = s.indexOf('<script>');
if (open < 0) throw new Error('没有找到 <script>');
const close = s.indexOf('</script>', open);
if (close < 0) throw new Error('没有找到对应 </script>');
const body = s.slice(open + 8, close);
if (body.indexOf('paly kernel · 内核总线') < 0) {
  throw new Error('第一个 script 不是 kernel 段，先确认位置：' + body.slice(0, 60).replace(/\s+/g, ' '));
}
s = s.slice(0, open) + '<script>\n' + k + '\n' + s.slice(close);
fs.writeFileSync(file, s, 'utf8');
console.log('synced ' + file + ' bytes=' + Buffer.byteLength(s, 'utf8') + ' kernelLines=' + k.split('\n').length);
