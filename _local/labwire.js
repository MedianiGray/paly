/* 把「章节家族」的演示页批量接上实验台。
   这一族页面同源：单点 now()、loop() 里 requestAnimationFrame、G.bot 托管、
   __probe 里统一有 done/miss/right/wrong。所以只要四步：
   1) now() 改读页面自己的 SIM
   2) loop() 拆成 loop → stepOnce(n)，让时间可以被外部推
   3) 补 __step(ms) 与 __act()（托管走页面自己的 G.bot，不另造动作通道）
   4) 挂 LabKit：旋钮直改 CH[i].sec / CH1_CAP / Q_PER_CH / Q_SEC，四关任务
   用法：node _local/labwire.js <page> [title] [id前缀]
*/
const fs = require('fs');
const page = process.argv[2];
const title = process.argv[3] || page;
if (!page) { console.error('用法: node _local/labwire.js <page> [title]'); process.exit(1); }
const file = 'games/' + page + '.html';
let s = fs.readFileSync(file, 'utf8');
const log = [];

if (s.includes('var SIM = 0;')) { console.log('已经接过，跳过'); process.exit(0); }

// 1) 时钟
const nowDef = "  function now() { return performance.now(); }";
if (!s.includes(nowDef)) { console.error('✗ 找不到 function now()，这一页结构不同，手工接'); process.exit(2); }
s = s.replace(nowDef,
  "  /* 页面自己的时钟：无头下不靠墙钟。相位（brief/超时/结算）全读它 */\n  var SIM = 0;\n  function now() { return SIM; }");
log.push('now() → SIM');

// 2) 拆 loop
const loopHead = "  function loop() {\n    requestAnimationFrame(loop);\n    var n = now();";
const loopHeadRaf = "  function loop() {\n    raf = requestAnimationFrame(loop);\n    var n = now();";
if (s.includes(loopHead)) {
  s = s.replace(loopHead, "  function loop() {\n    requestAnimationFrame(loop);\n    stepOnce(now());\n  }\n  function stepOnce(n) {");
  log.push('loop 拆出 stepOnce');
} else if (s.includes(loopHeadRaf)) {
  s = s.replace(loopHeadRaf, "  function loop() {\n    raf = requestAnimationFrame(loop);\n    stepOnce(now());\n  }\n  function stepOnce(n) {");
  log.push('loop(raf) 拆出 stepOnce');
} else { console.error('✗ 找不到 loop 头'); process.exit(3); }

