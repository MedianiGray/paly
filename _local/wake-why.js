// 为什么 wake 叫不醒：把 draw/render 的异常原样打出来
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const DRIVE = '(function(){var o={};function t(k,f){try{o[k]=f()}catch(e){o[k]=String(e&&e.message||e).slice(0,120)}}'
  + 't("hasDraw",function(){return ["draw","render","paint","redraw","compose","frame","loop"].filter(function(n){return typeof eval(n)==="function"})});'
  + 't("draw0",function(){return draw()});'
  + 't("draw1",function(){return draw(1.0)});'
  + 't("render1",function(){return (typeof render==="function")?render(1.0):"none"});'
  + 'return o;})()';

for (const name of process.argv.slice(2)) {
  let out;
  try {
    const s = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE })
    });
    out = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch (e) { console.log(name + ' 崩 ' + e.message.split('\n')[0].slice(0, 70)); continue; }
  console.log('### ' + name + '  src=' + out.frameSource + ' calls=' + out.frame.calls);
  console.log('   ' + JSON.stringify(out.driveResult));
}
