// 原野页验收：一条命令给 PASS/FAIL，判据全部来自实跑，不看文本。
// 用法: node _local/verify-wild.js [--accept]
//   --accept 把当前脚本哈希登记为新基线（脚本被改松时必须显式确认）
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const SELF = __filename;
const SELF_HASH = crypto.createHash('sha256').update(fs.readFileSync(SELF)).digest('hex').slice(0, 16);
const BASE_FILE = path.join(__dirname, 'verify-wild.sha');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');
const GAME = path.join(ROOT, 'games', 'wild.html');
const QS = '?selftest=1&bot=20';

console.log('验收脚本自身 sha256:' + SELF_HASH + '  (' + path.basename(SELF) + ', ' + fs.statSync(SELF).size + ' B)');
if (process.argv.includes('--accept')) {
  fs.writeFileSync(BASE_FILE, SELF_HASH + '\n');
  console.log('已登记为基线 ' + BASE_FILE + '\n');
} else if (fs.existsSync(BASE_FILE)) {
  const known = fs.readFileSync(BASE_FILE, 'utf8').trim();
  if (known !== SELF_HASH) {
    console.log('[WARN] 验收脚本已变更 ' + known + ' -> ' + SELF_HASH);
    console.log('       本次结果不可与历史结论直接比较；确认是有意收紧后运行 --accept 登记。\n');
  } else {
    console.log('与基线一致\n');
  }
} else {
  console.log('[WARN] 无基线记录，首次运行；确认脚本无误后运行 --accept 登记。\n');
}

function run(extra) {
  const args = [H, GAME, QS].concat(extra || []);
  const out = execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(out);
}

const rows = [];
function check(name, ok, detail) { rows.push({ name, ok: !!ok, detail: String(detail) }); }

let a, strip, camp, vig;
try {
  a = run([]);
  strip = run(['--strip-transform']);
  camp = run(['--no-camp-mask']);
  vig = run(['--flat-vignette']);
} catch (e) {
  console.log('[FATAL] harness 跑不起来: ' + e.message);
  process.exit(1);
}

// ---- 基本事实 ----
check('构建标记与产物一致', a.buildMatch, a.build);
check('运行无异常', !a.runError, a.runError ? a.runError.msg : 'ok');
check('结构自检全过', a.audit && a.audit.pass === a.audit.total && a.audit.total > 0,
  (a.audit ? a.audit.pass + '/' + a.audit.total : 'null') + (a.audit && a.audit.fails && a.audit.fails.length ? ' fails=' + a.audit.fails.join(',') : ''));
check('托管在推进', a.state && a.state.time >= 19, 't=' + (a.state && a.state.time));
check('怪物没有爆量', a.state && a.state.foes < 200, 'foes=' + (a.state && a.state.foes));

// ---- 画面落点 ----
check('最后一帧覆盖视口', a.frame && a.frame.viewCover >= 0.9, 'viewCover=' + (a.frame && a.frame.viewCover));
check('视口外绘制占比够低', a.frame && a.frame.outsideRatio <= 0.02, 'outsideRatio=' + (a.frame && a.frame.outsideRatio));
check('画面有颜色层次', a.frame && a.frame.colors >= 8, 'colors=' + (a.frame && a.frame.colors));

// ---- 反证一：世界→屏幕变换是必需项 ----
check('反证｜去掉坐标变换即大面积出界', strip.frame && strip.frame.outsideRatio > 0.1,
  '出界占比 ' + (strip.frame && strip.frame.outsideRatio) + '（带变换时 ' + (a.frame && a.frame.outsideRatio) + '）');

// ---- 反证二：营地不长东西不是死代码，它真在改画面 ----
check('营地内当前无物件', a.camp && a.camp.inside === 0, 'inside=' + (a.camp && a.camp.inside) + ' around=' + (a.camp && a.camp.around));
check('反证｜拆掉营地屏蔽后营地内长出物件', camp.camp && camp.camp.inside > 50,
  'inside=' + (camp.camp && camp.camp.inside) + ' around=' + (camp.camp && camp.camp.around));
check('反证｜营地屏蔽确实改变绘制量', camp.frame && a.frame && camp.frame.calls > a.frame.calls * 1.5,
  '绘制调用 ' + (a.frame && a.frame.calls) + ' -> ' + (camp.frame && camp.frame.calls));

// ---- 反证三：暗角跟随视野 ----
check('暗角中心与视口中心重合', a.frame && a.frame.vgDist !== null && a.frame.vgDist <= 2,
  'vgDist=' + (a.frame && a.frame.vgDist) + ' 中心 ' + JSON.stringify(a.frame && a.frame.vignette));
check('反证｜暗角不跟随视野就会跑偏', vig.frame && vig.frame.vgDist > 100,
  'vgDist=' + (vig.frame && vig.frame.vgDist) + ' 中心 ' + JSON.stringify(vig.frame && vig.frame.vignette));

const bad = rows.filter((r) => !r.ok);
for (const r of rows) console.log((r.ok ? '[PASS] ' : '[FAIL] ') + r.name + '  ' + r.detail);
console.log(bad.length ? '\nRESULT FAIL ' + bad.length + '/' + rows.length : '\nRESULT PASS ' + rows.length + '/' + rows.length);
process.exit(bad.length ? 1 : 0);
