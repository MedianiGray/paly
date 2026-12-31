// 全站闸门跑一遍：留结论行，也留每页九项明细（缺口清单与审计文档要按项看，不靠抄控制台）
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const PAGES = Object.keys(require('./pages.js'));
const only = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const list = only.length ? only : PAGES;
const out = [];
for (const p of list) {
  let s = '';
  let code = 0;
  try {
    s = execFileSync(process.execPath, [path.join(__dirname, 'verify.js'), p, '--json'], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6
    });
  } catch (e) {
    code = e.status || 1;
    s = String(e.stdout || '');
  }
  const lines = s.split(/\r?\n/);
  const sum = lines.filter((l) => /^契约 /.test(l))[0] || '(没有结论行)';
  const fails = lines.filter((l) => /\[FAIL\]/.test(l)).map((l) => l.replace(/^\s*\[FAIL\]\s*/, ''));
  const na = (s.match(/\[N\/A\]/g) || []).length;
  let detail = null;
  const jl = lines.filter((l) => l.startsWith('@@JSON@@'))[0];
  if (jl) { try { detail = JSON.parse(jl.slice(8)); } catch (e) { detail = null; } }
  console.log(p.padEnd(13) + (code ? '✗ ' : '· ') + sum);
  if (fails.length) for (const f of fails) console.log('      ' + f);
  out.push({ page: p, code, sum, fails, na, detail });
}
const fs = require('fs');
fs.writeFileSync(path.join(__dirname, 'gate-all.json'), JSON.stringify(out, null, 1));
