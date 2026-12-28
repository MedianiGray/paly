const fs = require('fs');
const p = 'games/_parts/wild-6.js';
let s = fs.readFileSync(p, 'utf8');

const OLD = `  // 地表纹理：按 72 世界单位网格撒草，只画视口内的
  const step = 72;
  const gx0 = Math.floor(vx / step) - 1, gx1 = Math.floor((vx + vw) / step) + 1;
  const gy0 = Math.floor(vy / step) - 1, gy1 = Math.floor((vy + vh) / step) + 1;
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h = hash2(gx, gy, SEED + 1201);
      if (h > 0.42) continue;
      const wx = gx * step + hash2(gx, gy, 7) * step;
      const wy = gy * step + hash2(gx, gy, 13) * step;
      const bi = biomeIdxAt(wx, wy);
      const b = BIOMES[bi];
      ctx.globalAlpha = 0.18 + h * 0.24;
      ctx.strokeStyle = 'rgb(' + Math.round(b.rgb[0] * 1.25) + ',' + Math.round(b.rgb[1] * 1.25) + ',' + Math.round(b.rgb[2] * 1.2) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const sway = Math.sin(G.t * 1.6 + wx * 0.02) * 2.2;
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + sway, wy - 4 - h * 4);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;`;

const NEW = `  // 地表草簇：每格 3 根一丛。单根、过淡的草等于没有草
  const step = 58;
  const gx0 = Math.floor(vx / step) - 1, gx1 = Math.floor((vx + vw) / step) + 1;
  const gy0 = Math.floor(vy / step) - 1, gy1 = Math.floor((vy + vh) / step) + 1;
  const sway0 = Math.sin(G.t * 1.5) * 1.8;
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h = hash2(gx, gy, SEED + 1201);
      if (h > 0.66) continue;
      const baseX = gx * step + hash2(gx, gy, 7) * step;
      const baseY = gy * step + hash2(gx, gy, 13) * step;
      // 营地是踩秃的土场，草稀
      const inCamp = Math.hypot(baseX, baseY) < CAMP.r;
      if (inCamp && hash2(gx, gy, SEED + 77) < 0.78) continue;
      const bi = biomeIdxAt(baseX, baseY);
      const b = BIOMES[bi];
      const br = Math.min(255, Math.round(b.rgb[0] * 1.55 + 16));
      const bg = Math.min(255, Math.round(b.rgb[1] * 1.5 + 14));
      const bb = Math.min(255, Math.round(b.rgb[2] * 1.3 + 8));
      ctx.strokeStyle = 'rgb(' + br + ',' + bg + ',' + bb + ')';
      ctx.lineWidth = 1.35;
      const blades = 3 + Math.floor(hash2(gx, gy, 31) * 2);
      for (let k = 0; k < blades; k++) {
        const ox = (hash2(gx + k, gy, 41) - 0.5) * 12;
        const oy = (hash2(gx, gy + k, 43) - 0.5) * 9;
        const hh = 7 + hash2(gx + k, gy + k, 47) * 7;
        ctx.globalAlpha = 0.24 + hash2(gx, gy + k, 53) * 0.30;
        const sway = sway0 + Math.sin(G.t * 1.7 + baseX * 0.02 + k) * 2.4;
        ctx.beginPath();
        ctx.moveTo(baseX + ox, baseY + oy);
        ctx.quadraticCurveTo(baseX + ox + sway * 0.5, baseY + oy - hh * 0.6,
          baseX + ox + sway, baseY + oy - hh);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;`;

if (!s.includes(OLD)) throw new Error('grass block not found');
s = s.replace(OLD, NEW);
fs.writeFileSync(p, s);
console.log('grass ok blades, len=' + s.length);
