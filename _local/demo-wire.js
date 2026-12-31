// 给 8 页「有 __probe 但没有入口族」的演示页补最小验收入口。
// 原则：只走页面自己的 startGame/endGame/__answer，不直接改局面变量；
// 找不到就如实返回「推不动」，不假装推进。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGES = ['cli', 'delay', 'dsh', 'gesture', 'gezi', 'parallax', 'react', 'scrcpy'];

const BLOCK = `  /* ===== 验收入口（常驻；不藏在 ?dbg=1 后面，否则不加参数就查不到这一页） ===== */
  // 时间推进：这些页的画面挂在 rAF 上，验收不跑真 rAF，只把当前这屏真重绘一次
  window.__tick = function (dt, n) {
    var c = (n | 0) > 0 ? (n | 0) : 1, moved = 0;
    for (var i = 0; i < c; i++) {
      try {
        if (typeof render === 'function') { render(); moved++; }
        else if (typeof draw === 'function') { draw(); moved++; }
      } catch (e) {}
    }
    return moved;
  };
  window.__draw = function (t) {
    try {
      if (typeof draw === 'function') { draw(); return true; }
      if (typeof render === 'function') { render(); return true; }
    } catch (e) {}
    return false;
  };
  // 动作：答当前这一题（走玩家点击的同一条路）
  window.__act = function () { return (typeof window.__answer === 'function') ? window.__answer() : false; };
  // 开局：走本页自己的 startGame
  window.__start = function () { if (state === 'idle' || state === 'over') startGame(); return state; };
  // 一键结算：走本页自己的 endGame(true)，不是我直接把 state 写成 over
  window.__forceEnd = function () {
    if (state === 'idle') startGame();
    if (state === 'running' && typeof endGame === 'function') endGame(true);
    return { state: state, score: score };
  };
  // 关完不留死路：重开一局，而不是把状态硬改成某个值
  window.__close = function () { startGame(); return state === 'running'; };
  // 演示档没有关表，如实返回空——不编一层假的关数
  window.__levels = function () { return null; };
  window.__report = function () {
    return {
      levels: null, score: score,
      hit: (typeof hit === 'number' ? hit : null),
      miss: (typeof miss === 'number' ? miss : null),
      cause: (typeof miss === 'number' && miss > 0) ? ('漏 ' + miss + ' 次：先看清那两行环境事实，再点命令') : '没有漏一次'
    };
  };
  // 逐页自检：验这一页的入口契约与状态机能不能走通，不冒充「题目内容正确」
  window.__audit = function () {
    var bad = [], n = 0;
    function ok(c, m) { n++; if (!c) bad.push(m); }
    ok(typeof startGame === 'function', '缺 startGame');
    ok(typeof endGame === 'function', '缺 endGame');
    ok(typeof window.__probe === 'function', '缺 __probe');
    var p0 = null;
    try { p0 = window.__probe(); } catch (e) { bad.push('__probe 抛错: ' + e.message); }
    ok(!!p0 && typeof p0 === 'object', '__probe 不返回对象');
    ok(p0 && Object.keys(p0).length >= 6, '__probe 字段太少（读不出局面）');
    window.__start();
    var pr = null;
    try { pr = window.__probe(); } catch (e) {}
    ok(pr && pr.state === 'running', '开局后状态不是 running');
    window.__act();
    window.__forceEnd();
    var pe = null;
    try { pe = window.__probe(); } catch (e) {}
    ok(pe && pe.state === 'over', '一键结算后状态不是 over');
    ok(pe && typeof pe.score === 'number' && pe.score >= 0, '结算后分数不是非负数字');
    ok(typeof window.__close === 'function' && window.__close() === true, '关掉之后回不到能玩的局');
    return { total: n, bad: bad, asserts: n };
  };
`;

const MARK = 'window.__probe = function';
let touched = 0;
for (const p of PAGES) {
  const file = path.join(ROOT, 'games', p + '.html');
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes('window.__audit')) { console.log(p + ' 已有 __audit，跳过'); continue; }
  const i = s.indexOf(MARK);
  if (i < 0) { console.log(p + ' 找不到 __probe 定义，跳过'); continue; }
  // 退到该行行首
  const lineStart = s.lastIndexOf('\n', i) + 1;
  s = s.slice(0, lineStart) + BLOCK + s.slice(lineStart);
  fs.writeFileSync(file, s, 'utf8');
  touched++;
  console.log(p + ' 注入入口族');
}
console.log('共 ' + touched + ' 页');
