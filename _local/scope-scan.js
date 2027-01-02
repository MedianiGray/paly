// 作用域扫描：演示页的通病——统一入口（__draw/__tick/__jump/__probe…）被写在
// 另一段 <script> 里，而它要调的 draw()/update()/tick() 声明在第一段 IIFE 内部，
// 于是这些入口在无头环境、在真浏览器里都是「一调就 ReferenceError」的空转。
// 不靠人眼，逐页逐钩子把「引用了本段脚本里没有声明的名字」找出来。
// 用法: node _local/scope-scan.js [页名...]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const HOOK = /window\.(__[A-Za-z]\w*)\s*=\s*function/;
const GLOBALS = new Set(('window document Math Date JSON String Number Boolean Array Object console ' +
  'performance requestAnimationFrame cancelAnimationFrame setTimeout clearTimeout setInterval clearInterval ' +
  'localStorage sessionStorage navigator location parseInt parseFloat isNaN isFinite encodeURIComponent ' +
  'decodeURIComponent Error Promise Set Map WeakMap Symbol RegExp Infinity NaN undefined null true false ' +
  'this typeof new function return if for while do var let const').split(' '));

function scripts(html) {
  const out = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) out.push({ body: m[1], at: m.index });
  return out;
}

// 一段脚本里「声明了什么」：function X / var X / let X / const X / X =（简版）
function declared(body) {
  const s = new Set();
  const re = /(?:function\s+([A-Za-z_$][\w$]*))|(?:\b(?:var|let|const)\s+([A-Za-z_$][\w$]*))|(?:[,{]\s*([A-Za-z_$][\w$]*)\s*[:=])/g;
  let m;
  while ((m = re.exec(body))) s.add(m[1] || m[2] || m[3]);
  return s;
}

// 取一个函数表达式的正文（从 `function` 起到配对的花括号）
function bodyOf(src, start) {
  const i = src.indexOf('{', src.indexOf('function', start));
  let d = 0;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); }
  }
  return src.slice(i);
}

const files = process.argv.length > 2 ? process.argv.slice(2).map((p) => 'games/' + p.replace(/\.html$/, '') + '.html')
  : fs.readdirSync(path.join(ROOT, 'games')).filter((f) => f.endsWith('.html')).map((f) => 'games/' + f);

const report = [];
for (const f of files) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  const html = fs.readFileSync(p, 'utf8');
  const blocks = scripts(html);
  const page = path.basename(f, '.html');
  const bad = [];
  blocks.forEach((b, bi) => {
    const have = declared(b.body);
    // 同页其它块的声明也算「可见」——只要那块不是 IIFE 内部的（粗判：块内顶层就是 function 定义）
    const topOthers = new Set();
    blocks.forEach((o, oi) => { if (oi !== bi) declared(o.body).forEach((n) => topOthers.add(n)); });
    for (const hook of ('__draw __tick __step __jump __probe __state __pos __bot __settle __shell __feel __entryAll __press __deep').split(' ')) {
      const i = b.body.indexOf('window.' + hook + ' = function');
      if (i < 0) continue;
      const body = bodyOf(b.body, i);
      const used = new Set();
      // 排除 a.push(...) 这类方法调用，只认裸调用的名字
      const re = /(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g;
      let m;
      while ((m = re.exec(body))) used.add(m[2]);
      // __xxx 是挂在 window 上的入口，裸调没问题
      const miss = [...used].filter((n) => !have.has(n) && !GLOBALS.has(n) && !/^__/.test(n) &&
        !/^(if|for|while|switch|catch|function|return|typeof|new|do|else)$/.test(n));
      if (miss.length) bad.push({ hook, block: bi, miss: miss.slice(0, 6) });
    }
  });
  if (bad.length) report.push({ page, bad });
}
for (const r of report) {
  console.log('== ' + r.page);
  for (const b of r.bad) console.log('   ' + b.hook + ' 块#' + b.block + ' 引用未声明: ' + b.miss.join(', '));
}
console.log('\n共 ' + report.length + ' 页有跨作用域空转入口');
