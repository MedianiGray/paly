// 受控反证：证明水位层的每一条判据「坏掉时会转红」。
//
// 为什么要有这一步：契约层可以靠 0 FAIL 说话，水位层不能。一条判据如果
// 「页面坏成什么样它都说通过」，那它不是证据，只是装饰。结构档（只证入口存在）
// 与量化档（只有数字没有对照）都有这个风险。
//
// 做法：在页面主世界里，只破坏这条判据赖以成立的那一件事（比如把画布绘制抹掉、
// 把关表复制成同一关、把自报里的归因字段删掉），其余全不动，然后拿同一条 probe
// 重新判一次。转红 = 这条判据确实看得见坏掉；照旧绿 = 它在自欺。
//
// 用法: node _local/cf.js [page...]        只做反证，写 _local/cf.json
//       node _local/cf.js --all            全站
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');
const PAGES = require('./pages.js');
const PROF = path.join(__dirname, 'profiles', 'game.js');
const PROF_DEMO = path.join(__dirname, 'profiles', 'demo.js');

// 与 verify.js 同一套哈希：反证结果只对同一版判据有效
const SELF_HASH = crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(__dirname, 'verify.js'))).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'harness.js'))).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'pages.js'))).update('\0')
  .update(fs.existsSync(PROF) ? fs.readFileSync(PROF) : '').update('\0')
  .update(fs.existsSync(PROF_DEMO) ? fs.readFileSync(PROF_DEMO) : '')
  .digest('hex').slice(0, 16);

// ---- 破坏脚本：每条只动一件事，其余全不碰 ----
// 一屏世界 / 表现与声音：把这一页的画布绘制全抹掉。
// 注意不能走 document.querySelectorAll：探针的假 DOM 里它是空数组，
// 遍历 0 个画布等于什么都没破坏（第一版就栽在这，world 47 页全绿）。
// 必须经 document.querySelector('canvas') 拿到桩元素，再取它那份 ctx。
const BLANK_CANVAS =
  '(function(){var c=document.querySelector("canvas");'
  + 'var x=c&&c.getContext&&c.getContext("2d");if(!x)return -1;var n=0;'
  + 'var ks=["fillRect","strokeRect","fill","stroke","drawImage","fillText","strokeText","beginPath","arc",'
  + '"moveTo","lineTo","closePath","rect","save","restore","setTransform","clearRect","createLinearGradient",'
  + '"createRadialGradient","createPattern","translate","rotate","scale","ellipse","quadraticCurveTo",'
  + '"bezierCurveTo","clip","roundRect","putImageData"];'
  + 'for(var k=0;k<ks.length;k++){try{if(typeof x[ks[k]]==="function"){x[ks[k]]=function(){};n++}}catch(e){}}'
  + 'return n})()';

