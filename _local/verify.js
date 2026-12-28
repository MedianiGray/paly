// 唯一闸门：node _local/verify.js <page>
// 输出两层，分开判：
//   契约层 —— 这一页有没有画错、总线接得对不对（可复算、可回归）
//   水位层 —— 这一页单独拿出来，像不像一款大型游戏（九项，逐项给证据或标未证）
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const PAGES = require('./pages.js');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const name = process.argv[2];
const cfg = PAGES[name];
if (!cfg) {
  console.log('用法: node _local/verify.js <' + Object.keys(PAGES).join('|') + '>');
  process.exit(2);
}

// 闸门身份 = 判据代码 + 页级声明表。只哈希 verify.js 会留一个洞：
// 把 pages.js 的阈值改松，哈希不变、结论照样全绿
const SELF_HASH = crypto.createHash('sha256')
  .update(fs.readFileSync(__filename)).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'pages.js')))
  .digest('hex').slice(0, 16);
const BASE_FILE = path.join(__dirname, 'verify.sha');
console.log('闸门 ' + SELF_HASH + '  ·  ' + name + ' · ' + cfg.title);
if (process.argv.includes('--accept')) {
  fs.writeFileSync(BASE_FILE, SELF_HASH + '\n');
  console.log('已登记为基线\n');
} else if (fs.existsSync(BASE_FILE)) {
  const known = fs.readFileSync(BASE_FILE, 'utf8').trim();
  console.log(known === SELF_HASH ? '与基线一致\n' : '[WARN] 闸门脚本已变更 ' + known + ' -> ' + SELF_HASH + '，结果不可与历史结论直接比较；确认收紧后 --accept\n');
}

function run(flags, drive, qs) {
  const env = Object.assign({}, process.env);
  if (drive) env.HARNESS_DRIVE = drive; else delete env.HARNESS_DRIVE;
  const args = [H, path.join(ROOT, cfg.file), qs !== undefined ? qs : (cfg.qs || '')].concat(flags || []);
  const out = execFileSync(process.execPath, args, {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024, env
  });
  return JSON.parse(out);
}

const rows = [];
const check = (name, ok, detail) => rows.push({ name, ok: !!ok, detail: String(detail) });

let base;
try { base = run([], cfg.drive); }
catch (e) { console.log('[FATAL] ' + e.message); process.exit(1); }

// 营地视角单独跑一次不驱动：base 带 drive 会跑出门，营地里就什么都数不到
let campBase = null;
if (cfg.campScene) {
  try { campBase = run([], null, cfg.campQs || '?selftest=1&seed=222'); } catch (e) { campBase = null; }
}

// ---------------- 契约层 ----------------
check('运行无异常', !base.runError, base.runError ? base.runError.msg : 'ok');
check('结构自检全过',
  base.audit && base.audit.pass === base.audit.total && base.audit.total > 0,
  (base.audit ? base.audit.pass + '/' + base.audit.total : (base.auditResult ? base.auditResult.pass + '/' + base.auditResult.total : 'null')));
if (cfg.buildMark) check('构建标记与产物一致', base.buildMatch, base.build);
check('视口被完整覆盖', base.frame && base.frame.viewCover >= cfg.minCover, 'cover=' + (base.frame && base.frame.viewCover));
// 页面必须自足：外链脚本探针会替它内联，浏览器在真机上未必执行。
// 这条断言把「单文件自足」变成契约，堵住「探针跑得过、真机是白的」。
check('页面自足（无外链脚本）', (base.externalScripts || []).length === 0,
  (base.externalScripts || []).length ? '外链：' + base.externalScripts.join(' ') : 'none');
check('视口外绘制不超页阈值', base.frame && base.frame.outsideRatio <= cfg.maxOutside,
  'outside=' + (base.frame && base.frame.outsideRatio) + ' ≤ ' + cfg.maxOutside);
