// 把 ascent.html 的外链 kernel 换成就地内联，让页面自足（不依赖任何外部请求）。
const fs = require('fs');
const p = 'games/ascent.html';
let s = fs.readFileSync(p, 'utf8');

const TAG = '<script src="../assets/kernel.js"></script>';
if (s.indexOf(TAG) < 0) { console.log('no external kernel tag (already inlined?)'); process.exit(0); }

const k = fs.readFileSync('assets/kernel.js', 'utf8');
if (k.indexOf('</script') >= 0) throw new Error('kernel 里出现了 </script');

s = s.replace(TAG, '<script>\n' + k + '\n</script>');
fs.writeFileSync(p, s, 'utf8');
console.log('inlined, new length=' + s.length + ' bytes=' + Buffer.byteLength(s, 'utf8'));
