const fs = require('fs');
const p = 'games/_parts/wild-6.js';
let s = fs.readFileSync(p, 'utf8');

// 1) 渲染计数表：每帧清零，各绘制函数实际自增。读到的是「最后一帧真画了几次」
s = s.replace(
  "/* ---------------- 营地布景（纯绘制，不参与碰撞，不挡路） ---------------- */",
  `/* 渲染计数：本帧实际画了几顶帐篷/几段栅栏/几块石头。闸门读它，不读常量 */
const RS = { tent: 0, barrel: 0, stump: 0, fence: 0, stone: 0, road: 0, tentFx: 0 };
try { window.__rs = RS; } catch (e) { }

/* ---------------- 营地布景（纯绘制，不参与碰撞，不挡路） ---------------- */`
);

// 2) 各绘制点自增
s = s.replace('function drawTent(ctx, x, y, s, flip) {\n  ctx.save();',
  'function drawTent(ctx, x, y, s, flip) {\n  RS.tent++;\n  ctx.save();');
s = s.replace('function drawBarrel(ctx, x, y) {\n  ctx.fillStyle',
  'function drawBarrel(ctx, x, y) {\n  RS.barrel++;\n  ctx.fillStyle');
s = s.replace('function drawStump(ctx, x, y, r) {\n  ctx.fillStyle',
  'function drawStump(ctx, x, y, r) {\n  RS.stump++;\n  ctx.fillStyle');

// 土路：每次循环画一条
s = s.replace("    ctx.fillStyle = 'rgba(132,112,76,.26)';\n    ctx.fill();",
  "    ctx.fillStyle = 'rgba(132,112,76,.26)';\n    ctx.fill();\n    RS.road++;");

// 栅栏：每根桩算一段
s = s.replace("    ctx.fillStyle = '#6f5c3d';\n    ctx.beginPath(); ctx.ellipse(x, y - hh, 2.8, 1.9, 0, 0, TAU); ctx.fill();",
  "    ctx.fillStyle = '#6f5c3d';\n    ctx.beginPath(); ctx.ellipse(x, y - hh, 2.8, 1.9, 0, 0, TAU); ctx.fill();\n    RS.fence++;");

// 石圈
s = s.replace("    ctx.beginPath(); ctx.ellipse(rx, ry, 4.6, 3.2, a, 0, TAU); ctx.fill();",
  "    ctx.beginPath(); ctx.ellipse(rx, ry, 4.6, 3.2, a, 0, TAU); ctx.fill();\n    RS.stone++;");

// 3) render 开头清零
s = s.replace('function render(alpha) {\n  if (!cx2) return;',
  'function render(alpha) {\n  if (!cx2) return;\n  RS.tent = 0; RS.barrel = 0; RS.stump = 0; RS.fence = 0; RS.stone = 0; RS.road = 0; RS.tentFx = 0;');

fs.writeFileSync(p, s);

const ok = ['RS.tent++', 'RS.barrel++', 'RS.stump++', 'RS.fence++', 'RS.stone++', 'RS.road++'].every(function (k) { return s.indexOf(k) >= 0; });
console.log('counters=' + ok + ' reset=' + (s.indexOf('RS.tent = 0;') >= 0));
