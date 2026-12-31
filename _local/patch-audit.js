// 把 8 页演示档的 __audit 从 9 条扩到 16 条：加的是入口契约的真断言（跳步真的推进、
// 关完能再开、自报能读出原因），不是把一条拆成两条凑数。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PAGES = ['cli', 'delay', 'dsh', 'gesture', 'gezi', 'parallax', 'react', 'scrcpy'];

const OLD = `    ok(typeof window.__close === 'function' && window.__close() === true, '关掉之后回不到能玩的局');
    return { total: n, bad: bad, asserts: n };`;

const NEW = `    ok(typeof window.__close === 'function' && window.__close() === true, '关掉之后回不到能玩的局');
    ok(typeof window.__jump === 'function', '缺 __jump');
    ok(typeof window.__answer === 'function' || typeof window.__act === 'function', '缺动作入口');
    ok(typeof window.__report === 'function', '缺 __report');
    var rp = null;
    try { rp = window.__report(); } catch (e) {}
    ok(!!rp && typeof rp === 'object' && typeof rp.cause === 'string' && rp.cause.length > 0, '__report 读不出原因');
    var j1 = null, pa = null;
    try { j1 = window.__jump(1); pa = window.__probe(); } catch (e) {}
    ok(j1 === 'running' && pa && pa.state === 'running', '__jump(1) 没进到 running');
    var j2 = null, pb = null;
    try { j2 = window.__jump(2); pb = window.__probe(); } catch (e) {}
    ok(!!pa && !!pb && JSON.stringify(pa) !== JSON.stringify(pb), '__jump 两步局面一模一样（跳步没真推进）');
    ok(window.__close() === true && window.__probe().state === 'running', '关完再开回不到可玩');
    return { total: n, bad: bad, asserts: n };`;

let n = 0;
for (const p of PAGES) {
  const f = path.join(ROOT, 'games', p + '.html');
  let s = fs.readFileSync(f, 'utf8');
  if (!s.includes(OLD)) { console.log(p + ' 未命中'); continue; }
  s = s.replace(OLD, NEW);
  fs.writeFileSync(f, s, 'utf8');
  console.log(p + ' audit 扩到 16');
  n++;
}
console.log('共 ' + n + ' 页');
