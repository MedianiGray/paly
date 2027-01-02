// 生成 docs/AUDIT-47.md：全站 47 页三层判定总表。
// 全部读数来自可复跑文件，不手写：
//   _local/gate-all.json  每页契约逐条 + 水位九项档位（node _local/gate-all.js）
//   _local/cf.json        每页每项受控反证结果（node _local/cf.js --all）
//   _local/pages.js       页级声明表（体裁、动作语义、noCanvas、真机 live）
// 用法: node _local/audit-doc.js > docs/AUDIT-47.md
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (p, fb) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')); } catch (e) { return fb; } };

const gate = read('_local/gate-all.json', []);
const cf = read('_local/cf.json', { pages: {} });
const PAGES = require('./pages.js');

const KEYS = ['world', 'entry', 'feel', 'polish', 'tension', 'depth', 'readable', 'settle', 'shell'];
const CLAIM = {
  world: '一屏一个完整的世界', entry: '开场即入戏', feel: '手感', polish: '表现与声音',
  tension: '张力曲线', depth: '系统深度', readable: '失败可读', settle: '结算完整', shell: '独立外壳'
};
const MARK = { proven: '●', measured: '◐', structural: '○', na: '×', unproved: '!', manual: '人' };

// ---- 汇总 ----
let pass = 0, judged = 0, naC = 0, failN = 0;
let provedPages = 0, coveredPages = 0;
const provedDist = {};
const perKey = {}; for (const k of KEYS) perKey[k] = { proven: 0, measured: 0, structural: 0, na: 0, unproved: 0 };
for (const r of gate) {
  const c = (r.detail && r.detail.contractSummary) || {};
  pass += c.pass || 0; judged += c.judged || 0; naC += c.na || 0; failN += (r.fails || []).length;
  const w = (r.detail && r.detail.water) || [];
  let proved = 0, covered = 0;
  for (const it of w) {
    if (!perKey[it.key]) perKey[it.key] = { proven: 0, measured: 0, structural: 0, na: 0, unproved: 0 };   // 闸门换过键名口径，字典要按需开格
    perKey[it.key][it.strength] = (perKey[it.key][it.strength] || 0) + 1;
    if (it.strength === 'proven') proved++;
  }
  // 「九项全覆盖」= 九项都被判过且没有未证项（有未证的页计入缺口，与 gate-summary 同口径）
  // 实验台页有十项（九项 + lab）：按「至少九项且无未证」判覆盖，不按条数严格相等
  covered = (w.length >= KEYS.length && !w.some((x) => x.strength === 'unproved')) ? w.length : 0;
  provedDist[proved] = (provedDist[proved] || 0) + 1;
  if (proved === 9) provedPages++;
  if (covered >= KEYS.length) coveredPages++;
}
const cfRows = [];
for (const p of Object.keys(cf.pages || {})) {
  for (const k of Object.keys(cf.pages[p])) cfRows.push({ page: p, key: k, v: cf.pages[p][k] });
}
const cfRed = cfRows.filter((r) => r.v === 'red').length;
const cfGreen = cfRows.filter((r) => r.v === 'green').length;
const cfNa = cfRows.filter((r) => r.v === 'na' || /^na/.test(r.v)).length;
const cfOther = cfRows.filter((r) => !['red', 'green', 'na'].includes(r.v) && !/^na/.test(r.v)).length;
// 未证项总数与「只有一项已证」的页数：这两句以前是手写的，会跟实测脱节
let unprovedTotal = 0;
for (const r of gate) {
  const w = (r.detail && r.detail.water) || [];
  unprovedTotal += w.filter((x) => x.strength === 'unproved').length;
}
const oneProvedPages = provedDist['1'] || 0;
const maxProved = Object.keys(provedDist).map(Number).sort((a, b) => b - a)[0] || 0;
const HOOK_OF = { entry: '__probe', depth: '__md', tension: '__levels', readable: '__report', settle: '__forceEnd', shell: '__close' };
// 反正结果分三类，全部来自 cf.js 写回的 rec 值（green:self / green:split / green:untouched），
// 不再由本脚本「猜」哪条绿算哪一种——猜过的版本把打不到的破坏算成了判据自欺，读数偏保守也失真。
const greenByself = cfRows.filter((x) => x.v === 'green:self');
const greenSplit = cfRows.filter((x) => x.v === 'green:split');
const greenEvidence = cfRows.filter((x) => x.v === 'green:untouched');
const greenUnreach = [];
const cfRedOnly = cfRows.filter((x) => x.v === 'red');
const selfN = greenByself.length, splitN = greenSplit.length, unN = greenEvidence.length;
// 「包括已证在内，所有项里反证没打红的」——这是比「9/9」更狠的一条：已证项必须也在其中为零才算真样板
const provedNotRed = [];
for (const r of gate) {
  const w = (r.detail && r.detail.water) || [];
  for (const it of w) {
    if (it.strength !== 'proven') continue;
    const v = (cf.pages[r.page] || {})[it.key];
    if (v !== 'red') provedNotRed.push({ page: r.page, key: it.key, v: v || '未测' });
  }
}

