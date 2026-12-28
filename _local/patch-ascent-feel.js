const fs = require('fs');
const p = 'games/ascent.html';
let s = fs.readFileSync(p, 'utf8');

const OLD = `  window.__feel = function () {
    if (G.mode !== 'run') window.__jump(0, 0);
    var y0 = G.st.y, n = 0, moved = false;
    keys.jump = 1;`;

const NEW = `  window.__feel = function () {
    if (G.mode !== 'run') window.__jump(0, 0);
    // 开场仪式期（G.riteT）内输入是被故意锁住的，先把它走完再测手感
    var rite = +(G.riteT || 0).toFixed(2), riteSteps = 0;
    while (G.riteT > 0 && riteSteps < 240) { update(1 / 120); riteSteps++; }
    var y0 = G.st.y, n = 0, moved = false;
    keys.jump = 1;`;

if (s.indexOf(OLD) < 0) throw new Error('feel anchor missing');
s = s.replace(OLD, NEW);

s = s.replace(
  "    return { steps: n, ms: +(n * 8.33).toFixed(1), moved: moved, dy: +(G.st.y - y0).toFixed(1) };",
  "    return { steps: n, ms: +(n * 8.33).toFixed(1), moved: moved, dy: +(G.st.y - y0).toFixed(1), rite: rite, riteSteps: riteSteps, onGround: !!(G.st && G.st.onGround) };"
);

fs.writeFileSync(p, s, 'utf8');
console.log('ok');