const BRK = {
  // 一屏世界：把画布绘制全抹掉，这一屏就不该再被算作「画出了一个世界」
  world: BLANK_CANVAS,
  // 表现与声音：同一件事（没有绘制就没有色数与渐变）
  polish: BLANK_CANVAS,
  // 开场即入戏：把开局相位谎报成「已经在跑」，判据必须拒绝
  entry: '(function(){var P=window.__probe;if(typeof P!=="function")return "noProbe";'
    + 'window.__probe=function(){var o=(P()||{});o.mode="run";o.phase="run";o.state="run";return o};return 1})()',
  // 张力曲线：把关表复制成同一关，逐关参数就不再在变
  tension: '(function(){if(typeof __levels!=="function")return "noLevels";var L=__levels();'
    + 'if(!Array.isArray(L)||!L.length)return "empty";var one=L[0],out=[];'
    + 'for(var i=0;i<L.length;i++)out.push(Object.assign({},one));'
    + 'window.__levels=function(){return out};return out.length})()',
  // 系统深度：把提示、导出、回放、关表全抽空，深度就不该还剩三样
  depth: '(function(){var R=window.__report;if(typeof R==="function"){window.__report=function(){'
    + 'var o=R();if(o&&typeof o==="object"){o.tips=0;delete o.tipList}return o}}'
    + 'window.__md=function(){return ""};window.__json=function(){return {}};'
    + 'window.__export=function(){return ""};window.__replay=function(){return false};'
    + 'window.__levels=function(){return []};return 1})()',
  // 失败可读：把自报里的归因字段删掉，再判「读不读得出为什么没成」
  readable: '(function(){var R=window.__report;'
    + 'var KEYS=["rec","miss","deaths","topErr","heat","cause","why","bad","wrong","boom","errs","lives","left"];'
    + 'if(typeof R==="function"){window.__report=function(){var o=R();'
    + 'if(o&&typeof o==="object"){for(var i=0;i<KEYS.length;i++)delete o[KEYS[i]]}return o}}'
    + 'var P=window.__probe;if(typeof P==="function"){window.__probe=function(){var o=P()||{};'
    + 'if(o&&typeof o==="object"){for(var j=0;j<KEYS.length;j++)delete o[KEYS[j]]}return o}}'
    + 'return 1})()',
  // 结算完整：把一键通关废掉，结算就不该还能报出「已完成 = 总数」
  settle: '(function(){if(typeof __forceEnd!=="function")return "noForceEnd";'
    + 'window.__forceEnd=function(){return false};return 1})()',
  // 独立外壳：把覆盖层的关闭弄坏，判据必须拒绝「关完不留死路」
  shell: '(function(){if(typeof __close!=="function")return "noClose";'
    + 'window.__close=function(){return false};return 1})()'
};

const BRK_DEMO = {
  // 演示档的张力曲线量的是「第 1 步 / 第 2 步 / 末态」三处不同；
  // 把状态读数钉成常量，这三处就必然相同
  tension: '(function(){var C={mode:"x",k:1};window.__probe=function(){return C};return 1})()',
  // 演示档的深度量的是「状态字段数 + 页面自检断言数」；两样都抽掉
  depth: '(function(){window.__probe=function(){return {}};'
    + 'window.__audit=function(){return {total:0}};return 1})()',
  // 演示档的外壳量的是「到终态还能跳回第 1 步」；把跳关废掉
  shell: '(function(){window.__jump=function(){return false};return 1})()'
};

const HOOK_OF = {
  entry: '__probe', depth: '__md', tension: '__levels',
  readable: '__report', settle: '__forceEnd', shell: '__close'
};

function run(flags, drive, qs, cfg) {  const env = Object.assign({}, process.env);
  if (drive) env.HARNESS_DRIVE = drive; else delete env.HARNESS_DRIVE;
  const args = [H, path.join(ROOT, cfg.file), qs !== undefined ? qs : (cfg.qs || '')].concat(flags || []);
  const out = execFileSync(process.execPath, args, {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024, env
  });
  return JSON.parse(out);
}

const argv = process.argv.slice(2);
const all = argv.includes('--all');
const names = all ? Object.keys(PAGES) : argv.filter((a) => !a.startsWith('--'));
if (!names.length) {
  console.log('用法: node _local/cf.js [--all] [page...]');
  process.exit(2);
}

const outFile = path.join(__dirname, 'cf.json');
let store = { hash: SELF_HASH, pages: {} };
if (fs.existsSync(outFile)) {
  try {
    const old = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    if (old.hash === SELF_HASH) store = old;   // 判据没变就增量更新
  } catch (e) { }
}
store.hash = SELF_HASH;

