// 列出每页探针实际拿到的钩子，以及是否支持驱动
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GAMES = path.join(ROOT, 'games');
const H = path.join(__dirname, 'harness.js');

const targets = process.argv.slice(2);
const files = targets.length
  ? targets.map(t => t.endsWith('.html') ? t : t + '.html')
  : fs.readdirSync(GAMES).filter(f => f.endsWith('.html')).sort();

const PAGES = require('./pages.js');

for (const f of files) {
  const name = f.replace(/\.html$/, '');
  const cfg = PAGES[name];
  const qs = (cfg && cfg.qs) || '';
  let o;
  try {
    const out = execFileSync(process.execPath, [H, path.join(GAMES, f), qs], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024, timeout: 60000
    });
    const i = out.indexOf('{'), j = out.lastIndexOf('}');
    o = JSON.parse(out.slice(i, j + 1));
  } catch (e) {
    console.log(name.padEnd(14) + ' 探针失败: ' + e.message.split('\n')[0].slice(0, 60));
    continue;
  }
  const hooks = o.hooks || [];
  const au = o.audit || {};
  const pass = au.pass !== undefined ? au.pass : (Array.isArray(au.bad) ? au.total - au.bad.length : undefined);
  console.log(
    name.padEnd(14) +
    ('自检 ' + (au.total ? (pass === undefined ? '?' : pass) + '/' + au.total : '-')).padEnd(14) +
    ('钩子 ' + hooks.length).padEnd(8) +
    hooks.slice(0, 24).join(' ')
  );
}
