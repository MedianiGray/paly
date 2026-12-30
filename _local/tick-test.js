// 时间真的能推动吗：__tick 之后 __probe() 的时间/进度字段应该变
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const DRIVE = '(function(){var o={};function t(k,f){try{o[k]=f()}catch(e){o[k]="ERR:"+e.message.slice(0,80)}}'
  + 't("tick",function(){return __tick?__tick(1/60,30):null});'
  + 't("a",function(){return JSON.stringify(__probe?__probe():(__state?__state():null)).length});'
  + 't("tick2",function(){return __tick?__tick(1/60,60):null});'
  + 't("b",function(){return JSON.stringify(__probe?__probe():(__state?__state():null)).length});'
  + 't("pa",function(){var p=__probe?__probe():null;return p?JSON.stringify(p).slice(0,160):null});'
  + 'return o;})()';

for (const name of process.argv.slice(2)) {
  let o;
  try {
    const s = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE })
    });
    o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch (e) { console.log(name.padEnd(12) + '崩 ' + e.message.split('\n')[0].slice(0, 60)); continue; }
  const d = o.driveResult || {};
  console.log(name.padEnd(12) + ('tick=' + d.tick).padEnd(12) + ('tick2=' + d.tick2).padEnd(14) +
    ('pa=' + String(d.pa).slice(0, 110)));
}
