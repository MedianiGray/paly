// 唯一闸门：node _local/verify.js <page>
// 输出两层，分开判：
//   契约层 —— 这一页有没有画错、总线接得对不对（可复算、可回归）
//   水位层 —— 这一页单独拿出来，像不像一款大型游戏（九项，逐项给证据或标未证）
//
// 契约层是三态的：pass / fail / N/A。
// N/A 的意思是「这一页没有能支撑这条判据的东西」，如实记 N/A，不记 pass——
// 拿「没测」冒充「通过」，正是这套闸门最容易骗自己的地方。
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const PAGES = require('./pages.js');
const PROF = path.join(__dirname, 'profiles', 'game.js');
const PROF_DEMO = path.join(__dirname, 'profiles', 'demo.js');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const name = process.argv[2];
const cfg = PAGES[name];
if (!cfg) {
  console.log('用法: node _local/verify.js <' + Object.keys(PAGES).join('|') + '>\n      [--accept]');
  process.exit(2);
}

// 闸门身份 = 判据代码 + 页级声明表 + 通用档 + 探针本体。
// 只哈希 verify.js 会留洞：把阈值或通用探针改松，哈希不变、结论照样全绿；
// 探针（harness.js）改的是「怎么取帧、怎么算快照」，同样能改松结论，必须一起入哈希
const SELF_HASH = crypto.createHash('sha256')
  .update(fs.readFileSync(__filename)).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'harness.js'))).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'pages.js'))).update('\0')
  .update(fs.existsSync(PROF) ? fs.readFileSync(PROF) : '').update('\0')
  .update(fs.existsSync(PROF_DEMO) ? fs.readFileSync(PROF_DEMO) : '')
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
// ok: true / false / null。null = N/A，不进分母
const check = (n, ok, detail) => rows.push({ name: n, ok, detail: String(detail) });
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

let base;
try { base = run([], cfg.drive); }
catch (e) { console.log('[FATAL] ' + e.message); process.exit(1); }
const dr = base.driveResult || {};
const hooks = base.hooks || [];
const fr = base.frame || {};

let campBase = null;
if (cfg.campScene) {
  try { campBase = run([], null, cfg.campQs || '?selftest=1&seed=222'); } catch (e) { campBase = null; }
}

// ---------------- 契约层 ----------------
check('运行无异常', !base.runError, base.runError ? ('part' + base.runError.part + ': ' + base.runError.msg) : 'ok');

const au = base.audit || base.auditResult || null;
const auPass = au ? (au.pass !== undefined ? au.pass : (Array.isArray(au.bad) ? au.total - au.bad.length : null)) : null;
check('结构自检全过', au && au.total > 0 ? auPass === au.total : null,
  au ? (auPass + '/' + au.total) : '这一页没有 __audit');

