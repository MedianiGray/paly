// 规模台账：量每一页「有多大」，不判「合不合格」。
//
// 两件事必须分清：
//   合格线（verify.js）  —— 质量下限，一票否决，进分母；
//   规模档（本文件）      —— 目标档位，衡量「是不是一个系统」，不进合格分母、不用于签字。
// 用文件与运行时两头量：文件看结构（数据表条数、函数数、存档键），运行时看真的报出多少条内容。
//
// 用法: node _local/scale.js [page...]        单页/多页
//       node _local/scale.js --all             全部
//       node _local/scale.js --json out.json   落盘
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PAGES = require('./pages.js');
const H = path.join(__dirname, 'harness.js');

const argv = process.argv.slice(2);
const all = argv.includes('--all');
const jsonAt = argv.indexOf('--json');
const outFile = jsonAt >= 0 ? argv[jsonAt + 1] : null;
const names = all ? Object.keys(PAGES) : argv.filter((a) => !a.startsWith('--') && a !== outFile);
if (!names.length) { console.log('用法: node _local/scale.js [--all] [page...]'); process.exit(2); }

// ---- 文件侧：结构记数（只数结构，不猜质量）----
function fileFacts(file) {
  let t = '';
  try { t = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch (e) { return null; }
  const count = (re) => { const m = t.match(re); return m ? m.length : 0; };
  const dataRows = (name) => {
    // 形如 `const LEVELS = [` / `const ACHS = [` 的数组里，数顶层条目
    const i = t.search(new RegExp('(?:const|let|var)\\s+' + name + '\\s*=\\s*\\['));
    if (i < 0) return 0;
    let d = 0, n = 0, started = false;
    for (let k = i; k < t.length; k++) {
      const c = t[k];
      if (c === '[') { d++; started = true; continue; }
      if (c === ']') { d--; if (d === 0) break; continue; }
      if (started && d === 1 && c === '{') n++;
    }
    return n;
  };
  const lsKeys = (t.match(/paly\.[a-z0-9.]+/gi) || []).filter((v, i, a) => a.indexOf(v) === i).length;
  const hooks = (t.match(/window\.__[A-Za-z0-9_]+\s*=/g) || []).length;
  return {
    bytes: t.length,
    lines: t.split('\n').length,
    funcs: count(/\bfunction\s+[A-Za-z_$][\w$]*\s*\(/g),
    hooks,
    lsKeys,
    levels: dataRows('LEVELS') || dataRows('LV') || dataRows('WAVES'),
    chapters: dataRows('CHAPTERS'),
    achs: dataRows('ACHS') || dataRows('ACHIEVEMENTS'),
    codex: dataRows('CODEX') || dataRows('UNITS') || dataRows('FOES'),
    modes: dataRows('MODES'),
    talents: dataRows('TALENTS') || dataRows('SKILLS') || dataRows('TOWERS'),
    foods: dataRows('FOODS') || dataRows('ITEMS') || dataRows('PICKUPS'),
    foes: dataRows('ENEMIES') || dataRows('FOES') || dataRows('MONSTERS')
  };
}

// ---- 运行时侧：页面自己报了多少条内容 ----
// 闸门那一份里已有每页的 report（总关数、图鉴条数），先用它，省得为台账再跑一遍 47 页
const GATE = (() => {
  try {
    const g = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate-all.json'), 'utf8'));
    const m = {};
    for (const r of g) m[r.page] = r.detail || {};
    return m;
  } catch (e) { return {}; }
})();

function runFacts(cfg, name) {
  const gd = GATE[name];
  if (gd) {
    // 闸门那本账里没有单独的 report 字段，关数/条数要从水位各项的读数里抽
    const texts = [];
    for (const it of (gd.water || [])) { if (!it) continue; texts.push(String(it.note || ''), String(it.why || '')); }
    for (const it of (gd.contract || [])) if (it && it.detail) texts.push(String(it.detail));
    const all = texts.join(' | ');
    // 同一页常在多处报关数，取出现次数最多的值，且只认 2..200（文本里会把相邻数字粘成 1005 这种）
    const num = (re) => {
      const hit = {}; let m; const g = new RegExp(re, 'g');
      while ((m = g.exec(all))) { const v = parseInt(m[1], 10); if (v >= 2 && v <= 200) hit[v] = (hit[v] || 0) + 1; }
      let best = 0, bestN = 0;
      for (const k in hit) if (hit[k] > bestN || (hit[k] === bestN && +k > best)) { best = +k; bestN = hit[k]; }
      return best;
    };
    return {
      hooksAtRun: (gd.hooks || []).length,
      levels: (function(){
        const v = num('(\\d+)\\s*关') || num('(\\d+)\\s*波') || num('(\\d+)\\s*层');
        return v && v <= 200 ? v : null;   // 超过 200 的多半是文本粘连，宁可不记也不虚报
      })(),
      chapters: num('章节\\s*(\\d+)') || null,
      tips: num('图鉴\\s*(\\d+)') || num('(\\d+)\\s*条图鉴') || null,
      stateKeys: 0,
      mode: null,
      from: 'gate-all.json'
    };
  }
  const args = [H, path.join(ROOT, cfg.file), cfg.qs || ''];
  try {
    const out = execFileSync(process.execPath, args, {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: cfg.drive || '' })
    });
    const d = JSON.parse(out);
    const dr = d.driveResult || {};
    const st = d.state || dr.state || dr.st || {};
    const rep = (typeof dr.report === 'object' && dr.report) || {};
    return {
      hooksAtRun: (d.hooks || []).length,
      levels: (typeof dr.lv === 'object' && Array.isArray(dr.lv)) ? dr.lv.length : (rep.total || null),
      tips: rep.tips || null,
      stateKeys: st && typeof st === 'object' ? Object.keys(st).length : 0,
      mode: st && st.mode ? String(st.mode) : null
    };
  } catch (e) { return null; }
}

