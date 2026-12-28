const fs = require('fs');

let g6 = fs.readFileSync('games/_parts/wild-6.js', 'utf8');

// RS 增加 prop / flag
g6 = g6.replace(
  "const RS = { tent: 0, barrel: 0, stump: 0, fence: 0, stone: 0, road: 0, tentFx: 0 };",
  "const RS = { tent: 0, barrel: 0, stump: 0, fence: 0, stone: 0, road: 0, tentFx: 0, prop: 0, flag: 0 };"
);
g6 = g6.replace(
  "  RS.tent = 0; RS.barrel = 0; RS.stump = 0; RS.fence = 0; RS.stone = 0; RS.road = 0; RS.tentFx = 0;",
  "  RS.tent = 0; RS.barrel = 0; RS.stump = 0; RS.fence = 0; RS.stone = 0; RS.road = 0; RS.tentFx = 0; RS.prop = 0; RS.flag = 0;"
);
// 物件计数
g6 = g6.replace("function drawProp(ctx, p) {\n  const x = p.x", "function drawProp(ctx, p) {\n  RS.prop++;\n  const x = p.x");
// 旗
g6 = g6.replace("  // 旗杆\n  const fx = -74, fy = -132;", "  // 旗杆\n  RS.flag++;\n  const fx = -74, fy = -132;");

fs.writeFileSync('games/_parts/wild-6.js', g6);

let g8 = fs.readFileSync('games/_parts/wild-8.js', 'utf8');
const ANCHOR = "/* 独立外壳：";
const NEW = `/* 一屏世界：本帧真画出来的东西有几类 */
window.__scene = () => {
  const list = [
    RS.tent > 0, RS.fence > 0, RS.stone > 0, RS.road > 0, RS.barrel > 0,
    RS.stump > 0, RS.prop > 0, RS.flag > 0, CAMP.npcs.length > 0,
    G.foes.filter((f) => !f.dead).length > 0
  ];
  return {
    kinds: list.filter(Boolean).length,
    tent: RS.tent, fence: RS.fence, stone: RS.stone, road: RS.road,
    barrel: RS.barrel, stump: RS.stump, prop: RS.prop, flag: RS.flag,
    npcs: CAMP.npcs.length
  };
};
/* 开场即入戏：开局第一帧就该说清「这是哪一章、要注意什么」；
   还没开始时按键不能把人推出去 */
window.__entryAll = () => {
  resetRun();
  const b = G.banner;
  const shown = !!(b && b.text);
  const p = G.player, x0 = p.x, y0 = p.y;
  const keep = G.mode;
  G.mode = 'ready';
  K.Input.press('left');
  for (let i = 0; i < 90; i++) K.Clock.tick(K.Clock.step, true);
  K.Input.release('left');
  const moved = Math.hypot(p.x - x0, p.y - y0);
  G.mode = keep;
  return {
    shown: shown, text: b ? b.text : '', sub: b ? b.sub : '',
    moved: +moved.toFixed(2), locked: moved < 0.5
  };
};
`;
if (g8.indexOf(ANCHOR) < 0) throw new Error('shell anchor missing');
g8 = g8.replace(ANCHOR, NEW + ANCHOR);
fs.writeFileSync('games/_parts/wild-8.js', g8);

console.log('prop=' + (g6.indexOf('RS.prop++') >= 0) +
  ' flag=' + (g6.indexOf('RS.flag++') >= 0) +
  ' scene=' + (g8.indexOf('window.__scene') >= 0) +
  ' entry=' + (g8.indexOf('window.__entryAll') >= 0));
