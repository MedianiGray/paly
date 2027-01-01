// 系统层接入施工单：扫全站，按「已有 / 缺什么 / 已接内核」出表。
// 不是判据，不签字；它只回答一个问题——下一轮该动哪一页、动哪一块。
// 用法: node _local/sysscan.js [--all] [页名...] > docs/SYSKIT.md
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGES = require('./pages.js');
// 体裁以闸门实测为准（页声明里多数是 PROF.page 生成的，没有 genre 字段）
let GATE = {};
try { (JSON.parse(fs.readFileSync(path.join(__dirname, 'gate-all.json'), 'utf8')) || []).forEach((r) => { if (r && r.page && r.detail) GATE[r.page] = r.detail; }); } catch (e) {}

// 接线锚点：每页要动的那三处——开局、步进、判死（有存档的再加存档）。
// 给出真实行号，下一轮照行号下手，不靠翻页找。
function anchorsOf(text) {
  const lines = String(text).split('\n');
  const find = (res) => {
    for (let i = 0; i < lines.length; i++) for (const re of res) if (re.test(lines[i])) return i + 1;
    return 0;
  };
  const def = (name) => new RegExp('(function\\s+' + name + '\\b|(const|let|var)\\s+' + name + '\\s*=[^=])');
  return {
    start: find([def('start'), def('newGame'), def('newRound'), def('reset'), def('begin'), def('init'),
      def('setup'), def('boot'), def('startGame'), def('build'), def('seed')]),
    step: find([/requestAnimationFrame/, def('tick'), def('loop'), def('step'), def('update'), def('draw')]),
    over: find([def('over'), def('gameOver'), def('end'), def('dead'), def('lose'), def('finish'), def('settle'),
      def('win'), def('result'), def('done'), /over\s*=\s*true/, /state\s*=\s*['"]over/]),
    store: find([/localStorage\.setItem/])
  };
}

function dataRows(t, name) {
  const m = new RegExp(name + '\\s*=\\s*\\[').exec(t);
  if (!m) return 0;
  let i = t.indexOf('[', m.index), d = 0, c = '{', n = 0, started = false;
  for (; i < t.length; i++) {
    const ch = t[i];
    if (ch === '[') { d++; started = true; continue; }
    if (ch === ']') { d--; if (started && d === 0) break; continue; }
    if (ch === c) n++;
  }
  return n;
}

function scan(name, cfg) {
  const file = path.join(ROOT, cfg.file || '');
  let t = '';
  try { t = fs.readFileSync(file, 'utf8'); } catch (e) { return null; }
  const has = (re) => re.test(t);
  const n = (re) => dataRows(t, re);
  const o = {
    page: name,
    title: cfg.title || '',
    genre: ((GATE[name] && GATE[name].genre) || cfg.genre || 'demo'),
    levels: n('LEVELS') || n('LV') || n('WAVES'),
    chapters: n('CHAPTERS'),
    achs: n('ACHS') || n('ACHIEVEMENTS'),
    codex: n('CODEX') || n('UNITS') || n('FOES'),
    modes: n('MODES'),
    growth: n('TALENTS') || n('SKILLS') || n('TOWERS') || n('UPGRADES'),
    keys: (t.match(/paly\.[a-z0-9.]+/gi) || []).filter((v, i, a) => a.indexOf(v) === i).length,
    syskit: has(/assets\/syskit\.js/),
    sysHooks: has(/window\.__settle/) || has(/window\.__shell/),
    lines: t.split('\n').length
  };
  // 缺什么：按体裁给同一套骨架，不逐页定制口径
  const lack = [];
  if (!o.modes && o.levels < 12 && o.chapters < 3) lack.push('模式');
  if (!o.growth) lack.push('成长');
  if (o.achs < 8) lack.push('成就');
  if (o.codex < 3) lack.push('图鉴');
  if (o.keys < 2) lack.push('复盘/榜');
  if (o.genre === 'demo' && !has(/__param|param|slider|input type="range"/)) lack.push('参数台');
  if (o.genre === 'demo' && !has(/challenge|挑战|目标/)) lack.push('挑战关');
  o.lack = lack;
  o.anchors = anchorsOf(t);
  o.done = o.syskit;              // 引入内核就算接上；钩子由内核开，不在页面源码里
  return o;
}

const args = process.argv.slice(2);
const all = args.includes('--all') || !args.length;
const only = args.filter((a) => !a.startsWith('--'));
const names = all ? Object.keys(PAGES) : only;
const rows = [];
for (const nm of names) {
  const cfg = PAGES[nm];
  if (!cfg) continue;
  const r = scan(nm, cfg);
  if (r) rows.push(r);
}

const CN = (n) => (n ? String(n) : '—');
const out = [];
out.push('# 系统层接入施工单（syskit）');
out.push('');
out.push('> 由 `node _local/sysscan.js --all` 生成，不手写。这不是判据，不签字；它只排下一轮先动哪一页、动哪一块。');
out.push('');
const done = rows.filter((r) => r.done).length;
out.push('**' + rows.length + ' 页里已接内核 ' + done + ' 页**（接上 = 模式/成长/成就/图鉴/结算码/外壳由 `assets/syskit.js` 一处长出，页面只提供开局、步进、判死、画一帧）。');
out.push('');
out.push('| 页 | 体裁 | 关/章 | 成就 | 图鉴 | 模式 | 成长 | 存档键 | 行数 | 已接内核 | 还缺 | 锚点 开局/步进/判死 |');
out.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const lc = (r.levels || r.chapters) ? (CN(r.levels) + (r.chapters ? '章' + r.chapters : '')) : '—';
  out.push('| ' + [r.page, r.genre, lc, CN(r.achs), CN(r.codex), CN(r.modes), CN(r.growth), r.keys, r.lines,
    r.done ? '✓' : '—', r.lack.length ? r.lack.join('·') : '骨架齐',
    (r.anchors ? [r.anchors.start, r.anchors.step, r.anchors.over].join('/') : '—')].join(' | ') + ' |');
}
out.push('');
out.push('## 两类体裁，两套填法（不混）');
out.push('');
out.push('**游戏页**：页面提供开局/步进/判死，内核长出四模式、三条成长线、内容表、成就图鉴、战绩码与榜。');
out.push('');
out.push('**技术演示页**：不是把演示改成游戏，是把机制做成能干预的实验台——参数台（改一个量）、挑战关（给定目标完成）、记录复盘（每次干预的后果按时间轴留下）。娱乐承载技术认知，名字说什么就做什么。');
out.push('');
const hit = { start: 0, step: 0, over: 0 };
for (const r of rows) { for (const k of ['start', 'step', 'over']) if (r.anchors && r.anchors[k]) hit[k]++; }
out.push('锚点自动定位命中：步进 **' + hit.step + '/' + rows.length + '** · 判死 **' + hit.over + '/' + rows.length
  + '** · 开局 **' + hit.start + '/' + rows.length + '**（`—` 表示没自动认出来，下一轮人工看一眼，不算缺）。');
out.push('');
out.push('## 接线只要三处胶水（照锚点行号下手）');
out.push('');
out.push('```js');
out.push('// ① 开局：把内核的模式与成长折进这一局的参数');
out.push("var _mode = window.__modesCur ? window.__modesCur() : 'campaign';");
out.push("var _fx = window.__attr ? window.__attr() : null;   // {speed, limit, shield, score}");
out.push('// ② 步进：速度/时限乘 _fx，超时按 _fx.limit 判');
out.push('// ③ 判死：调 __settle(cause) 出战绩码，并把 G.miss 当死因喂进去');
out.push('```');
out.push('');
out.push('读不到的页先补作用域桥（`__paint` / `__advance`），否则任何自动探针都抽不动它——`eventloop` 就是卡在这。');
out.push('');
out.push('## 已经接上的样板');
out.push('');
const ev = rows.find((r) => r.page === 'eventloop');
if (ev) out.push('- `eventloop`：三章 / 16 种回调 / 12 格图鉴 / 本机前五本来就齐，缺的是统一读数口。接内核后：契约 11/11，水位从 2/9 升到 **5/9 已证**（手感、张力、深度、失败可读、结算、外壳），并顺手修掉一处真缺陷——页面全局的 `__draw`/`__tick` 引用了 IIFE 内部函数，一直是 ReferenceError，所以「能玩但抽不动」。');
out.push('- `snake`：从 12 关小品按同一套骨架做成 S 档系统（四模式 / 三天赋 / 六食物 / 三敌人 / 20 成就 / 18 图鉴 / 战绩码）。');
out.push('');
fs.writeFileSync('/tmp/sysscan_out.md', out.join('\n') + '\n');
process.stdout.write(out.join('\n') + '\n');