// 3-4) 实验台
const id = page.toUpperCase().replace(/[^A-Z0-9]/g, '') + '_LAB';
const block = `  /* ---------------- 实验台 ---------------- */
  // 玩家的动作口就是这一页自己的托管：托管按键/选卡与真人同一条通道
  window.__act = function () {
    G.bot = true;
    if (typeof G.botT === 'number') G.botT = 0;
    return { bot: true };
  };
  // __step 吃毫秒：stepOnce 里所有计时都是毫秒口径
  window.__step = function (ms) {
    var d = (typeof ms === 'number' && ms > 0) ? ms : 16.7;
    try { SIM += d; stepOnce(SIM); return true; }
    catch (e) { window.__stepErr = String(e && e.message || e); return false; }
  };

  var LASTP = { ch: 0, sec: 58, cap1: 20, qper: 5, qsec: 9 };
  function applyCfg(P) {
    P = P || LASTP;
    LASTP = { ch: P.ch | 0, sec: Math.round(P.sec), cap1: Math.round(P.cap1), qper: Math.round(P.qper), qsec: Math.round(P.qsec) };
    for (var i = 0; i < CH.length; i++) CH[i].sec = LASTP.sec;
    CH1_CAP = LASTP.cap1; Q_PER_CH = LASTP.qper; Q_SEC = LASTP.qsec;
  }
  window.__applyLab = applyCfg;

  window.${id} = window.LabKit.create({
    id: '${page}',
    title: '${title}',
    params: [
      { k: 'ch',   name: '哪一章',       min: 0,  max: 2,  step: 1,  def: 0 },
      { k: 'sec',  name: '本章秒数',     min: 25, max: 150, step: 5, def: 58 },
      { k: 'cap1', name: '收手前做几个', min: 8,  max: 28, step: 1,  def: 20 },
      { k: 'qper', name: '每章几题',     min: 3,  max: 8,  step: 1,  def: 5 },
      { k: 'qsec', name: '每题秒数',     min: 4,  max: 20, step: 1,  def: 9 }
    ],
    presets: [
      { name: '标准三章', v: { ch: 0, sec: 58, cap1: 20, qper: 5, qsec: 9 } },
      { name: '快餐章',   v: { ch: 0, sec: 25, cap1: 12, qper: 4, qsec: 5 } },
      { name: '慢熬章',   v: { ch: 2, sec: 150, cap1: 28, qper: 8, qsec: 18 } }
    ],
    apply: applyCfg,
    reset: function (P) {
      applyCfg(P);
      G.score = 0; G.sum = [null, null, null];
      beginCh(P.ch | 0);
      G.briefT = 0;
      G.bot = true; G.botT = 0;
      return { ch: G.ch };
    },
    read: function () {
      var p = window.__probe();
      return { score: p.score, done: p.done, right: p.right, wrong: p.wrong, miss: p.miss, qIdx: p.qIdx };
    },
    missions: [
      { k: 'first', name: '第一章：默认章',
        goalText: '答对 4 题 · 出错 ≤ 1',
        params: { ch: 0, sec: 58, cap1: 20, qper: 5, qsec: 9 }, auto: true, ticks: 4200,
        goal: function (m) {
          var good = Math.max(m.done | 0, m.right | 0), bad = (m.miss | 0) + (m.wrong | 0);
          if (good < 4) return { ok: false, stars: 0, why: '答对 ' + good };
          if (bad > 1) return { ok: false, stars: 0, why: '错 ' + bad };
          return { ok: true, stars: bad === 0 ? 3 : 2, why: '答对 ' + good };
        } },
      { k: 'second', name: '第二章：进阶',
        goalText: '答对 4 题 · 答错 ≤ 1',
        params: { ch: 1, sec: 58, cap1: 20, qper: 5, qsec: 9 }, auto: true, ticks: 3600,
        goal: function (m) {
          if ((m.right | 0) < 4) return { ok: false, stars: 0, why: '答对 ' + (m.right | 0) };
          if ((m.wrong | 0) > 1) return { ok: false, stars: 0, why: '答错 ' + (m.wrong | 0) };
          return { ok: true, stars: (m.wrong | 0) === 0 ? 3 : 2, why: '答对 ' + (m.right | 0) };
        } },
      { k: 'third', name: '第三章：终章',
        goalText: '答对 4 题 · 答错 ≤ 1',
        params: { ch: 2, sec: 58, cap1: 20, qper: 5, qsec: 9 }, auto: true, ticks: 3600,
        goal: function (m) {
          if ((m.right | 0) < 4) return { ok: false, stars: 0, why: '答对 ' + (m.right | 0) };
          if ((m.wrong | 0) > 1) return { ok: false, stars: 0, why: '答错 ' + (m.wrong | 0) };
          return { ok: true, stars: (m.wrong | 0) === 0 ? 3 : 2, why: '答对 ' + (m.right | 0) };
        } },
      { k: 'speed', name: '限时：二十五秒也要做够',
        goalText: '25 秒 · 答对 ≥ 3 · 出错 ≤ 1',
        params: { ch: 0, sec: 25, cap1: 12, qper: 5, qsec: 5 }, auto: true, ticks: 1600,
        goal: function (m) {
          var good = Math.max(m.done | 0, m.right | 0), bad = (m.miss | 0) + (m.wrong | 0);
          if (good < 3) return { ok: false, stars: 0, why: '答对 ' + good };
          if (bad > 1) return { ok: false, stars: 0, why: '错 ' + bad };
          return { ok: true, stars: bad === 0 ? 3 : 2, why: '答对 ' + good };
        } }
    ],
    // n 是「跑多少帧」
    tick: function (n) {
      n = (n | 0) > 0 ? (n | 0) : 240;
      for (var i = 0; i < n; i++) {
        if (window.${id} && window.${id}.auto) window.__act();
        window.__step(1000 / 60);
        if (G.mode === 'end') break;
      }
      return n;
    }
  });

`;
// 启动行有两种写法：requestAnimationFrame(loop) 与 raf = requestAnimationFrame(loop)
const m = /\n(\s*(?:raf = )?requestAnimationFrame\(loop\);)/.exec(s.slice(s.lastIndexOf('function stepOnce')));
let idx = -1;
if (m) idx = s.indexOf(m[1], s.lastIndexOf('function stepOnce'));
if (idx < 0) { console.error('✗ 找不到启动行'); process.exit(4); }
idx -= 1;
s = s.slice(0, idx) + block + s.slice(idx);

if (!s.includes('labkit.js')) {
  const netRe = /<script src="\.\.\/assets\/net\.js\?v=[^"]*"><\/script>/;
  const mm = netRe.exec(s);
  if (mm) s = s.replace(mm[0], mm[0] + '\n<script src="../assets/labkit.js?v=20270104"></script>');
  else { console.error('✗ 没有 net.js 可以挂 labkit'); process.exit(5); }
  log.push('引 labkit');
}
fs.writeFileSync(file, s);
console.log('已接：' + page + ' → ' + title + ' · ' + log.join(' · '));
