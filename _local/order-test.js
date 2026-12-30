// 拍摄顺序实验：先通关再拍 vs 先拍再通关，哪一种才拍到关卡画面
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const ORDER = {
  'force→jump→draw': '__forceEnd();__jump(1);__draw(1);__draw(2)',
  'jump→draw→force': '__jump(1);__draw(1);__draw(2);__forceEnd()',
  'jump→draw→force→close': '__jump(1);__draw(1);__draw(2);__forceEnd();__close()',
  'jump→tick→draw': '__jump(1);__tick(1/60,3);__draw(1)',
  'jump→draw2': '__jump(1);__draw(1);__draw(2)'
};

for (const name of process.argv.slice(2)) {
  console.log('### ' + name);
  for (const k of Object.keys(ORDER)) {
    const drive = '(function(){try{' + ORDER[k] + ';return 1}catch(e){return "ERR:"+e.message}})()';
    let o;
    try {
      const s = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
        cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
        env: Object.assign({}, process.env, { HARNESS_DRIVE: drive })
      });
      o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
    } catch (e) { console.log('   ' + k.padEnd(24) + '崩'); continue; }
    const fr = o.frame || {};
    console.log('   ' + k.padEnd(24) + ('calls=' + fr.calls).padEnd(11) + ('colors=' + fr.colors).padEnd(12) +
      ('cover=' + fr.viewCover).padEnd(13) + ('out=' + fr.outsideRatio).padEnd(11) + 'src=' + o.frameSource + ' ' + JSON.stringify(o.driveResult).slice(0, 40));
  }
}
