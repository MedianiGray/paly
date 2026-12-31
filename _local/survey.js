// 全站体检：把 games/*.html 逐页丢进无头探针，收「能不能跑、有没有总线、有哪些钩子、这一帧画了什么」。
// 它不判好坏，只产出事实——判定交给 verify.js 的契约层/水位层。
// 用法: node _local/survey.js [--only a,b] [--timeout ms]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');
const argv = process.argv.slice(2);
const onlyArg = argv.indexOf('--only');
const only = onlyArg >= 0 ? argv[onlyArg + 1].split(',').map(s => s.trim()).filter(Boolean) : null;
const toArg = argv.indexOf('--timeout');
const TIMEOUT = toArg >= 0 ? (+argv[toArg + 1] || 60000) : 60000;

const files = fs.readdirSync(path.join(ROOT, 'games'))
  .filter(f => /\.html$/i.test(f))
  .sort()
  .filter(f => !only || only.includes(f.replace(/\.html$/i, '')));

const out = [];
for (const f of files) {
  const name = f.replace(/\.html$/i, '');
  const row = { name, file: 'games/' + f };
  const html = fs.readFileSync(path.join(ROOT, 'games', f), 'utf8');
  row.bytes = Buffer.byteLength(html);
  row.kernel = /\.\.\/assets\/kernel\.js/.test(html);
  row.codeSignal = {
    audit: /window\.__audit\s*=/.test(html),
    draw: /window\.__draw\s*=/.test(html),
    tick: /window\.__tick\s*=/.test(html),
    report: /window\.__report\s*=/.test(html),
    ov: /window\.__ov\s*=/.test(html),
    close: /window\.__close\s*=/.test(html),
    act: /window\.__act\s*=/.test(html),
    levels: /window\.__levels\s*=/.test(html),
    md: /window\.__md\s*=/.test(html),
    state: /window\.__state\s*=/.test(html),
  };
  let r = null;
  const t0 = Date.now();
  try {
    const stdout = execFileSync(process.execPath, [H, path.join(ROOT, 'games', f), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024, timeout: TIMEOUT,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: '' }),
    });
    r = JSON.parse(stdout);
  } catch (e) {
    row.error = String((e && e.message) || e).split('\n')[0];
  }
  row.ms = Date.now() - t0;
  if (r) {
    row.runError = r.runError || null;
    row.hooks = r.hooks || [];
    row.frame = r.frame ? { calls: r.frame.calls, colors: r.frame.colors, gradients: r.frame.gradients, bad: r.frame.badRects } : null;
    row.audit = r.audit ? { total: r.audit.total, bad: Array.isArray(r.audit.bad) ? r.audit.bad.length : null } : null;
    row.auditText = r.auditResult ? String(r.auditResult).slice(0, 200) : null;
    row.external = r.externalScripts || [];
    row.storeKeys = (r.storeKeys || []).length;
  }
  out.push(row);
  const tag = row.error ? 'ERR ' : (row.runError ? 'RUNERR ' : 'ok  ');
  console.log(tag + name.padEnd(12) + (row.audit ? ('audit ' + (row.audit.total - (row.audit.bad || 0)) + '/' + row.audit.total) : 'audit -') +
    ' | 钩子 ' + (row.hooks || []).length + (row.frame ? (' | 帧 ' + row.frame.calls + '次/' + row.frame.colors + '色') : ' | 帧 -') +
    ' | 总线 ' + (row.kernel ? 'Y' : '-') + ' | ' + row.ms + 'ms' + (row.error ? (' | ' + row.error) : ''));
}
fs.writeFileSync(path.join(__dirname, 'survey.json'), JSON.stringify(out, null, 1));
console.log('\n落盘: _local/survey.json  共 ' + out.length + ' 页');
