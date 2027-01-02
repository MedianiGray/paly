// 全站闸门跑一遍：留结论行，也留每页九项明细（缺口清单与审计文档要按项看，不靠抄控制台）
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const PAGES = Object.keys(require('./pages.js')).filter((k) => !k.startsWith('_'));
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
  let sum = lines.filter((l) => /^契约 /.test(l))[0] || '(没有结论行)';
  let fails = lines.filter((l) => /\[FAIL\]/.test(l)).map((l) => l.replace(/^\s*\[FAIL\]\s*/, ''));
  // 首跑红先复核一次：稳定复现才算 FAIL，只复现一半的记 flaky（不稳定），台账里留名。
  // 既不拿偶发红冒充失败，也不拿重跑通过把不稳定盖掉。
  let flaky = false;
  if (fails.length) {
    let s2 = '';
    try {
      s2 = execFileSync(process.execPath, [path.join(__dirname, 'verify.js'), p, '--json'], {
        cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6
      });
    } catch (e) { s2 = String(e.stdout || ''); }
    const fails2 = s2.split(/\r?\n/).filter((l) => /\[FAIL\]/.test(l));
    if (!fails2.length) {
      flaky = true;
      console.log(p.padEnd(13) + '~ ' + (s2.split(/\r?\n/).filter((l) => /^契约 /.test(l))[0] || '') + '  ← 首跑红、复核绿，记不稳');
      fails = [];
      s = s2;
      code = 0;
      sum = s2.split(/\r?\n/).filter((l) => /^契约 /.test(l))[0] || sum;
    }
  }
  const na = (s.match(/\[N\/A\]/g) || []).length;
  let detail = null;
  const jl = lines.filter((l) => l.startsWith('@@JSON@@'))[0];
  if (jl) { try { detail = JSON.parse(jl.slice(8)); } catch (e) { detail = null; } }
  console.log(p.padEnd(13) + (code ? '✗ ' : '· ') + sum);
  if (fails.length) for (const f of fails) console.log('      ' + f);
  out.push({ page: p, code, sum, fails, na, detail, flaky });
}
const fs = require('fs');
fs.writeFileSync(path.join(__dirname, 'gate-all.json'), JSON.stringify(out, null, 1));
