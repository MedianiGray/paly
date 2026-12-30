// 先开局再拍：__jump(1) → __draw()，看这一屏是不是真的有一整个世界
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const targets = process.argv.slice(2);
for (const t of targets) {
  const name = t.replace(/\.html$/, '');
  const drive = '(function(){var o={};function g(k,f){try{o[k]=f()}catch(e){o[k]="ERR:"+e.message.slice(0,60)}}'
    + 'g("jump",function(){return __jump(1)});'
    + 'g("draw",function(){return __draw(1.0)});'
    + 'g("draw2",function(){return __draw(2.0)});'
    + 'return o;})()';
  let out;
  try {
    const s = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: drive })
    });
    out = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch (e) { console.log(name.padEnd(12) + '崩 ' + e.message.split('\n')[0].slice(0, 60)); continue; }
  const fr = out.frame || {}, dr = out.driveResult || {};
  console.log(name.padEnd(12) + ('src=' + out.frameSource).padEnd(20) +
    ('calls=' + fr.calls).padEnd(12) + ('colors=' + fr.colors).padEnd(13) +
    ('cover=' + fr.viewCover).padEnd(14) + ('out=' + fr.outsideRatio).padEnd(12) +
    ('grad=' + fr.gradients).padEnd(9) + JSON.stringify(dr));
}