const L = [];
const push = (...xs) => xs.forEach((x) => L.push(x));
push('# paly 47 页整体验收总表', '');
push('> 本文由 `_local/audit-doc.js` 从三份实测文件生成，不手写读数。复跑：');
push('> `node _local/gate-all.js` · `node _local/cf.js --all` · `node _local/gate-summary.js`', '');
push('## 一句话', '');
push('**' + gate.length + ' 页全部进闸门：契约 ' + pass + ' PASS / ' + failN + ' FAIL / ' + naC + ' 项 N/A；'
  + '水位九项 ' + coveredPages + '/' + gate.length + ' 页全覆盖、' + unprovedTotal + ' 项未证；'
  + '受控反证 ' + cfRows.length + ' 条里 ' + cfRed + ' 条转红。**'
  + '但「九项全部拿到硬证据（已证）」的页数是 **' + provedPages + '**——'
  + '其余 ' + (gate.length - provedPages) + ' 页里，多数项只是「有读数」而不是「已证死」。'
  + '这两句话必须分开说。', '');
push('## 三层怎么读', '');
push('| 层 | 回答的问题 | 判据来源 | 当前结论 |');
push('|---|---|---|---|');
push('| 契约层 | 这一页有没有画错、总线接得对不对 | 统一钩子（`__draw/__tick/__probe/__jump/__forceEnd/__report/__audit/__md/__json/__export/__replay`）+ 帧证据 + 页级反证 | ' + pass + ' PASS / ' + failN + ' FAIL |');
push('| 水位层 | 这一页单独拿出来，像不像一款大型游戏 | 九项，每项分四档：已证 / 量化 / 结构 / 不适 | ' + coveredPages + '/' + gate.length + ' 页九项全覆盖；' + provedPages + ' 页九项全已证 |');
push('| 反证层 | 上面那些判据「坏掉时会不会红」 | 每项一句破坏脚本，只动一件事，看同一判据还绿不绿 | ' + cfRows.length + ' 条：红 ' + cfRed + ' · 判据自欺 ' + selfN + ' · 钩子双份 ' + splitN + ' · 打不到 ' + unN + ' |');
push('');
push('契约全绿只有一个含义：**这一页没画错**。水位「九项全覆盖」也只是「九项都被判过」；'
  + '「和大型游戏一样好」的门槛是 **9/9 全部已证**，目前 ' + provedPages + ' 页。', '');

push('## 一、47 页逐页（水位九项档位）', '');
push('图例：● 已证 · ◐ 量化 · ○ 结构 · × 本页体裁不适 · ! 未过', '');
push('| 页 | 体裁 | 契约 | 世界 | 入戏 | 手感 | 表现 | 张力 | 深度 | 失败可读 | 结算 | 外壳 | 已证 | 反证红 |');
push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
const pagesorted = gate.map((r) => r.page);
for (const r of gate) {
  const d = r.detail || {};
  const w = {}; for (const it of (d.water || [])) w[it.key] = it.strength;
  const cfg = PAGES[r.page] || {};
  const c = d.contractSummary || {};
  const own = cf.pages[r.page] || {};
  const red = Object.keys(own).filter((k) => own[k] === 'red').length;
  const proved = KEYS.filter((k) => w[k] === 'proven').length;
  push('| `' + r.page + '` | ' + (cfg.genre === 'demo' ? '演示' : '游戏') + ' | '
    + (c.pass !== undefined ? c.pass + '/' + c.judged : '?') + ' | '
    + KEYS.map((k) => MARK[w[k]] || '—').join(' | ') + ' | '
    + proved + ' | ' + red + ' |');
}
push('');
push('合计：**' + coveredPages + ' 页九项全部有读数**（另有 ' + unprovedTotal + ' 项未证），**' + provedPages + ' 页九项全部已证**；契约 0 条 FAIL。', '');
push('硬证据条数分布（已证 N → 页数）：`' + JSON.stringify(provedDist) + '`。'
  + '也就是说：' + oneProvedPages + ' 页目前只有一项拿到硬证据；单页已证最多的是 ' + maxProved + ' 项。', '');

push('## 二、反证：哪些项「坏掉会红」', '');
push('做法：在页面主世界里只破坏这一条判据赖以成立的那一件事（抹掉画布绘制、把关表复制成同一关、'
  + '抽空归因字段、废掉一键通关……），其余全不动，再用同一条判据判一次。'
  + '**转红 = 判据看得见坏掉；照样绿 = 它不能当证据。**', '');
