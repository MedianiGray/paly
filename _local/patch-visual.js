const fs = require('fs');

// A. 地面整体提亮：色场乘 1.12，并抬高一点下限，避免暗部糊成一块
let g3 = fs.readFileSync('games/_parts/wild-3.js', 'utf8');
g3 = g3.replace(
  "      const shade = 1 + n * 0.30 + n2;",
  "      const shade = (1 + n * 0.30 + n2) * 1.12;"
);
g3 = g3.replace(
  `      d[i] = clamp(c[0] * shade, 0, 255);
      d[i + 1] = clamp(c[1] * shade, 0, 255);
      d[i + 2] = clamp(c[2] * shade, 0, 255);`,
  `      d[i] = clamp(c[0] * shade + 6, 0, 255);
      d[i + 1] = clamp(c[1] * shade + 7, 0, 255);
      d[i + 2] = clamp(c[2] * shade + 4, 0, 255);`
);
fs.writeFileSync('games/_parts/wild-3.js', g3);

// B/C/D. 暗角减弱、栅栏加密加横杆、帐篷提亮
let g6 = fs.readFileSync('games/_parts/wild-6.js', 'utf8');
g6 = g6.replace("vg.addColorStop(1, 'rgba(0,0,0,.55)');", "vg.addColorStop(1, 'rgba(0,0,0,.42)');");

g6 = g6.replace(
  `  const FR = 536;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * TAU;`,
  `  const FR = 536;
  const FN = 64;
  for (let i = 0; i < FN; i++) {
    const a = i / FN * TAU;`
);

// 栅栏：每根桩之后补一道横杆连到下一根（缺口不连）
g6 = g6.replace(
  `    ctx.fillStyle = '#6f5c3d';
    ctx.beginPath(); ctx.ellipse(x, y - hh, 2.8, 1.9, 0, 0, TAU); ctx.fill();
  }`,
  `    ctx.fillStyle = '#6f5c3d';
    ctx.beginPath(); ctx.ellipse(x, y - hh, 2.8, 1.9, 0, 0, TAU); ctx.fill();

    // 横杆：连到下一根桩，缺口处断开，栅栏才成墙
    const a2 = (i + 1) / FN * TAU;
    let gap2 = false;
    for (const gt of GATES) {
      const ga = Math.atan2(gt.y, gt.x);
      const dd = Math.abs((((a2 - ga) % TAU) + TAU + Math.PI) % TAU - Math.PI);
      if (dd < 0.30) { gap2 = true; break; }
    }
    if (!gap2) {
      const x2 = c.x + Math.cos(a2) * FR, y2 = c.y + Math.sin(a2) * FR;
      const hh2 = 15 + hash2(i + 1, 5, SEED) * 9;
      ctx.strokeStyle = 'rgba(74,60,40,.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x, y - hh * 0.62); ctx.lineTo(x2, y2 - hh2 * 0.62); ctx.stroke();
      ctx.strokeStyle = 'rgba(58,46,30,.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x, y - hh * 0.24); ctx.lineTo(x2, y2 - hh2 * 0.24); ctx.stroke();
    }
  }`
);

// 帐篷提亮
g6 = g6.replace("ctx.fillStyle = '#4a4034'; ctx.fill();", "ctx.fillStyle = '#585040'; ctx.fill();");
g6 = g6.replace("ctx.fillStyle = 'rgba(206,182,132,.15)'; ctx.fill();", "ctx.fillStyle = 'rgba(214,192,142,.24)'; ctx.fill();");

fs.writeFileSync('games/_parts/wild-6.js', g6);

console.log('lift=' + (g3.indexOf('* 1.12;') >= 0) +
  ' vig=' + (g6.indexOf('rgba(0,0,0,.42)') >= 0) +
  ' fence64=' + (g6.indexOf('const FN = 64') >= 0) +
  ' rails=' + (g6.indexOf('栅栏才成墙') >= 0) +
  ' tent=' + (g6.indexOf("'#585040'") >= 0));
