const fs = require('fs');
const html = fs.readFileSync('games/ascent.html', 'utf8');

// 取出所有 <script> 块
const blocks = [];
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m;
while ((m = re.exec(html))) {
  blocks.push({ attrs: m[1].trim(), len: m[2].length, body: m[2] });
}
console.log('script blocks = ' + blocks.length);
blocks.forEach((b, i) => {
  console.log('#' + i + ' attrs=[' + b.attrs + '] len=' + b.len);
  if (!b.attrs) {
    try { new Function(b.body); console.log('   syntax OK'); }
    catch (e) { console.log('   SYNTAX ERROR: ' + e.message); }
  }
});

// 检查有没有未闭合的 script 或异常字符
const head = html.slice(0, 200);
console.log('starts with BOM=' + (html.charCodeAt(0) === 0xFEFF) + ' firstChar=' + JSON.stringify(head.slice(0, 12)));
