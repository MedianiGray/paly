// 给各页补统一的时间推进入口 window.__tick(dt, n)
// 理由：这些页只放出「动作」钩子（__launch/__tap/__type），没有推进时间的手段。
// 按键之后变化要几个逻辑步——手感的唯一度量——因此永远测不出来。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

// 每页的时间推进函数（各页名字不统一，页级在这里声明一次）
const STEP = {
  breakout: 'update(d);', dodge: 'update(d);', g2048: 'update(d);', memory: 'update(d);',
  minesweeper: 'update(d);', reaction: 'update(d);', snake: 'update(d);', typing: 'update(d);',
  sweep: 'update(d);', tictactoe: 'update(d);', drift: 'step(d);',
  voice: 'stepPhysics(d); stepParts(d);'
};

const BLOCK = (body) =>
  '// 统一的时间推进：一次调用推进 c 个逻辑步。没有这个入口，\n' +
  '// 「按下动作到可见变化用了几个逻辑步」就永远无法测，手感只能靠嘴说\n' +
  'window.__tick = function (dt, n) { var d = (typeof dt === "number" && dt > 0) ? dt : 1 / 60;\n' +
  '  var c = (n | 0) > 0 ? (n | 0) : 1; for (var i = 0; i < c; i++) { ' + body + ' } return c; };\n';

let done = 0;
for (const name of Object.keys(STEP)) {
  const p = path.join(ROOT, 'games', name + '.html');
  let s = fs.readFileSync(p, 'utf8');
  if (/window\.__tick\s*=/.test(s)) { console.log('  跳过 ' + name); continue; }
  const at = s.indexOf('// 探针/截图的唯一入口');
  if (at < 0) { console.log('  [WARN] ' + name + ' 找不到 __draw 锚点'); continue; }
  s = s.slice(0, at) + BLOCK(STEP[name]) + s.slice(at);
  fs.writeFileSync(p, s);
  console.log('  写入 ' + name + ' → ' + STEP[name].replace('d);', '').trim());
  done++;
}
console.log('\n补 ' + done + ' 页');
