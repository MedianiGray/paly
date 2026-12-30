// 找出是哪一步把最后这一帧拍坏的
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const SHOOT = '__jump(1);if(typeof __close==="function")__close();if(typeof __tick==="function")__tick(1/60,3);__draw(1)';
const PRE = {
  '无前缀': '',
  'ov(end)': '__ov("end");',
  'forceEnd': '__forceEnd();',
  'forceEnd+ov': '__forceEnd();__ov("end");',
  'forceEnd+ov+close': '__forceEnd();__ov("end");__close();',
  'replay': '__replay(1);',
  'md+json+exp': '__md();__json();__export();',
  'full前序': '__jump(1);__tick(1/60,6);__launch();__draw(1);__forceEnd();__report();__ov("end");document.getElementById("ovEnd");__close();__md();__json();__export();__replay(1);'
};

for (const name of process.argv.slice(2)) {
  console.log('### ' + name);
  for (const k of Object.keys(PRE)) {
    const drive = '(function(){try{' + PRE[k] + SHOOT + ';return 1}catch(e){return "ERR:"+e.message}})()';
    let o;
    try {
      const s = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
        cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
        env: Object.assign({}, process.env, { HARNESS_DRIVE: drive })
      });
      o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
    } catch (e) { console.log('   ' + k.padEnd(20) + '崩'); continue; }
    const fr = o.frame || {};
    console.log('   ' + k.padEnd(20) + ('calls=' + fr.calls).padEnd(11) + ('colors=' + fr.colors).padEnd(11) +
      ('cover=' + fr.viewCover).padEnd(12) + JSON.stringify(o.driveResult).slice(0, 50));
  }
}