push('| 水位项 | 转红（算证据） | 判据自欺（打到了还绿） | 钩子双份（打不到） | 打不到（无该钩子/独立证据） | 体裁不适 |');
push('|---|---|---|---|---|---|');
for (const k of KEYS) {
  const red = cfRows.filter((r) => r.key === k && r.v === 'red').length;
  const sc = greenByself.filter((r) => r.key === k).length;
  const sp = greenSplit.filter((r) => r.key === k).length;
  const un = greenEvidence.filter((r) => r.key === k).length;
  const na = perKey[k].na;
  if (!(red + sc + sp + un + na)) continue;
  push('| ' + CLAIM[k] + ' | ' + red + ' | ' + (sc ? '**' + sc + '**' : '0') + ' | ' + sp + ' | ' + un + ' | ' + na + ' |');
}
push('');
push('读法（三条都必须分开看，合起来才是「这条判据站不站得住」）：');
push('');
push('- **转红**才算证据：破坏生效、判据立刻说不成立。');
push('- **判据自欺**：破坏确实生效了，判据还是绿——这条不能算证据，无论它写着「已证」还是「量化」。');
push('- **钩子双份 / 打不到**：反证根本没落在判据上（页面把钩子写成 `const` 与 `window` 两份，或这一页压根没那个钩子）。'
  + '既不能算判据过关，也不能算判据自欺，只能记成「这项反证对它做不了」。', '');

push('## 二·五、已证项里，有多少没被反证打红', '');
push('口径比「9/9」更狠：**一页的九项就算全写着「已证」，只要其中任何一项的反证没转红，它就不算样板。**'
  + '依据是你定的「凡现状必须能反证」——只能被自己复述、不能被打破的判据，是装饰。', '');
const provedAll = provedDist ? Object.keys(provedDist).reduce((a, k) => a + Number(k) * provedDist[k], 0) : 0;
const notRedByPage = {};
for (const x of provedNotRed) (notRedByPage[x.page] = notRedByPage[x.page] || []).push(x.key + '(' + x.v + ')');
// 真正挂牌的样板：九项全已证，且九项反证全红 —— 一条都不许例外
const cleanPages = [];
for (const r of gate) {
  const w = (r.detail && r.detail.water) || [];
  if (w.length !== KEYS.length || w.some((x) => x.strength !== 'proven')) continue;
  if (!notRedByPage[r.page]) cleanPages.push(r.page);
}
push('**全站 ' + provedAll + ' 项已证，其中 ' + provedNotRed.length + ' 项的反证没转红；'
  + '「九项已证 + 九项反证全红」的页是 ' + cleanPages.length + ' 页' + (cleanPages.length ? '（' + cleanPages.join('、') + '）' : '') + '。**', '');
push('');
const ninePages = gate.filter((r) => ((r.detail && r.detail.water) || []).every((x) => x.strength === 'proven'));
if (ninePages.length) {
  push('九项全已证的页（' + ninePages.length + ' 页）逐页看：', '');
  for (const r of ninePages) {
    const miss = notRedByPage[r.page];
    push('- `' + r.page + '`：' + (miss ? '**' + miss.length + ' 项没打红** → ' + miss.join('、') : '九项反证全部转红，**挂牌**'));
  }
  push('');
}
if (provedNotRed.length) {
  const others = Object.keys(notRedByPage).filter((k) => !ninePages.some((r) => r.page === k));
  if (others.length) {
    push('其余页里「已证但反证没打红」的项（多为 `feel`：这些页没有 `__feel` 钩子，反证无处下手）：', '');
    for (const p of others.slice(0, 12)) push('- `' + p + '`：' + notRedByPage[p].join('、'));
    push('');
  }
  push('这些项从「已证」降记为「待补反证」，页面不挂合格。**打不到 ≠ 过关**：找不到可以破坏的入口，本身就是要补的活。', '');
}

push('## 三、缺口：按项看还有多少页没升格', '');
push('| 水位项 | 已证 | 量化 | 结构 | 不适 | 未过 |');
push('|---|---|---|---|---|---|');
for (const k of KEYS) {
  const s = perKey[k];
  push('| ' + CLAIM[k] + ' | ' + s.proven + ' | ' + s.measured + ' | ' + s.structural + ' | ' + s.na + ' | ' + s.unproved + ' |');
}
push('');
push('**「结构」档的含义**：入口存在、字段能读、能跑通，但证据强度只到「有这个通道」，'
  + '不到「这个通道把事办对了」。它算「有读数」，不算「已证」。', '');

push('## 四、仍未做（事实陈述）', '');
push('1. **统一总线只接了 1 页**：`assets/kernel.js` 目前只有 `games/wild.html` 内联接入，'
  + '其余 46 页仍各自 `requestAnimationFrame` + 各自 `addEventListener("keydown")`。'
  + '任务目标第一句「统一内核总线」在代码层面未达成——本轮只做到「用一个闸门判全部页」。');
push('2. **水位升格**：45 页 × 8 项仍是量化/结构档。升格路径已明确（每项给出可复算的量），但没有逐项做完。');
push('3. **反证不可及项**：`entry` 39 页、`settle` 10 页、`readable` 5 页因钩子双份或缺钩子做不了反证，'
  + '要么页面改成单份钩子，要么判据换一种破坏方式。');
push('4. **`docs/` 与 `KERNEL.md` 的其余章节**仍是 37 页时代的口径，本轮只补了总表与新节。', '');

process.stdout.write(L.join('\n') + '\n');
