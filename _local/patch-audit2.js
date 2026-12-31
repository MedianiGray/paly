// 第二遍：delay 是 CRLF 文件，第一遍按 \n 拼串没命中。这里改成正则，行尾两种都认。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const ADD = [
  "    ok(typeof window.__jump === 'function', '缺 __jump');",
  "    ok(typeof window.__answer === 'function' || typeof window.__act === 'function', '缺动作入口');",
  "    ok(typeof window.__report === 'function', '缺 __report');",
  "    var rp = null;",
  "    try { rp = window.__report(); } catch (e) {}",
  "    ok(!!rp && typeof rp === 'object' && typeof rp.cause === 'string' && rp.cause.length > 0, '__report 读不出原因');",
  "    var j1 = null, pa = null;",
  "    try { j1 = window.__jump(1); pa = window.__probe(); } catch (e) {}",
  "    ok(j1 === 'running' && pa && pa.state === 'running', '__jump(1) 没进到 running');",
  "    var j2 = null, pb = null;",
  "    try { j2 = window.__jump(2); pb = window.__probe(); } catch (e) {}",
  "    ok(!!pa && !!pb && JSON.stringify(pa) !== JSON.stringify(pb), '__jump 两步局面一模一样（跳步没真推进）');",
  "    ok(window.__close() === true && window.__probe().state === 'running', '关完再开回不到可玩');"
];

const MARK = "    ok(typeof window.__close === 'function' && window.__close() === true, '关掉之后回不到能玩的局');";
const f = path.join(ROOT, 'games', 'delay.html');
let s = fs.readFileSync(f, 'utf8');
const crlf = s.includes('\r\n');
const nl = crlf ? '\r\n' : '\n';
const idx = s.indexOf(MARK);
if (idx < 0) { console.log('未命中'); process.exit(0); }
if (s.includes("缺 __jump")) { console.log('已有，跳过'); process.exit(0); }
s = s.slice(0, idx + MARK.length) + nl + ADD.join(nl) + s.slice(idx + MARK.length);
fs.writeFileSync(f, s, 'utf8');
console.log('delay patched crlf=' + crlf);