const rows = [];
for (const name of names) {
  const cfg = PAGES[name];
  if (!cfg) { rows.push({ page: name, key: '-', verdict: 'err', why: '未登记' }); continue; }
  const W = cfg.water || {};
  const isDemo = cfg.genre === 'demo';
  const rec = store.pages[name] = store.pages[name] || {};
  for (const key of Object.keys(BRK)) {
    const w = W[key];
    if (!w || typeof w.probe !== 'function' || w.strength === 'manual') continue;
    if (w.strength === 'proven') { rec[key] = rec[key] || 'n/a(已证)'; continue; }
    // 演示档的判据不是同一套量法，破坏要用它自己的那套
    const brk = (isDemo && BRK_DEMO[key]) ? BRK_DEMO[key] : BRK[key];
    if (!brk) continue;
    let base = null;
    try { base = run([], 'window.__cfv=(' + brk + ');' + cfg.drive, cfg.qs, cfg); }
    catch (e) { rec[key] = 'err'; rows.push({ page: name, key, verdict: 'err', why: e.message.slice(0, 60) }); continue; }
    let ok = null, na = false;
    try { const r = w.probe(base, cfg); if (r === null) na = true; else ok = !!r; }
    catch (e) { ok = null; }
    if (na) { rec[key] = 'na'; rows.push({ page: name, key, verdict: 'na', why: '破坏后判据记体裁不适，无法反证' }); continue; }
    // 破坏脚本自己没打成（页面上根本没有那个钩子）：这不是「判据自欺」，
    // 是「这一条反证对这类页做不了」，必须单列，不能混进绿里
    const dr = base && base.cfv;
    if (typeof dr === 'string' && /^no[A-Z]/.test(dr)) {
      rec[key] = 'na(不可及)';
      rows.push({ page: name, key, verdict: 'na', why: '破坏不可及：本页没有该钩子（' + dr + '），这条反证对它做不了' });
      continue;
    }
    if (ok === false) { rec[key] = 'red'; rows.push({ page: name, key, verdict: 'red', why: '破坏后转红，判据看得见坏掉' }); }
    else {
      // 照样绿要分三种：破坏打不中（真机实测这类独立证据抹不掉）、
      // 钩子被写成两份（页面既 const 声明又挂 window，破坏只能改 window 那份）、判据自欺
      const lv = (cfg && cfg.live) || null;
      let why = '破坏后照样绿，这条判据在自欺';
      if (key === 'polish' && lv && lv.colors >= 10) why = '绿：真机实测 ' + lv.colors + ' 色为独立证据，破坏抹不掉（非判据自欺）';
      else {
        const hookName = HOOK_OF[key];
        if (hookName) {
          let split = null;
          try {
            const probe = run([], 'window.__cfv=(function(){if(typeof ' + hookName + '!=="function")return "none";'
              + 'return window.' + hookName + '===' + hookName + '?"same":"split"})()', cfg.qs, cfg);
            split = probe.cfv;
          } catch (e) { }
          if (split === 'split') why = '绿：页面把 ' + hookName + ' 同时写成 const 与 window，破坏只改得到 window 那份（钩子双份，反证不可及）';
          else if (split === 'none') why = '绿：本页没有 ' + hookName + '（破坏不可及）';
        }
      }
      rec[key] = 'green';
      rows.push({ page: name, key, verdict: 'green', why });
    }
  }
  process.stderr.write('.');
}
fs.writeFileSync(outFile, JSON.stringify(store, null, 1));

const by = { red: [], green: [], err: [], na: [] };
for (const r of rows) by[r.verdict].push(r);
console.log('\n反证 ' + rows.length + ' 条：转红 ' + by.red.length + ' · 照样绿 ' + by.green.length
  + ' · 记不适 ' + by.na.length + ' · 出错 ' + by.err.length + '  → ' + path.relative(ROOT, outFile));
if (by.green.length) {
  console.log('\n[WARN] 破坏之后判据照样绿（这些项不能升格为已证，或者判据本身要看一眼）：');
  for (const r of by.green) console.log('  ' + r.page + ' · ' + r.key);
}
if (by.err.length) {
  console.log('\n出错：');
  for (const r of by.err) console.log('  ' + r.page + ' · ' + r.key + ' — ' + r.why);
}
