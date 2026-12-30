// 在有污染的前序之后，找出一个稳定的「重新开一局再拍」写法
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const PRE = '__jump(1);__tick(1/60,6);__launch();__draw(1);__forceEnd();__report();__ov("end");__close();__md();__json();__export();__replay(1);';
const VAR = {
  'jump1+draw': '__jump(1);__draw(1)',
  'jump12+1+draw': '__jump(12);__jump(1);__draw(1)',
  'jump1+draw+draw': '__jump(1);__draw(1);__draw(2)',
  'jump1+tick+draw': '__jump(1);__tick(1/60,6);__draw(1)',
  'close+jump1+draw': '__close();__jump(1);__draw(1)',
  'jump1+close+draw': '__jump(1);__close();__draw(1)',
  'seed+jump1+draw': '__seed(7);__jump(1);__draw(1)'
};

for (const name of process.argv.slice(2)) {
  console.log('### ' + name);
  for (const k of Object.keys(VAR)) {
    const drive = '(function(){try{' + PRE + VAR[k] + ';return 1}catch(e){return "ERR:"+e.message}})()';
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
      ('cover=' + fr.viewCover).padEnd(12) + ('out=' + fr.outsideRatio).padEnd(11) + JSON.stringify(o.driveResult).slice(0, 40));
  }
}
