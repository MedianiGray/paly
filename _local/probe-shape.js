// 逐页看 frame 计数器是否出数 + 自检 + 驱动可行性
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const targets = process.argv.slice(2);
const DRIVE = '(function(){var out={};function t(k,f){try{out[k]=f()}catch(e){out[k]="ERR:"+e.message}}'
  + 't("lv0",function(){return (__levels()||[]).length});'
  + 't("rite",function(){return typeof __rite==="string"?__rite:null});'
  + 't("geo",function(){return __geo?__geo():null});'
  + 't("j1",function(){return __jump(1)});'
  + 't("j12",function(){return __jump(12)});'
  + 't("rep",function(){return __report?__report():null});'
  + 't("fe",function(){__forceEnd();return __report?__report():null});'
  + 'return out;})()';

for (const t of targets) {
  const name = t.replace(/\.html$/, '');
  let o;
  try {
    const out = execFileSync(process.execPath, [H, path.join(ROOT, 'games', name + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE })
    });
    o = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch (e) {
    console.log(name.padEnd(12) + ' 探针崩: ' + e.message.split('\n')[0].slice(0, 70));
    continue;
  }
  const fr = o.frame || {};
  const au = o.audit || {};
  const dr = o.driveResult || {};
  const geo = dr.geo;
  console.log(
    name.padEnd(12) +
    ('calls ' + (fr.calls | 0)).padEnd(12) +
    ('colors ' + (fr.colors === undefined ? '-' : fr.colors)).padEnd(14) +
    ('cover ' + (fr.viewCover === undefined ? '-' : fr.viewCover)).padEnd(14) +
    ('out ' + (fr.outsideRatio === undefined ? '-' : fr.outsideRatio)).padEnd(12) +
    ('grad ' + (fr.gradients === undefined ? '-' : fr.gradients)).padEnd(9) +
    ('自检 ' + (au.total ? (au.total - (au.bad || []).length) + '/' + au.total : '-')).padEnd(13) +
    ('lv0 ' + dr.lv0).padEnd(7) + ('j1 ' + dr.j1).padEnd(5) + ('j12 ' + dr.j12).padEnd(7) +
    ('rite ' + JSON.stringify(dr.rite)).padEnd(16) +
    ('geo ' + (geo ? Object.keys(geo).length + '键' : 'null')).padEnd(10) +
    ('rep ' + (dr.rep ? Object.keys(dr.rep).join('/') : 'null')).padEnd(28) +
    ('err ' + (o.runError ? o.runError.msg.slice(0, 30) : 'none'))
  );
}
