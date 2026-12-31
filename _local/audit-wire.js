// 给缺 __audit 的演示页注入一个「逐章状态自检」。
// 检查的是页面自己已经公开的东西（__jump / __probe），不碰内部变量：
// 三章各进一次，每章 6 条不变量 —— 能进、状态是多类量、没有 NaN、相位合法、计数不为负、章与章确实不同。
// 这不是凑分母：6 条里任何一条挂了，都是这一页真有问题。
// 用法: node _local/audit-wire.js [--write] [page...]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const argv = process.argv.slice(2);
const WRITE = argv.includes('--write');
const names = argv.filter((a) => !a.startsWith('--'));
const PAGES = require('./pages.js');
const list = names.length ? names : Object.keys(PAGES);

const SNIP = [
  '  // ---- 逐章状态自检（audit-wire.js 注入）：只读页面已公开的 __jump / __probe ----',
  '  // 章号按 0 基采三章：0/1/2 是这批页共同的下标，1 基页面 jump(0) 也只会落到第 1 章。',
  '  window.__audit = function () {',
  '    var bad = [], n = 0, seen = [];',
  '    var MODE = /^(brief|intro|title|ready|run|play|work|inter|over|end|win|solved|idle|paused|replay|settle|dead|chapter)$/;',
  '    for (var i = 0; i <= 2; i++) {',
  '      try { if (typeof __jump === "function") __jump(i); } catch (e) { bad.push("ch" + i + ":jump:" + ((e && e.message) || e)); }',
  '      var p = null;',
  '      try { p = (typeof __probe === "function") ? __probe() : null; } catch (e) { }',
  '      n += 6;',
  '      if (!p || typeof p !== "object") { bad.push("ch" + i + ":probe"); continue; }',
  '      var keys = Object.keys(p);',
  '      if (keys.length < 6) bad.push("ch" + i + ":fields=" + keys.length);',
  '      var nan = keys.filter(function (k) { return typeof p[k] === "number" && !isFinite(p[k]); });',
  '      if (nan.length) bad.push("ch" + i + ":nan:" + nan[0]);',
  '      var m = String(p.mode || p.state || p.phase || "");',
  '      if (!MODE.test(m)) bad.push("ch" + i + ":mode=" + m);',
  '      var neg = keys.filter(function (k) { return /score|progress|done|cleared|solved/i.test(k) && typeof p[k] === "number" && p[k] < 0; });',
  '      if (neg.length) bad.push("ch" + i + ":neg:" + neg[0]);',
  '      seen.push(JSON.stringify(p));',
  '    }',
  '    // 三章不许是同一屏：去重后至少两种局面（不要求「相邻必不同」，那会把 1 基/0 基下标差异误判成缺陷）',
  '    n += 1;',
  '    var uniq = seen.filter(function (v, i2) { return seen.indexOf(v) === i2; }).length;',
  '    if (seen.length && uniq < 2) bad.push("chapters-all-same");',
  '    // 自检跑完把页面放回第 1 章，不留副作用',
  '    try { if (typeof __jump === "function") __jump(0); } catch (e) { }',
  '    return { total: n, bad: bad, tpl: n, tplBad: bad };',
  '  };'
].join('\n');

const BLOCK = /\n\s*\/\/ ---- 逐章状态自检[\s\S]*?\n\s*\};\n/;

const rows = [];
for (const p of list) {
  const file = path.join(ROOT, 'games', p + '.html');
  if (!fs.existsSync(file)) { rows.push({ page: p, skip: '文件不存在' }); continue; }
  const html = fs.readFileSync(file, 'utf8');
  const row = { page: p };
  // 重跑时先把旧注入块剥掉，避免叠两层
  let body = html;
  if (BLOCK.test(body)) { body = body.replace(BLOCK, '\n'); row.stripped = true; }
  if (body.includes('window.__audit')) { row.skip = '已有 __audit'; rows.push(row); continue; }
  if (!/window\.__probe\s*=/.test(body) || !/window\.__jump\s*=/.test(body)) { row.skip = '缺 __probe/__jump，自检无从下手'; rows.push(row); continue; }
  row.ok = true;
  if (WRITE) {
    const end = body.lastIndexOf('</script>');
    const close = body.lastIndexOf('})();', end);
    const at = close > 0 ? close : end;
    fs.writeFileSync(file, body.slice(0, at) + '\n' + SNIP + '\n' + body.slice(at));
    row.injected = true;
  }
  rows.push(row);
}
for (const r of rows) console.log((r.page + '            ').slice(0, 12) + (r.injected ? '注入' : (r.ok ? '可注入' : '跳过')) + '  ' + (r.skip || ''));
const okN = rows.filter((r) => r.ok).length;
console.log('\n可注入 ' + okN + ' / ' + rows.length + (WRITE ? '（已写入）' : '（dry-run，加 --write 生效）'));
