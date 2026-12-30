// 打印关键接口的真实返回（截断）
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const DRIVE = '(function(){var o={};function t(k,f){try{o[k]=f()}catch(e){o[k]="ERR:"+e.message}}'
  + 't("levels",function(){return __levels()});'
  + 't("report0",function(){return __report?__report():null});'
  + 't("jump1",function(){return __jump(1)});'
  + 't("report1",function(){return __report?__report():null});'
  + 't("geo",function(){return __geo?__geo():null});'
  + 't("forceEnd",function(){return __forceEnd?__forceEnd():null});'
  + 't("reportEnd",function(){return __report?__report():null});'
  + 't("state",function(){return __state?__state():null});'
  + 'return o;})()';

for (const t of process.argv.slice(2)) {
  const name = t.replace(/\.html$/, '');
  let o;
  try {
    const out = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE })
    });
    o = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch (e) { console.log(name + ' 崩 ' + e.message.split('\n')[0]); continue; }
  const dr = o.driveResult || {};
  const s = (x, n) => JSON.stringify(x === undefined ? null : x).slice(0, n || 260);
  console.log('### ' + name);
  console.log('  levels : ' + s(dr.levels, 300));
  console.log('  report0: ' + s(dr.report0, 200));
  console.log('  report1: ' + s(dr.report1, 200));
  console.log('  reportE: ' + s(dr.reportEnd, 200));
  console.log('  state  : ' + s(dr.state, 220));
}
