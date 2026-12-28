// 全站体检：47 页逐页过探针，只报客观事实，不编阈值
//   跑崩 / 死链 / 无自检 / 画面近乎空白 / 是否已纳入闸门
// 这是「纳入闸门」的前置筛查，不是水位判定
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const GAMES = path.join(ROOT, 'games');
const H = path.join(__dirname, 'harness.js');
const PAGES = require('./pages.js');

const files = fs.readdirSync(GAMES).filter(f => f.endsWith('.html')).sort();

function run(file) {
  try {
    const out = execFileSync(process.execPath, [H, path.join(GAMES, file), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024, timeout: 60000
    });
    const i = out.indexOf('{'), j = out.lastIndexOf('}');
    if (i < 0 || j < 0) return { parseFail: '无 JSON' };
    return JSON.parse(out.slice(i, j + 1));
  } catch (e) {
    return { parseFail: e.message.split('\n')[0].slice(0, 120) };
  }
}

// 外链是否解析到磁盘上的真实文件
function resolveExt(pageFile, src) {
  const clean = src.split('?')[0];
  const p = path.resolve(path.dirname(path.join(GAMES, pageFile)), clean);
  return { src, path: p, exists: fs.existsSync(p) };
}

const rows = [];
for (const f of files) {
  const name = f.replace(/\.html$/, '');
  const r = run(f);
  const srcHtml = fs.readFileSync(path.join(GAMES, f), 'utf8');
  const ext = (r.externalScripts || []).map(s => resolveExt(f, s));
  const dead = ext.filter(e => !e.exists);
  const fr = r.frame || {};
  const au = r.audit || r.auditResult || null;

  // audit 字段名各页不统一：有的给 pass，有的只给 total+bad[]
  let auditTxt = '-', auditOk = null;
  if (au && au.total) {
    const pass = au.pass !== undefined ? au.pass
      : (Array.isArray(au.bad) ? au.total - au.bad.length : (au.ok ? au.total : undefined));
    if (pass !== undefined) { auditTxt = pass + '/' + au.total; auditOk = pass === au.total; }
    else auditTxt = '?/' + au.total;
  }
  // 帧计数器只在探针已适配的页有效（calls>0）；否则一律 N/A，不冒充 0
  const frameValid = fr.calls > 0;

  const flags = [];
  if (r.parseFail) flags.push('探针失败');
  if (r.runError) flags.push('运行报错: ' + r.runError.msg.slice(0, 46));
  if (dead.length) flags.push('死链×' + dead.length);
  if (!au) flags.push('无自检');
  else if (auditOk === false) flags.push('自检不全 ' + auditTxt);
  if (frameValid) {
    if (fr.colors < 4) flags.push('色彩寡淡 ' + fr.colors);
    if (fr.viewCover < 0.5) flags.push('覆盖低 ' + fr.viewCover);
    if (fr.badRects) flags.push('NaN×' + fr.badRects);
  }

  rows.push({
    name,
    inGate: !!PAGES[name],
    pix: /__pix/.test(srcHtml),
    bytes: Buffer.byteLength(srcHtml, 'utf8'),
    frameValid,
    colors: fr.colors || 0,
    cover: fr.viewCover,
    outside: fr.outsideRatio,
    audit: auditTxt,
    auditOk,
    ext: ext.length,
    dead: dead.map(d => d.src),
    flags,
  });
}

// ---------- 输出 ----------
const pad = (s, n) => String(s === undefined || s === null ? '-' : s).padEnd(n);
console.log('==== paly 全站体检 ====\n');
console.log('页 ' + rows.length +
  '  |  已纳入闸门 ' + rows.filter(r => r.inGate).length +
  '  |  带 __pix ' + rows.filter(r => r.pix).length +
  '  |  帧计数器可用 ' + rows.filter(r => r.frameValid).length);
console.log('');

console.log(pad('页', 14) + pad('闸', 4) + pad('自检', 9) + pad('帧', 5) + pad('外链', 5) + '问题');
console.log('-'.repeat(96));
for (const r of rows) {
  console.log(
    pad(r.name, 14) + pad(r.inGate ? 'Y' : '-', 4) + pad(r.audit, 9) +
    pad(r.frameValid ? r.colors : 'N/A', 5) + pad(r.ext || '-', 5) +
    (r.flags.length ? r.flags.join(' / ') : 'ok')
  );
}

const bad = rows.filter(r => r.flags.length);
const dead = rows.filter(r => r.dead.length);
const noFrame = rows.filter(r => !r.frameValid);
console.log('\n---- 汇总 ----');
console.log('无问题          ' + (rows.length - bad.length) + '/' + rows.length);
console.log('有问题          ' + bad.length);
console.log('  运行报错      ' + rows.filter(r => r.flags.some(x => x.startsWith('运行报错'))).length);
console.log('  无自检        ' + rows.filter(r => r.flags.includes('无自检')).length);
console.log('  自检不全      ' + rows.filter(r => r.flags.some(x => x.startsWith('自检不全'))).length);
console.log('  死链          ' + dead.length);
console.log('');
console.log('【探针局限，不计为缺陷】');
console.log('  帧计数器未采到  ' + noFrame.length + '/' + rows.length +
  '（这些页的 colors/cover 一律记 N/A，不当 0 用）');
console.log('');
console.log('【死链明细】');
if (!dead.length) console.log('  无——' + rows.filter(r => r.ext > 0).length + ' 页共 ' +
  rows.reduce((a, r) => a + r.ext, 0) + ' 处外链，全部解析到磁盘真实文件');

const out = path.join(__dirname, 'screen-all.json');
fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), rows }, null, 2), 'utf8');
console.log('\n已写 ' + out);
