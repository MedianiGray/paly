// 直接看某一页 __audit() 的完整返回（含 bad 明细）
// 用法: node _local/audit-show.js <page...>
const { execFileSync } = require('child_process');
const path = require('path');
const H = path.join(__dirname, 'harness.js');
const list = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const drive = '(function(){try{return JSON.stringify(window.__audit())}catch(e){return "ERR "+((e&&e.message)||e)}})()';
for (const p of list) {
  const env = Object.assign({}, process.env);
  env.HARNESS_DRIVE = drive;
  let out;
  try {
    out = execFileSync(process.execPath, [H, path.join(__dirname, '..', 'games', p + '.html'), ''], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env
    });
  } catch (e) { console.log(p + ' 探针失败 ' + e.message); continue; }
  const r = JSON.parse(out);
  console.log('== ' + p);
  console.log('   ' + r.driveResult);
}
