// 帧来源统计：这一页的「一屏世界」证据，拍的是驱动后那一屏（after），
// 还是只能退回启动/唤醒那一帧（boot/wake）。前者能证明「玩起来是这样」，
// 后者只能证明「加载时画过一次」。两者不能混着当同一档证据用。
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');
const PAGES = require('./pages.js');

function run(cfg, drive) {
  const env = Object.assign({}, process.env);
  if (drive) env.HARNESS_DRIVE = drive; else delete env.HARNESS_DRIVE;
  const out = execFileSync(process.execPath,
    [H, path.join(ROOT, cfg.file), cfg.qs || '', ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024, env
    });
  return JSON.parse(out);
}

const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const list = names.length ? names : Object.keys(PAGES);
const tally = {};
for (const n of list) {
  const cfg = PAGES[n];
  if (!cfg) continue;
  let src = '?', calls = 0, colors = 0;
  try {
    const b = run(cfg, cfg.drive);
    src = b.frameSource || 'none';
    calls = (b.frame || {}).calls;
    colors = (b.frame || {}).colors;
  } catch (e) { src = 'err'; }
  const k = String(src).split(':')[0];
  tally[k] = (tally[k] || 0) + 1;
  console.log((n + '            ').slice(0, 12) + src + '  ' + calls + ' 次 / ' + colors + ' 色');
}
console.log('\n来源分布 ' + JSON.stringify(tally));
