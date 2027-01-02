// 实验台探路：把 LAB_DRIVE 在真 harness 里跑一遍，把每个 key 的原样打出来。
// 判据要按实测能力定——「A/B 差 0 项」到底是页面没跑，还是参数没接上，得看见。
// 用法: node _local/lab-probe.js gc
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const pages = process.argv.slice(2);
const DRIVE = require('./pages.js').__labDrive();

for (const p of pages) {
  let r;
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, 'harness.js'), path.join(ROOT, 'games', p + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, timeout: 90000,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE }),
    });
    r = JSON.parse(out);
  } catch (e) { console.log(p + ' 失败 ' + String(e.message).split('\n')[0].slice(0, 120)); continue; }
  const d = r.driveResult || {};
  const j = (x) => { try { return JSON.stringify(x); } catch (e) { return 'circ'; } };
  console.log('== ' + p);
  ['lab0','labPanel','presets','runA','runB','cmp','flat','runFlat','load','slots'].forEach((k) => {
    console.log('  ' + k.padEnd(9) + ' ' + String(j(d[k])).slice(0, 320));
  });
  console.log('  errs ' + j(d.errs));
}
