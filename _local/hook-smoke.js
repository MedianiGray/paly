// 钩子体检：不猜作用域，直接进真页面把每个入口调一次，记它返回什么/抛什么。
// 静态扫（scope-scan）只是线索；这一份是判据。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const DRIVE = `(function(){
  var r = {};
  function T(n, f) { try { var v = f(); r[n] = (v === true) ? 'ok' : (v === false ? 'false' : (v == null ? 'null' : (typeof v))); }
    catch (e) { r[n] = String((e && e.message) || e).slice(0, 60); } }
  if (typeof __start === 'function') { try { __start(); } catch (e) {} }
  if (typeof __jump === 'function') { try { __jump(1); } catch (e) {} }
  T('draw', function(){ return (typeof __draw === 'function') ? __draw() : false; });
  T('tick', function(){ return (typeof __tick === 'function') ? __tick(1/60, 90) : false; });
  T('probe', function(){ return (typeof __probe === 'function') ? __probe() : false; });
  T('state', function(){ return (typeof __state === 'function') ? __state() : false; });
  T('jump', function(){ return (typeof __jump === 'function') ? __jump(0) : false; });
  T('settle', function(){ return (typeof __settle === 'function') ? __settle() : false; });
  T('shell', function(){ return (typeof __shell === 'function') ? __shell() : false; });
  T('feel', function(){ return (typeof __feel === 'function') ? __feel() : false; });
  T('step', function(){ return (typeof __step === 'function') ? __step(16.7) : false; });
  T('drawErr', function(){ return window.__drawErr || ''; });
  T('tickErr', function(){ return window.__tickErr || ''; });
  T('stepErr', function(){ return window.__stepErr || ''; });
  return r; })()`;

const pages = process.argv.length > 2 ? process.argv.slice(2)
  : fs.readdirSync(path.join(ROOT, 'games')).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));

const rows = [];
for (const p of pages) {
  let r = null;
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, 'harness.js'), path.join(ROOT, 'games', p + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, timeout: 90000,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE }),
    });
    r = (JSON.parse(out).driveResult || {});
  } catch (e) { rows.push({ p, bad: 'load-fail' }); continue; }
  const bad = Object.keys(r).filter((k) => typeof r[k] === 'string' && /\w/.test(r[k]) && r[k] !== 'ok' && r[k] !== 'boolean' && r[k] !== 'number' && r[k] !== 'object');
  const missing = ['probe', 'draw', 'tick'].filter((k) => r[k] === 'false' || r[k] === 'null');
  rows.push({ p, r, bad, missing });
}
const inert = rows.filter((x) => x.bad === 'load-fail' || (x.bad && x.bad.length) || (x.missing && x.missing.length));
for (const x of rows) {
  if (x.bad === 'load-fail') { console.log(x.p.padEnd(12) + '载入失败'); continue; }
  const e = (x.bad || []).map((k) => k + '=' + x.r[k]).join(' ');
  if (!e && !(x.missing || []).length) continue;
  console.log(x.p.padEnd(12) + (e || '') + (x.missing && x.missing.length ? '  缺:' + x.missing.join('/') : ''));
}
console.log('\n' + inert.length + '/' + rows.length + ' 页有钩子问题');
