// 给每页补一个可拍摄的绘制入口 window.__draw(t)
// 理由：这些页把所有绘制函数包在闭包里，只放 __* 钩子出来；
// 探针抓不到任何一帧，「一屏一个完整的世界」这项水位就永远无法验。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const ENTRY = {
  breakout: 'draw', dodge: 'draw', g2048: 'draw', memory: 'draw', minesweeper: 'draw',
  reaction: 'draw', snake: 'draw', tower: 'draw', tictactoe: 'draw', drift: 'draw',
  voice: 'draw', sweep: 'render', typing: 'drawAll'
};

const BLOCK = (fn) =>
  '// 探针/截图的唯一入口：把当前这一屏真画一次。没这个钩子的页，阀门拍不到任何一帧\n' +
  'window.__draw = function (t) { try { ' + fn + '(typeof t === "number" ? t : 1.0); } catch (e) { return false; } return true; };\n';

let done = 0, skipped = 0;
for (const name of Object.keys(ENTRY)) {
  const p = path.join(ROOT, 'games', name + '.html');
  let s = fs.readFileSync(p, 'utf8');
  if (/window\.__draw\s*=/.test(s)) { console.log('  跳过 ' + name + '（已有 __draw）'); skipped++; continue; }
  const m = s.match(/^[ \t]*window\.__bot\s*=/m);
  if (!m) { console.log('  [WARN] ' + name + ' 找不到 __bot 锚点'); continue; }
  const at = s.indexOf(m[0]);
  s = s.slice(0, at) + BLOCK(ENTRY[name]) + s.slice(at);
  fs.writeFileSync(p, s);
  console.log('  写入 ' + name + ' → __draw → ' + ENTRY[name] + '()');
  done++;
}
console.log('\n补 ' + done + ' 页，跳过 ' + skipped + ' 页');