check('没有 NaN 绘制', base.frame && base.frame.badRects === 0, 'badRects=' + (base.frame && base.frame.badRects));
check('颜色层次达标', base.frame && base.frame.colors >= cfg.minColors, 'colors=' + (base.frame && base.frame.colors));
check('实体未爆量', !(base.state && base.state.foes > cfg.maxEntities), 'foes=' + (base.state && base.state.foes));
// 营地不许退化成空地：读的是上一帧各绘制函数实际自增的次数，不是常量
if (cfg.campScene) {
  const cs = (campBase && campBase.campScene) || {};
  const need = cfg.campScene;
  const bad = Object.keys(need).filter((k) => !(cs[k] >= need[k]));
  check('营地布景在位（本帧实际绘制次数）', campBase && bad.length === 0,
    bad.length ? '缺: ' + bad.map((k) => k + '=' + (cs[k] | 0) + '/' + need[k]).join(' ')
      : Object.keys(need).map((k) => k + '=' + (cs[k] | 0)).join(' '));
}
if (cfg.drive) {
  const dr = base.driveResult || {};
  const driveMode = dr.mode || (dr.st && dr.st.mode);
  check('驱动后进入可玩态', ['run', 'play', 'clear'].includes(driveMode), 'mode=' + driveMode);
}
// 长时跑局不得静默停摆：位置一直在变、战绩一直在涨，才算「这局还能玩下去」
if (cfg.progress) {
  const pg = (base.driveResult && base.driveResult.progress) || null;
  check('长时跑局不静默停摆', pg && pg.ok,
    pg ? pg.detail : '没有拿到跑局采样');
}

if (cfg.campMask) check('营地内不生成杂物', base.camp && base.camp.inside === 0, 'inside=' + (base.camp && base.camp.inside));
for (const cf of cfg.counterfactuals) {
  let r;
  // 反证只看画面，不跑长局驱动；页级要驱动时自己在 counterfactual 上写 drive
  const cfd = cf.drive !== undefined ? cf.drive : '';
  try { r = run([cf.flag], cfd, cf.qs); } catch (e) { r = null; }
  check('反证｜' + cf.name, r && cf.test(r, base), cf.detail(r || { frame: {}, camp: {} }, base));
}

// ---------------- 水位层 ----------------
const W = cfg.water;
const wrows = [];
for (const key of Object.keys(W)) {
  const w = W[key];
  if (w.strength === 'manual' || typeof w.probe !== 'function') {
    wrows.push({ key, strength: 'manual', why: w.why });
    continue;
  }
  let ok = false, err = '';
  try { ok = !!w.probe(base, cfg); } catch (e) { err = e.message; }
  let note = '';
  try { if (typeof w.read === 'function') note = String(w.read(base)); } catch (e) { }
  if (!ok) wrows.push({ key, strength: 'unproved', why: w.why + (err ? ' (' + err + ')' : ''), note });
  else wrows.push({ key, strength: w.strength, why: w.why, note });
}
const proved = wrows.filter((r) => r.strength === 'proven').length;
const structural = wrows.filter((r) => r.strength === 'structural').length;
const measured = wrows.filter((r) => r.strength === 'measured').length;
const unproved = wrows.filter((r) => r.strength !== 'proven' && r.strength !== 'measured');

// ---------------- 输出 ----------------
const bad = rows.filter((r) => !r.ok);
console.log('【契约层】');
for (const r of rows) console.log((r.ok ? '  [PASS] ' : '  [FAIL] ') + r.name + '  ' + r.detail);
console.log('\n【水位层】');
const LABEL = { world: '一屏一个完整的世界', entry: '开场即入戏', feel: '手感', polish: '表现与声音', tension: '张力曲线', depth: '系统深度', readable: '失败可读', settle: '结算完整', shell: '独立外壳' };
for (const r of wrows) {
  const tag = r.strength === 'proven' ? '[已证]' : (r.strength === 'measured' ? '[量化]' : (r.strength === 'structural' ? '[结构]' : (r.strength === 'unproved' ? '[不足]' : '[未证]')));
  console.log('  ' + tag + ' ' + (LABEL[r.key] || r.key) + ' —— ' + r.why + (r.note ? '  〔' + r.note + '〕' : ''));
}

console.log('\n契约 ' + (rows.length - bad.length) + '/' + rows.length +
  ' · 水位 已证 ' + proved + '/9' +
  (measured ? ' + 量化在 ' + measured + '（不计入已证）' : '') +
  (structural ? ' + 结构在 ' + structural + '（不计入已证）' : '') +
  (unproved.length ? ' · 未证: ' + unproved.map((r) => LABEL[r.key] || r.key).join('、') : ''));
process.exit(bad.length ? 1 : 0);
