// 探路：对「知识演示」型页面，看它们共同的入口（__probe/__jump/__forceEnd）到底能返回什么，
// 以及 DOM 里哪些容器是可读的。判据要按实测能力定，不能拍脑袋。
// 用法: node _local/demo-probe.js [page...]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const DEMO = ['btree', 'bytecode', 'cli', 'delay', 'dsh', 'eventloop', 'frames', 'gc', 'gesture',
  'gezi', 'git', 'hooks', 'incparse', 'invert', 'jupyter', 'layout', 'lru', 'merge', 'nginx',
  'orbit', 'ownership', 'parallax', 'pg', 'raster', 'react', 'redis', 'sched', 'scrcpy', 'ssl', 'vim'];

const pages = process.argv.slice(2).length ? process.argv.slice(2) : DEMO;

const DRIVE = `(function(){
var o={},e=[];
function t(k,f){try{o[k]=f()}catch(x){e.push(k+": "+((x&&x.message)||x))}}
function S(){try{return (typeof __probe==="function")?__probe():((typeof __state==="function")?__state():null)}catch(x){return "err:"+x.message}}
t("probe0",S);
t("jump1",function(){return (typeof __jump==="function")?__jump(1):null});
t("pump",function(){return (typeof __pumpRaf==="function")?__pumpRaf(3):null});
t("probe1",S);
t("jump2",function(){return (typeof __jump==="function")?__jump(2):null});
t("pump2",function(){return (typeof __pumpRaf==="function")?__pumpRaf(2):null});
t("probe2",S);
t("jumpEnd",function(){var n=(typeof __levels==="function")?__levels():null;return Array.isArray(n)?n.length:null});
t("forceEnd",function(){if(typeof __forceEnd!=="function")return null;__forceEnd();return true});
t("pump3",function(){return (typeof __pumpRaf==="function")?__pumpRaf(2):null});
t("probeEnd",S);
t("txt",function(){
  var ids=["lede","hud","judge","log","status","msg","out","panel","footAssert","codex","runs"];
  var r={};
  for(var i=0;i<ids.length;i++){var el=document.getElementById(ids[i]);if(el)r[ids[i]]=String(el.textContent||"").length}
  return r;
});
t("links",function(){return document.querySelectorAll("a[href]").length});
o.errs=e;return o;})()`;

for (const p of pages) {
  let r;
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, 'harness.js'), path.join(ROOT, 'games', p + '.html'), ''], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, timeout: 90000,
      env: Object.assign({}, process.env, { HARNESS_DRIVE: DRIVE }),
    });
    r = JSON.parse(out);
  } catch (e) {
    console.log(p.padEnd(11) + ' 失败 ' + String(e.message).split('\n')[0].slice(0, 80));
    continue;
  }
  const d = r.driveResult || {};
  const j = (x) => { try { return JSON.stringify(x).slice(0, 70); } catch (e) { return 'circ'; } };
  console.log(p.padEnd(11)
    + 'audit ' + (r.audit ? (r.audit.total - (r.audit.bad || 0)) + '/' + r.audit.total : '-').padEnd(9)
    + '帧' + (r.frame ? (r.frame.calls + 'c/' + r.frame.colors + '色') : '-').padEnd(11)
    + ' levels ' + (d.jumpEnd == null ? '-' : d.jumpEnd).toString().padEnd(4)
    + ' j1=' + j(d.probe1).padEnd(24)
    + ' j2变' + (j(d.probe1) !== j(d.probe2) ? 'Y' : 'N')
    + ' 终' + (d.probeEnd == null ? '-' : 'Y')
    + ' txt' + j(d.txt)
    + (d.errs && d.errs.length ? ('  err:' + d.errs.slice(0, 2).join(';').slice(0, 60)) : ''));
}
