const fs = require('fs');
const p = 'games/_parts/wild-3.js';
let s = fs.readFileSync(p, 'utf8');

const OLD = `      const c = biomeMix(wx, wy);`;
const NEW = `      let c = biomeMix(wx, wy);
      // 营地半径内压成踩踏土色：营地不该出现别的生物群系的白雾色块
      const dc = Math.sqrt(wx * wx + wy * wy);
      if (dc < CAMP_R * 1.3) {
        let k = 1 - dc / (CAMP_R * 1.3);
        k = k * k * 0.62;
        c = [
          c[0] * (1 - k) + 116 * k,
          c[1] * (1 - k) + 99 * k,
          c[2] * (1 - k) + 70 * k
        ];
      }`;

if (!s.includes(OLD)) throw new Error('anchor missing');
s = s.replace(OLD, NEW);
fs.writeFileSync(p, s);

let g6 = fs.readFileSync('games/_parts/wild-6.js', 'utf8');
g6 = g6.replace("g.addColorStop(0, 'rgba(104,86,58,.50)');", "g.addColorStop(0, 'rgba(104,86,58,.28)');");
g6 = g6.replace("g.addColorStop(0.52, 'rgba(92,80,54,.28)');", "g.addColorStop(0.52, 'rgba(92,80,54,.15)');");
fs.writeFileSync('games/_parts/wild-6.js', g6);

console.log('campTint=' + (s.indexOf('踩踏土色') >= 0) + ' overlay=' + (g6.indexOf('rgba(104,86,58,.28)') >= 0));