// ---- 档位：五项相加，不是判据，是目标盘 ----
//   系统 S：真玩法系统数（关卡制/无尽/成长/技能/敌人/成就/图鉴/排行/复盘）
//   内容 C：关卡+成就+图鉴+单位等可数条目合计
//   模式 M：独立模式数
//   元 P：跨局成长/解锁/排行/复盘（有 =1）
//   时长 T：单局可玩时长档（按关卡数 × 每关秒数粗算，不看宣称）
// 章节制当量【无据·自裁入账】：无 12 关表、按章生成段落的页（如 wild），
// 一章按 6 个关卡当量计内容量，理由是它同样由「一段一段推进的独立局面」组成；
// 这不是判据，只进规模台账，不进合格分母（见 docs/BASIS.md §六·五）。
const CH_EQ = 6;
function grade(f, genre) {
  // 只有游戏页（genre=game）才按章折算；技术演示页里也有 CHAPTERS（讲解段落），不能当关卡
  const chEq = genre === 'game' && (!f.levels || f.levels < 12) && (f.chapters || 0) >= 3
    ? (f.chapters * CH_EQ) : 0;
  const effLevels = Math.max(f.levels || 0, chEq);
  const S = [
    effLevels >= 12,                // 关卡制（含章节制当量）
    f.modes >= 2,                   // 多模式
    f.talents >= 3,                 // 成长/天赋/塔种
    f.codex >= 3,                   // 图鉴/单位表
    f.achs >= 8,                    // 成就
    f.lsKeys >= 3                   // 存档/榜/复盘
  ].filter(Boolean).length;
  // 内容量只数「玩家能看见的表」：关 + 成就 + 图鉴 + 天赋/技能 + 食物/道具 + 敌人/单位
  const C = effLevels + (f.achs || 0) + (f.codex || 0) + (f.talents || 0) + (f.foods || 0) + (f.foes || 0);
  const M = f.modes || (effLevels >= 12 ? 1 : 0);
  const P = f.lsKeys >= 3 ? 1 : 0;
  const secs = (effLevels || 1) * 40;
  const T = secs >= 1800 ? 3 : secs >= 900 ? 2 : secs >= 400 ? 1 : 0;
  const pts = S + Math.min(3, Math.floor(C / 15)) + Math.min(2, M) + P + T;
  const tier = pts >= 11 ? 'S 大型系统' : pts >= 8 ? 'A 中型' : pts >= 5 ? 'B 小品' : 'C 单局';
  return { S, C, M, P, T, pts, tier, secs, chEq };
}

const rows = [];
for (const name of names) {
  const cfg = PAGES[name] || {};
  const ff = fileFacts(cfg.file || '');
  if (!ff) { rows.push({ page: name, err: '读不到文件' }); continue; }
  const rf = runFacts(cfg, name);
  // 运行时报出的关数/图鉴条数，比文件里数数组更可信（很多页的关卡是生成的）
  const merged = Object.assign({}, ff);
  if (rf) {
    if (rf.levels && rf.levels > (ff.levels || 0)) merged.levels = rf.levels;
    if (rf.tips && rf.tips > (ff.codex || 0)) merged.codex = rf.tips;
    if (rf.hooksAtRun > ff.hooks) merged.hooks = rf.hooksAtRun;
    // 章节制页：静态表常把容器/空档一起数进去，实跑报的章节数优先
    if (rf.chapters && rf.chapters !== merged.chapters) { merged.chaptersStatic = merged.chapters; merged.chapters = rf.chapters; }
  }
  rows.push(Object.assign({ page: name, title: cfg.title || '' }, merged, { run: rf }, { scale: grade(merged, (GATE[name] && GATE[name].genre) || cfg.genre || null) }));
}

rows.sort((a, b) => (b.scale ? b.scale.pts : -1) - (a.scale ? a.scale.pts : -1));

if (outFile) { fs.writeFileSync(path.join(ROOT, outFile), JSON.stringify(rows, null, 1)); }

const dist = {};
for (const r of rows) { const t = (r.scale && r.scale.tier) || '?'; dist[t] = (dist[t] || 0) + 1; }
console.log('规模台账（不是合格线，是目标盘）：' + rows.length + ' 页');
console.log('档位分布：' + JSON.stringify(dist));
console.log('');
console.log('页'.padEnd(12) + '档'.padEnd(12) + '分  S/C/M/P/T  关 成就 图鉴 模式 天赋 食/敌 存档 行数');
for (const r of rows) {
  const s = r.scale || {};
  console.log(
    String(r.page).padEnd(12) + String(s.tier || '?').padEnd(12) +
    String(s.pts).padEnd(3) + [s.S, s.C, s.M, s.P, s.T].join('/').padEnd(12) +
    ((r.levels || 0) + ' ' + (r.achs || 0) + ' ' + (r.codex || 0) + ' ' +
      (r.modes || 0) + ' ' + (r.talents || 0) + '|' + (r.foods || 0) + '/' + (r.foes || 0) + ' ' +
      (r.lsKeys || 0)).padEnd(22) + r.lines
  );
}
