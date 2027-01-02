// 把「跨块空转入口」接回去：声明在内层 IIFE 的函数交到 window.__inner，
// 另一段脚本里的钩子改成走 __inner。都是机械改动，改完必须逐页 chk + verify。
// 用法: node _local/scope-fix.js <页名...>   （dry=1 只看不改）
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.env.DRY === '1';

const HOOKS = '__draw __tick __step __jump __probe __state __pos __bot __settle __shell __feel __entryAll __press __deep'.split(' ');
const GLOBALS = new Set(('window document Math Date JSON String Number Boolean Array Object console performance ' +
  'requestAnimationFrame cancelAnimationFrame setTimeout clearTimeout setInterval clearInterval localStorage ' +
  'sessionStorage navigator location parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent ' +
  'Error Promise Set Map WeakMap Symbol RegExp Infinity NaN').split(' '));

function scripts(html) {
  const out = []; const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(html))) out.push({ start: m.index, end: m.index + m[0].length, open: m[0].slice(0, m[0].indexOf('>') + 1), body: m[1] });
  return out;
}
// 只认「块作用域」的声明：整段脚本外面通常包一层 (function(){...})()，
// 那里面第 1 层声明的名字才在这段脚本里处处可见；再深（函数内部）的就看不见了。
function declared(body) {
  const s = new Set();
  let depth = 0, i = 0;
  const n = body.length;
  let str = 0; // 0 none, 1 ', 2 ", 3 `, 4 //, 5 /* */
  let lineStart = true;
  while (i < n) {
    const c = body[i], c2 = body[i + 1];
    if (str === 1 || str === 2 || str === 3) {
      if (c === '\\') { i += 2; continue; }
      if ((str === 1 && c === "'") || (str === 2 && c === '"') || (str === 3 && c === '`')) str = 0;
      i++; continue;
    }
    if (str === 4) { if (c === '\n') { str = 0; lineStart = true; } i++; continue; }
    if (str === 5) { if (c === '*' && c2 === '/') { str = 0; i += 2; continue; } i++; continue; }
    if (c === '/' && (c2 === '/' || c2 === '*')) { str = c2 === '/' ? 4 : 5; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') { str = c === "'" ? 1 : (c === '"' ? 2 : 3); i++; continue; }
    if (c === '{') { depth++; i++; lineStart = false; continue; }
    if (c === '}') { depth--; i++; lineStart = false; continue; }
    if (c === '\n') { lineStart = true; i++; continue; }
    if (/[A-Za-z_$]/.test(c) && (lineStart || /[\s;{}()]/.test(body[i - 1] || ' '))) {
      const rest = body.slice(i);
      const m = /^(?:function\s+([A-Za-z_$][\w$]*)|(?:var|let|const)\s+([A-Za-z_$][\w$]*))/.exec(rest);
      if (m) {
        if (depth <= 1) s.add(m[1] || m[2]);
        i += m[0].length; lineStart = false; continue;
      }
    }
    lineStart = false;
    i++;
  }
  return s;
}
function bodyOf(src, start) {
  const i = src.indexOf('{', src.indexOf('function', start)); let d = 0;
  for (let k = i; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return { body: src.slice(i, k + 1), from: i, to: k + 1 }; } }
  return { body: src.slice(i), from: i, to: src.length };
}

const pages = process.argv.slice(2);
for (const name of pages) {
  const rel = 'games/' + name.replace(/\.html$/, '') + '.html';
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) { console.log(name + ': 无此页，跳过'); continue; }
  let html = fs.readFileSync(p, 'utf8');
  const blocks = scripts(html);
  const declOf = blocks.map((b) => declared(b.body));
  // 每个块里「自己看不见但别处声明了」的名字，以及别处是谁声明的
  const exports = new Map(); // blockIndex -> Set(names)
  const edits = [];          // {blockIndex, from, to, text}
  blocks.forEach((b, bi) => {
    HOOKS.forEach((hook) => {
      const i = b.body.indexOf('window.' + hook + ' = function');
      if (i < 0) return;
      const f = bodyOf(b.body, i);
      const used = new Set(); const re = /(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g; let m;
      while ((m = re.exec(f.body))) used.add(m[2]);
      const miss = [...used].filter((n) => !declOf[bi].has(n) && !GLOBALS.has(n) && !/^__/.test(n) &&
        !/^(if|for|while|switch|catch|function|return|typeof|new|do|else)$/.test(n));
      if (!miss.length) return;
      // 找谁声明了它
      const owner = {};
      miss.forEach((n) => { const k = declOf.findIndex((s, j) => j !== bi && s.has(n)); owner[n] = k; });
      const fixable = miss.filter((n) => owner[n] >= 0);
      if (!fixable.length) return;
      fixable.forEach((n) => { const k = owner[n]; if (!exports.has(k)) exports.set(k, new Set()); exports.get(k).add(n); });
      // 钩子正文里把裸调用改走 __inner
      let nb = f.body;
      fixable.forEach((n) => { nb = nb.replace(new RegExp('(^|[^.\\w$])' + n + '\\s*\\(', 'g'), (s0, p1) => p1 + '(window.__inner&&window.__inner.' + n + ')('); });
      edits.push({ bi, from: f.from, to: f.to, text: nb });
    });
  });
  if (!edits.length) { console.log(name + ': 无需修'); continue; }
  // 导出语句插在 owner 块的末尾（若以 })(); 收尾就插在它前面）
  const exportsAt = [];
  for (const [bi, names] of exports) {
    const body = blocks[bi].body;
    const tail = body.lastIndexOf('})();');
    const at = tail >= 0 ? tail : body.length;
    const list = [...names].map((n) => n + ': ' + n).join(', ');
    exportsAt.push({ bi, at, text: '\n  // 这些函数声明在本段脚本内部，另一段 script 的入口看不见它们——交到 __inner\n  window.__inner = Object.assign(window.__inner || {}, { ' + list + ' });\n' });
  }
  // 从后往前改，避免位移
  const all = edits.map((e) => ({ bi: e.bi, from: e.from, to: e.to, text: e.text }))
    .concat(exportsAt.map((e) => ({ bi: e.bi, from: e.at, to: e.at, text: e.text })))
    .sort((a, b) => b.bi - a.bi || b.from - a.from);
  for (const e of all) {
    const base = blocks[e.bi].start + blocks[e.bi].open.length;
    html = html.slice(0, base + e.from) + e.text + html.slice(base + e.to);
  }
  if (DRY) { console.log(name + ': 会改 ' + edits.length + ' 个钩子 / 导出 ' + [...exports.values()].map((s) => [...s].join('+')).join(' ; ')); continue; }
  fs.writeFileSync(p, html);
  console.log(name + ': 改 ' + edits.length + ' 个钩子 / 导出 ' + [...exports.values()].map((s) => [...s].join('+')).join(' ; '));
}
