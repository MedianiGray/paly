// 给「DOM 演示」页探路：这类页没有 canvas，判据不能按画面量。
// 量的是：DOM 首屏有没有长出东西、点一下结构变不变、有没有阶段推进、能不能到终态。
// 用法: node _local/dom-probe.js [page...]
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const names = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const list = names.length ? names : ['cli', 'delay', 'dsh', 'gesture', 'gezi', 'parallax', 'react', 'scrcpy'];

const probe = `(function(){
  var o = {};
  function safe(k, f) { try { o[k] = f(); } catch (e) { o[k] = 'ERR:' + ((e && e.message) || e); } }
  safe('bodyLen', function () { return document.body ? String(document.body.innerHTML || '').length : -1; });
  safe('els', function () { return document.querySelectorAll('*').length; });
  safe('btns', function () { return document.querySelectorAll('button').length; });
  safe('text', function () { return document.body ? String(document.body.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 140) : ''; });
  safe('hooks', function () {
    var out = [];
    for (var k in window) { if (/^__/.test(k)) out.push(k); }
    return out;
  });
  return o;
})()`;

function runOne(p, drive) {
  const env = Object.assign({}, process.env);
  if (drive) env.HARNESS_DRIVE = drive; else delete env.HARNESS_DRIVE;
  const out = execFileSync(process.execPath, [H, path.join(ROOT, 'games', p + '.html'), ''], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, env
  });
  return JSON.parse(out);
}

for (const p of list) {
  let r, d;
  try { r = runOne(p, probe); d = r.driveResult || {}; }
  catch (e) { console.log(p + '  探针失败 ' + e.message); continue; }
  const hooks = (d.hooks || []).filter((k) => !/^(__pumpRaf|__fakeDom|__kernel|__rs)$/.test(k));
  console.log(p.padEnd(10) + ' body ' + String(d.bodyLen).padEnd(6) + ' els ' + String(d.els).padEnd(5)
    + ' btn ' + String(d.btns).padEnd(3) + ' err ' + (r.runError ? 'Y' : 'N'));
  console.log('           hooks ' + (hooks.length ? hooks.join(',') : '（无）'));
  if (d.text) console.log('           首屏 ' + d.text.slice(0, 96));
}
