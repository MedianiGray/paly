// 原野页验收：一条命令给 PASS/FAIL，全部判据来自实际运行，不看文本。
// 用法: node _local/verify-wild.js
const { execFileSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');
const GAME = path.join(ROOT, 'games', 'wild.html');
const QS = '?selftest=1&bot=20';

function run(extra) {
  const args = [H, GAME, QS].concat(extra || []);
  const out = execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(out);
}

const rows = [];
function check(name, ok, detail) { rows.push({ name, ok: !!ok, detail: String(detail) }); }

let a, b;
try {
  a = run([]);
  b = run(['--strip-transform']);
} catch (e) {
  console.log('[FATAL] harness 跑不起来: ' + e.message);
  process.exit(1);
}

check('构建标记与产物一致', a.buildMatch, a.build);
check('运行无异常', !a.runError, a.runError ? a.runError.msg : 'ok');
check('结构自检全过', a.audit && a.audit.pass === a.audit.total && a.audit.total > 0,
  (a.audit ? a.audit.pass + '/' + a.audit.total : 'null') + (a.audit && a.audit.fails && a.audit.fails.length ? ' fails=' + a.audit.fails.join(',') : ''));
check('托管在推进', a.state && a.state.time >= 19, 't=' + (a.state && a.state.time));
check('怪物没有爆量', a.state && a.state.foes < 200, 'foes=' + (a.state && a.state.foes));
check('最后一帧覆盖视口', a.frame && a.frame.viewCover >= 0.9, 'viewCover=' + (a.frame && a.frame.viewCover));
check('视口外绘制占比够低', a.frame && a.frame.outsideRatio <= 0.02, 'outsideRatio=' + (a.frame && a.frame.outsideRatio));
check('画面有颜色层次', a.frame && a.frame.colors >= 8, 'colors=' + (a.frame && a.frame.colors));
check('反证：去掉世界→屏幕变换就会出界', b.frame && b.frame.outsideRatio > 0.1,
  'strip outsideRatio=' + (b.frame && b.frame.outsideRatio));

const bad = rows.filter((r) => !r.ok);
for (const r of rows) console.log((r.ok ? '[PASS] ' : '[FAIL] ') + r.name + '  ' + r.detail);
console.log(bad.length ? '\nRESULT FAIL ' + bad.length + '/' + rows.length : '\nRESULT PASS ' + rows.length + '/' + rows.length);
process.exit(bad.length ? 1 : 0);