// 外链不是原罪，死链才是。第 17 条原来写成「不许有外链」，判错了对象：
// 32 页引的都是同一个本地数据层 ../assets/net.js，解析到磁盘一处不缺。
// 真契约改成「每个外链都必须解析到仓库里的真实文件」——远端和 404 都算 fail。
const ext = (base.externalScripts || []).map((s) => String(s).split('?')[0]);
if (!ext.length) {
  check('外链全部可解析（或页面自足）', true, 'none');
} else {
  const baseDir = path.dirname(path.join(ROOT, cfg.file));
  const missing = ext.filter((u) => {
    if (/^(https?:)?\/\//i.test(u)) return true;
    return !fs.existsSync(path.resolve(baseDir, u.replace(/^\//, '')));
  });
  check('外链全部可解析（或页面自足）', missing.length === 0,
    ext.length + ' 个外链，缺 ' + missing.length + (missing.length ? '：' + missing.join(' ') : ''));
}

// 可拍摄：没有绘制入口，这一屏就无法被任何人复查，「像不像一个世界」也永远无法验
check('有可拍摄的绘制入口 __draw', cfg.shootable === false ? null : hooks.includes('__draw'),
  cfg.shootable === false ? ('本页未接（' + (cfg.shootableWhy || '靠驱动自然成帧') + '）') : (hooks.includes('__draw') ? '在位' : '缺'));

// 可推进：没有时间推进，动作发出后变化了几个逻辑步就量不到，手感只能靠嘴说
check('有统一的时间推进 __tick', cfg.tickHook === false ? null : hooks.includes('__tick'),
  cfg.tickHook === false ? ('本页用自有推进（' + (cfg.tickWhy || '自有 Clock') + '）') : (hooks.includes('__tick') ? '在位' : '缺'));

// 无画布页（纯 DOM 演示页）没有「画一帧」这回事：记 N/A，理由写明，不记 FAIL 也不假通过
check('真画出了一帧', cfg.noCanvas ? null : (!!base.frameSource && num(fr.calls) >= 3),
  cfg.noCanvas ? '本页没有画布，层次在 DOM/CSS 里（真机元素数与一屏内容占比见水位层）'
    : (base.frameSource ? (fr.calls + ' 次绘制，来源 ' + base.frameSource) : '一帧都没画出来'));

check('画面有内容（不是空屏）', cfg.noCanvas ? null : num(fr.colors) >= 3,
  cfg.noCanvas ? '本页没有画布' : ('colors=' + fr.colors));
{
  // 契约层看 frameStats（这一页画过什么），没有受信帧就记 N/A，不记 FAIL——
  // 受信帧只影响水位层能不能拿它当证据，不该把契约层拖红
  const fs2 = base.frameStats || fr || {};
  check('没有 NaN 绘制', cfg.noCanvas ? null : (num(fs2.badRects) === null ? null : num(fs2.badRects) === 0),
    cfg.noCanvas ? '本页没有画布' : ('badRects=' + fs2.badRects));
}
// 出界只看矩形/位图绘制。样本太少（<8 个）时这个比例没有统计意义，如实记 N/A
const rectDraws = (num(fr.fillRect) || 0) + (num(fr.drawImage) || 0) + (num(fr.strokeRect) || 0);
if (rectDraws >= 8) {
  check('视口外绘制不超页预算', num(fr.outsideRatio) !== null && fr.outsideRatio <= cfg.maxOutside,
    'outside=' + fr.outsideRatio + ' ≤ ' + cfg.maxOutside + '（' + rectDraws + ' 个矩形样本）'
    + (cfg.maxOutside >= 0.5 ? '；无反证的页只能卡上限，不能证明没错' : ''));
} else {
  check('视口外绘制不超页预算', null, '本帧只有 ' + rectDraws + ' 个矩形/位图绘制，比例没有统计意义');
}

if (cfg.minColors != null) check('颜色层次达标', num(fr.colors) >= cfg.minColors, 'colors=' + fr.colors + ' ≥ ' + cfg.minColors);
else check('颜色层次达标', null, '本页未声明美术下限，颜色在「表现与声音」里报实数');

if (cfg.minCover != null) check('视口被完整覆盖', num(fr.viewCover) >= cfg.minCover, 'cover=' + fr.viewCover + ' ≥ ' + cfg.minCover);
else check('视口被完整覆盖', null, '本页画的是线稿/单车道，面积覆盖不适用');

const st = base.state || dr.state || null;
if (st && num(st.foes) !== null) check('实体未爆量', st.foes <= cfg.maxEntities, 'foes=' + st.foes + ' ≤ ' + cfg.maxEntities);
else check('实体未爆量', null, '这一页没有 __state，实体数读不到');

if (cfg.levelCount != null && Array.isArray(dr.levels)) {
  check('关卡表可枚举且条数对得上', dr.levels.length === cfg.levelCount,
    dr.levels.length + ' / 应为 ' + cfg.levelCount);
} else if (cfg.levelCount != null) {
  check('关卡表可枚举且条数对得上', null, '这一页没有 __levels');
} else {
  check('关卡表可枚举且条数对得上', null, '本页不是关卡制');
}

// 内容库成册：成就 ≥20 条、图鉴 ≥16 条。这不是「数字好看」，是这一页有没有东西可看——
// 9 条成就 5 条图鉴的页，玩家两天就翻到底，之后只是重复同一件事。
// 只对真带成就钩子的页判（实验室页记任务是另一套度量），不带钩子的记 N/A。
{
  const achN = Array.isArray(dr.ach) ? dr.ach.length : (dr.ach && Array.isArray(dr.ach.list) ? dr.ach.list.length : null);
  const codN = Array.isArray(dr.codex) ? dr.codex.length : (dr.codex && Array.isArray(dr.codex.list) ? dr.codex.list.length : null);
  const hasHook = (base.hooks || []).some((h) => h === '__ach' || h === '__codex');
  if (!hasHook) check('内容库成册（成就≥20 · 图鉴≥16）', null, '这一页没有成就/图鉴钩子');
  else check('内容库成册（成就≥20 · 图鉴≥16）', (achN == null || achN >= 20) && (codN == null || codN >= 16),
    '成就 ' + (achN == null ? '未报' : achN) + ' 条 · 图鉴 ' + (codN == null ? '未报' : codN) + ' 条');
}

// 结算可复算：自报的总数必须等于关表条数，已完成不得超总数。
// 原版要求「一键通关后已完成 = 关表总数」——那等于要求驱动真打完 47 页里的每一关，
// 一旦某页关表一长（12 关）就永远打不满，判据变成「有没有耐心」，而不是「数字对不对」。
// 现在改查两件可查的事：报的总数不许与关表不符、已完成不许超过总数。造假仍然必红。
const repEnd = dr.reportEnd;
if (repEnd && num(repEnd.levels) !== null && cfg.levelCount != null) {
  const tot = num(repEnd.total) !== null ? num(repEnd.total) : cfg.levelCount;
  check('结算可复算（自报总数 = 关表条数，已完成不超总数）',
    tot === cfg.levelCount && repEnd.levels <= tot,
    '已完成 ' + repEnd.levels + ' / 总数 ' + tot + ' / 关表 ' + cfg.levelCount);
} else {
  check('结算可复算（通关后已完成关数 = 关表总数）', null,
    (cfg.levelCount == null ? '本页未声明关表条数' : '这一页没有 __report'));
}

if (cfg.drive && dr.mode !== undefined) {
  check('驱动后进入可玩态', ['run', 'play', 'work', 'clear'].includes(dr.mode), 'mode=' + dr.mode);
}

if (cfg.progress) {
  const pg = (dr && dr.progress) || null;
  check('长时跑局不静默停摆', pg && pg.ok, pg ? pg.detail : '没有拿到跑局采样');
} else {
  check('长时跑局不静默停摆', null, '本页未声明长跑采样');
}

if (cfg.campMask) check('营地内不生成杂物', base.camp && base.camp.inside === 0, 'inside=' + (base.camp && base.camp.inside));

if (cfg.campScene) {
  const cs = (campBase && campBase.campScene) || {};
  const bad = Object.keys(cfg.campScene).filter((k) => !(cs[k] >= cfg.campScene[k]));
  check('营地布景在位（本帧实际绘制次数）', campBase && bad.length === 0,
    bad.length ? '缺: ' + bad.map((k) => k + '=' + (cs[k] | 0) + '/' + cfg.campScene[k]).join(' ')
      : Object.keys(cfg.campScene).map((k) => k + '=' + (cs[k] | 0)).join(' '));
}

for (const cf of (cfg.counterfactuals || [])) {
  let r;
  const cfd = cf.drive !== undefined ? cf.drive : '';
  try { r = run([cf.flag], cfd, cf.qs); } catch (e) { r = null; }
  check('反证｜' + cf.name, r && cf.test(r, base), cf.detail(r || { frame: {}, camp: {} }, base));
}

// ---------------- 水位层 ----------------
const W = cfg.water || {};
const wrows = [];
for (const key of Object.keys(W)) {
  const w = W[key];
  if (w.strength === 'manual' || typeof w.probe !== 'function') {
    wrows.push({ key, strength: 'manual', why: w.why });
    continue;
  }
  let ok = false, err = '', na = false, grade = null;
  try {
    const r = w.probe(base, cfg);
    if (r === null) na = true;
    // 一条判据可以按证据强度给不同档位（BASIS §二）：返回 {ok:true, grade:'measured'}
    // 表示「过了，但只到量化档」。不定 grade 就用声明里的 strength
    else if (r && typeof r === 'object') { ok = !!r.ok; grade = r.grade || null; }
    else ok = !!r;
  } catch (e) { err = e.message; }
  let note = '';
  try { if (typeof w.read === 'function') note = String(w.read(base, cfg)); } catch (e) { }
  if (na) wrows.push({ key, strength: 'na', why: w.why, note });
  else if (!ok) wrows.push({ key, strength: w.strength === 'unproved' ? 'unproved' : 'unproved', why: w.why + (err ? ' (' + err + ')' : ''), note });
  else wrows.push({ key, strength: grade || w.strength, why: w.why, note });
}
const proved = wrows.filter((r) => r.strength === 'proven').length;
const structural = wrows.filter((r) => r.strength === 'structural').length;
const measured = wrows.filter((r) => r.strength === 'measured').length;
const wna = wrows.filter((r) => r.strength === 'na');
const unproved = wrows.filter((r) => r.strength === 'unproved');

// ---------------- 输出 ----------------
const bad = rows.filter((r) => r.ok === false);
const na = rows.filter((r) => r.ok === null);
console.log('【契约层】');
for (const r of rows) {
  const tag = r.ok === true ? '[PASS] ' : (r.ok === false ? '[FAIL] ' : '[N/A]  ');
  console.log('  ' + tag + r.name + '  ' + r.detail);
}
console.log('\n【水位层】');
const LABEL = { world: '一屏一个完整的世界', entry: '开场即入戏', feel: '手感', polish: '表现与声音', tension: '张力曲线', depth: '系统深度', readable: '失败可读', settle: '结算完整', shell: '独立外壳' };
for (const r of wrows) {
  const tag = r.strength === 'proven' ? '[已证]' : (r.strength === 'measured' ? '[量化]' : (r.strength === 'structural' ? '[结构]' : (r.strength === 'na' ? '[不适]' : '[不足]')));
  console.log('  ' + tag + ' ' + (LABEL[r.key] || r.key) + ' —— ' + r.why + (r.note ? '  〔' + r.note + '〕' : ''));
}

// 分母永远是 9：用户口径是「九项一项不能少」。体裁不适的那一项照 9 报、
// 单独注明「N 项体裁不适」，而不是把它从分母里拿掉凑一个好看的 8/8
const judged = rows.length - na.length;
const summary = '契约 ' + (judged - bad.length) + '/' + judged +
  (na.length ? '（+' + na.length + ' 项 N/A）' : '') +
  ' · 水位 已证 ' + proved + '/9' +
  (wna.length ? '（其中 ' + wna.length + ' 项体裁不适）' : '') +
  (measured ? ' + 量化在 ' + measured : '') +
  (structural ? ' + 结构在 ' + structural : '') +
  (unproved.length ? ' · 未证: ' + unproved.map((r) => LABEL[r.key] || r.key).join('、') : '');
console.log('\n' + summary);
// --json：给 gate-all、缺口清单、审计文档一份可复算的明细，
// 不靠人眼从 47 页的控制台文字里抄
if (process.argv.includes('--json')) {
  console.log('@@JSON@@' + JSON.stringify({
    page: name, title: cfg.title, genre: cfg.genre || 'game', hash: SELF_HASH,
    contract: rows.map((r) => ({ name: r.name, ok: r.ok, detail: r.detail })),
    contractSummary: { pass: judged - bad.length, judged, na: na.length, fail: bad.map((r) => r.name) },
    water: wrows.map((r) => ({ key: r.key, strength: r.strength, why: r.why, note: r.note })),
    waterSummary: { proved, measured, structural, na: wna.length, unproved: unproved.map((r) => r.key) },
    summary
  }));
}
process.exit(bad.length ? 1 : 0);
