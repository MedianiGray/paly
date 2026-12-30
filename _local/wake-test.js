// 驱动能不能把画布叫醒：调一次页面自己的接口后，这一帧还空不空
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const CALLS = {
  minesweeper: '__jump(1)',
  reaction: '__jump(1)',
  sweep: '__jump(1)',
  tictactoe: '__jump(1)',
  tower: '__sim(4)',
  breakout: '__jump(1)',
  drift: '__jump(1)'
};

for (const name of Object.keys(CALLS)) {
  const drive = '(function(){var o={};function t(k,f){try{o[k]=f()}catch(e){o[k]="ERR:"+e.message}}'
    + 't("wake",function(){' + CALLS[name] + ';return 1});'
    + 't("st",function(){return (typeof __state==="function")?__state():null});'
    + 'return {wake:o.wake,st:o.st};})()';
  let out;
  try {
    const s = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: drive })
    });
    out = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch (e) { console.log(name.padEnd(12) + ' 崩 ' + e.message.split('\n')[0].slice(0, 60)); continue; }
  const fr = out.frame || {};
  const dr = out.driveResult || {};
  console.log(name.padEnd(12) + ('calls ' + fr.calls).padEnd(12) + ('colors ' + fr.colors).padEnd(12) +
    ('cover ' + fr.viewCover).padEnd(13) + ('out ' + fr.outsideRatio).padEnd(11) +
    ('grad ' + fr.gradients).padEnd(8) +
    ('wake=' + JSON.stringify(dr.wake)).padEnd(14) +
    ('st=' + JSON.stringify(dr.st).slice(0, 60)));
}
