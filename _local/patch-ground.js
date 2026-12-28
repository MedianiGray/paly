const fs = require('fs');
let a = fs.readFileSync('games/_parts/wild-3.js', 'utf8');
a = a.replace('const GBW = 128, GBH = 72;', 'const GBW = 384, GBH = 216;');
a = a.replace(
  "const n = fbm(wx * 0.0075, wy * 0.0075, SEED + 91, 2) - 0.5;\n      const shade = 1 + n * 0.30;",
  "const n = fbm(wx * 0.0075, wy * 0.0075, SEED + 91, 2) - 0.5;\n      const n2 = (hash2(px, py, SEED + 7) - 0.5) * 0.13;\n      const shade = 1 + n * 0.30 + n2;"
);
fs.writeFileSync('games/_parts/wild-3.js', a);
console.log('gbw384=' + (a.indexOf('GBW = 384') >= 0) + ' grain=' + (a.indexOf('n2 = (hash2') >= 0));
