/* ===== 原野 · 渲染 ========================================================= */

let cv = null, cx2 = null, DPR = 1;
const view = { x: 0, y: 0, w: W, h: H };

function initCanvas() {
  cv = $('cv');
  cx2 = cv.getContext('2d', { alpha: false });
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
}
function resizeCanvas() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  cv.style.aspectRatio = W + '/' + H;
  cx2.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx2.imageSmoothingEnabled = true;
}

function worldToScreen(wx, wy) {
  return {
    x: (wx - view.x) / view.w * W,
    y: (wy - view.y) / view.h * H
  };
}
function screenToWorld(sx, sy) {
  return {
    x: view.x + sx / W * view.w,
    y: view.y + sy / H * view.h
  };
}

function updateCamera(dt) {
  const p = G.player;
  if (!p) return;
  const tx = p.x, ty = p.y;
  const k = 1 - Math.pow(0.0016, dt);
  G.cam.x = lerp(G.cam.x, tx, k);
  G.cam.y = lerp(G.cam.y, ty, k);
  const z = 1 + Math.min(0.08, Math.hypot(p.vx, p.vy) / 2600);
  G.cam.zoom = lerp(G.cam.zoom, z, 1 - Math.pow(0.02, dt));
  view.w = W / G.cam.zoom;
  view.h = H / G.cam.zoom;
  view.x = G.cam.x - view.w / 2;
  view.y = G.cam.y - view.h / 2;
}

/* ---------------- 地面 ---------------- */
function drawGround(ctx) {
  const vx = view.x, vy = view.y, vw = view.w, vh = view.h;
  if (!GB) return;
  const sx = (vx + HALF) / WORLD * GBW;
  const sy = (vy + HALF) / WORLD * GBH;
  const sw = vw / WORLD * GBW;
  const sh = vh / WORLD * GBH;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(GB, sx, sy, sw, sh, vx, vy, vw, vh);

  // 地表纹理：按 72 世界单位网格撒草，只画视口内的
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
  ctx.globalAlpha = 1;
}

/* ---------------- 物件 ---------------- */
function drawProps(ctx) {
  const pad = 90;
  const arr = propsNear(G.cam.x, G.cam.y, Math.max(view.w, view.h) * 0.62 + pad);
  for (const p of arr) {
    if (p.x < view.x - pad || p.x > view.x + view.w + pad) continue;
    if (p.y < view.y - pad || p.y > view.y + view.h + pad) continue;
    drawProp(ctx, p);
  }
}

function drawProp(ctx, p) {
  const x = p.x, y = p.y, v = p.v;
  // 影子
  ctx.fillStyle = 'rgba(0,0,0,.24)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, p.r * 0.85, p.r * 0.42, 0, 0, TAU);
  ctx.fill();

  if (p.type === 'tree') {
    const h = 26 + v * 16;
    ctx.fillStyle = '#3a2c1e';
    ctx.fillRect(x - 2.5, y - 8, 5, 10);
    const g1 = '#22461f', g2 = '#2f5c28', g3 = '#3d7532';
    ctx.fillStyle = g1;
    ctx.beginPath(); ctx.arc(x, y - h * 0.62, p.r * 0.98, 0, TAU); ctx.fill();
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.arc(x - p.r * 0.26, y - h * 0.72, p.r * 0.72, 0, TAU); ctx.fill();
    ctx.fillStyle = g3;
    ctx.beginPath(); ctx.arc(x + p.r * 0.22, y - h * 0.84, p.r * 0.5, 0, TAU); ctx.fill();
  } else if (p.type === 'pine') {
    ctx.fillStyle = '#1f3b28';
    for (let i = 0; i < 3; i++) {
      const w = p.r * (1 - i * 0.22);
      const yy = y - 6 - i * (p.r * 0.72);
      ctx.beginPath();
      ctx.moveTo(x, yy - p.r * 0.9);
      ctx.lineTo(x - w, yy + 2);
      ctx.lineTo(x + w, yy + 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (p.type === 'rock') {
    ctx.fillStyle = '#6a675e';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + v;
      const rr = p.r * (0.78 + ((i * 37 + v * 100) % 10) / 34);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.72;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.beginPath(); ctx.ellipse(x - p.r * 0.2, y - p.r * 0.28, p.r * 0.42, p.r * 0.2, -0.3, 0, TAU); ctx.fill();
  } else if (p.type === 'pillar') {
    ctx.fillStyle = '#7d7566';
    ctx.fillRect(x - p.r * 0.42, y - p.r * 2.1, p.r * 0.84, p.r * 2.1);
    ctx.fillStyle = '#a8a091';
    ctx.fillRect(x - p.r * 0.42, y - p.r * 2.1, p.r * 0.3, p.r * 2.1);
    ctx.strokeStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.moveTo(x - p.r * 0.2, y - p.r * 1.6); ctx.lineTo(x + p.r * 0.1, y - p.r * 0.8); ctx.stroke();
  } else if (p.type === 'stump') {
    ctx.fillStyle = '#4a3a28';
    ctx.fillRect(x - p.r * 0.5, y - p.r * 0.9, p.r, p.r * 0.9);
    ctx.fillStyle = '#6b5539';
    ctx.beginPath(); ctx.ellipse(x, y - p.r * 0.9, p.r * 0.5, p.r * 0.24, 0, 0, TAU); ctx.fill();
  } else if (p.type === 'pool') {
    ctx.fillStyle = 'rgba(40,58,48,.72)';
    ctx.beginPath(); ctx.ellipse(x, y, p.r, p.r * 0.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(150,200,190,.18)';
    ctx.lineWidth = 1;
    const ph = Math.sin(G.t * 1.1 + v * 6) * 3;
    ctx.beginPath(); ctx.ellipse(x + ph, y, p.r * 0.62, p.r * 0.32, 0, 0, TAU); ctx.stroke();
  } else if (p.type === 'reed') {
    ctx.strokeStyle = '#6f8a52';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const ox = (i - 1.5) * 4;
      const sway = Math.sin(G.t * 1.4 + x * 0.03 + i) * 3;
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.quadraticCurveTo(x + ox + sway * 0.5, y - 10, x + ox + sway, y - 18 - i);
      ctx.stroke();
    }
  } else if (p.type === 'ash') {
    ctx.strokeStyle = 'rgba(40,30,26,.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - p.r, y);
    ctx.lineTo(x, y - p.r * 0.6);
    ctx.lineTo(x + p.r * 0.7, y + p.r * 0.2);
    ctx.stroke();
  } else if (p.type === 'grass') {
    ctx.strokeStyle = 'rgba(120,160,90,.5)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 3;
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.lineTo(x + ox + Math.sin(G.t * 2 + i) * 2, y - 7);
      ctx.stroke();
    }
  }
}

/* ---------------- 营地 / 门 ---------------- */
function drawCamp(ctx) {
  const c = CAMP;
  // 地面圆
  const g = ctx.createRadialGradient(c.x, c.y, 20, c.x, c.y, c.r);
  g.addColorStop(0, 'rgba(120,150,90,.20)');
  g.addColorStop(1, 'rgba(120,150,90,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();

  // 营火
  const fl = 1 + Math.sin(G.t * 9) * 0.12;
  const lg = ctx.createRadialGradient(c.fire.x, c.fire.y, 4, c.fire.x, c.fire.y, 120 * fl);
  lg.addColorStop(0, 'rgba(255,180,90,.34)');
  lg.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(c.fire.x, c.fire.y, 120 * fl, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.ellipse(c.fire.x, c.fire.y - 3, 8, 12 * fl, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath(); ctx.ellipse(c.fire.x, c.fire.y - 5, 4, 7 * fl, 0, 0, TAU); ctx.fill();

  // NPC
  for (const n of c.npcs) {
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(n.x + 1, n.y + 7, 8, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3f4a3a';
    ctx.beginPath(); ctx.arc(n.x, n.y, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d8c9a8';
    ctx.beginPath(); ctx.arc(n.x, n.y - 9, 5, 0, TAU); ctx.fill();
    const d = dist(G.player.x, G.player.y, n.x, n.y);
    if (d < 90) {
      ctx.fillStyle = 'rgba(10,18,12,.82)';
      ctx.strokeStyle = '#2f5a36';
      ctx.lineWidth = 1;
      const tw = ctx.measureText(n.say).width;
      const bw = Math.max(72, tw + 22);
      roundRect(ctx, n.x - bw / 2, n.y - 52, bw, 20, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cfe8c0';
      ctx.font = '10px ui-monospace,Menlo,monospace';
      ctx.textAlign = 'center';
      ctx.fillText(n.say, n.x, n.y - 38);
      ctx.textAlign = 'left';
    }
  }
}

function drawGates(ctx) {
  for (const g of GATES) {
    const d = dist(G.player.x, G.player.y, g.x, g.y);
    if (d > 800) continue;
    const done = G.gateDone && G.gateDone[g.ch];
    ctx.save();
    ctx.translate(g.x, g.y);
    // 石拱
    ctx.fillStyle = done ? '#3a4a3a' : '#4d4436';
    ctx.beginPath();
    ctx.moveTo(-30, 10); ctx.lineTo(-30, -22);
    ctx.quadraticCurveTo(0, -52, 30, -22);
    ctx.lineTo(30, 10); ctx.closePath(); ctx.fill();
    // 门洞
    ctx.fillStyle = done ? '#0d140f' : '#0a0d10';
    ctx.beginPath();
    ctx.moveTo(-20, 10); ctx.lineTo(-20, -18);
    ctx.quadraticCurveTo(0, -40, 20, -18);
    ctx.lineTo(20, 10); ctx.closePath(); ctx.fill();
    // 光
    if (!done) {
      const a = 0.24 + Math.sin(G.t * 2.4 + g.ch) * 0.12;
      const gg = ctx.createRadialGradient(0, -8, 2, 0, -8, 46);
      gg.addColorStop(0, 'rgba(158,227,125,' + a + ')');
      gg.addColorStop(1, 'rgba(158,227,125,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(0, -8, 46, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (d < 150) {
      ctx.fillStyle = 'rgba(10,18,12,.85)';
      ctx.strokeStyle = '#2f5a36';
      roundRect(ctx, g.x - 46, g.y - 82, 92, 22, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = done ? '#6c7d68' : '#9ee37d';
      ctx.font = '10px ui-monospace,Menlo,monospace';
      ctx.textAlign = 'center';
      ctx.fillText(done ? '已清' : (g.name + ' · 进入'), g.x, g.y - 67);
      ctx.textAlign = 'left';
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------------- 实体 ---------------- */
function drawFoes(ctx) {
  for (const f of G.foes) {
    if (f.x < view.x - 60 || f.x > view.x + view.w + 60) continue;
    if (f.y < view.y - 60 || f.y > view.y + view.h + 60) continue;
    if (f.dead) continue;
    ctx.save();
    if (f.spawnT > 0) { ctx.globalAlpha = 1 - f.spawnT / 0.9; }
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(f.x + 1, f.y + f.r * 0.55, f.r * 0.9, f.r * 0.4, 0, 0, TAU); ctx.fill();

    // 前摇指示
    if (f.state === 'windup') {
      const pr = f.stT / f.windup;
      if (f.kind === 'ranged' || f.kind === 'cast') {
        ctx.strokeStyle = 'rgba(255,120,120,' + (0.25 + pr * 0.55) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r + 12 + pr * 14, 0, TAU);
        ctx.stroke();
      } else if (f.boss) {
        ctx.fillStyle = 'rgba(255,90,90,' + (0.08 + pr * 0.16) + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, 96 * (0.5 + pr * 0.5), 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,110,110,' + (0.10 + pr * 0.22) + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, (f.r + 18) * (0.7 + pr * 0.3), 0, TAU); ctx.fill();
      }
    }

    // 身体
    const hit = f.hitT > 0;
    ctx.fillStyle = hit ? '#ffffff' : f.color;
    if (f.kind === 'boar') {
      ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * 1.1, f.r * 0.82, f.face, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f0e8d8';
      ctx.beginPath();
      ctx.moveTo(f.x + Math.cos(f.face) * f.r * 1.1, f.y + Math.sin(f.face) * f.r * 1.1);
      ctx.lineTo(f.x + Math.cos(f.face + 0.44) * f.r * 0.5, f.y + Math.sin(f.face + 0.44) * f.r * 0.5);
      ctx.lineTo(f.x + Math.cos(f.face - 0.44) * f.r * 0.5, f.y + Math.sin(f.face - 0.44) * f.r * 0.5);
      ctx.fill();
    } else if (f.kind === 'archer') {
      ctx.beginPath(); ctx.moveTo(f.x, f.y - f.r * 1.2); ctx.lineTo(f.x + f.r, f.y + f.r * 0.8); ctx.lineTo(f.x - f.r, f.y + f.r * 0.8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#d8e6ff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(f.x + Math.cos(f.face) * f.r, f.y + Math.sin(f.face) * f.r, f.r * 0.8, f.face - 1.1, f.face + 1.1); ctx.stroke();
    } else if (f.kind === 'shaman') {
      ctx.beginPath(); ctx.moveTo(f.x, f.y - f.r * 1.3); ctx.quadraticCurveTo(f.x + f.r, f.y, f.x + f.r * 0.7, f.y + f.r); ctx.lineTo(f.x - f.r * 0.7, f.y + f.r); ctx.quadraticCurveTo(f.x - f.r, f.y, f.x, f.y - f.r * 1.3); ctx.fill();
      const p2 = 0.5 + Math.sin(G.t * 5) * 0.5;
      ctx.fillStyle = 'rgba(199,155,255,' + (0.5 + p2 * 0.4) + ')';
      ctx.beginPath(); ctx.arc(f.x + Math.cos(f.face) * f.r * 1.3, f.y + Math.sin(f.face) * f.r * 1.3, 4 + p2 * 2, 0, TAU); ctx.fill();
    } else if (f.kind === 'slime') {
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 2, f.r * 1.05, f.r * 0.85, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.arc(f.x - f.r * 0.3, f.y - f.r * 0.3, f.r * 0.22, 0, TAU); ctx.fill();
    } else if (f.kind === 'wraith') {
      ctx.globalAlpha *= 0.78;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y - f.r);
      ctx.quadraticCurveTo(f.x + f.r, f.y, f.x + f.r * 0.5, f.y + f.r);
      ctx.quadraticCurveTo(f.x, f.y + f.r * 0.6, f.x - f.r * 0.5, f.y + f.r);
      ctx.quadraticCurveTo(f.x - f.r, f.y, f.x, f.y - f.r);
      ctx.fill();
      ctx.fillStyle = 'rgba(200,240,255,.75)';
      ctx.beginPath(); ctx.arc(f.x - 3, f.y - 2, 1.8, 0, TAU); ctx.arc(f.x + 3, f.y - 2, 1.8, 0, TAU); ctx.fill();
    } else if (f.boss) {
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,150,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 6 + Math.sin(G.t * 3) * 3, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#0d120e';
      ctx.beginPath(); ctx.arc(f.x + Math.cos(f.face) * f.r * 0.5, f.y + Math.sin(f.face) * f.r * 0.5, f.r * 0.42, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffcf6e';
      ctx.beginPath(); ctx.arc(f.x + Math.cos(f.face) * f.r * 0.62, f.y + Math.sin(f.face) * f.r * 0.62, 3, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
    }

    // 血条
    if (f.hp < f.maxHp) {
      const bw = f.boss ? 120 : f.r * 2.2;
      const bx = f.x - bw / 2, by = f.y - f.r - (f.boss ? 22 : 12);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(bx, by, bw, f.boss ? 6 : 3.5);
      ctx.fillStyle = f.boss ? '#ff8f6b' : '#ff6b6b';
      ctx.fillRect(bx, by, bw * clamp01(f.hp / f.maxHp), f.boss ? 6 : 3.5);
    }
    if (f.boss) {
      ctx.fillStyle = '#e9f0e6';
      ctx.font = '11px ui-monospace,Menlo,monospace';
      ctx.textAlign = 'center';
      ctx.fillText(f.name + ' · 第' + (f.phase + 1) + '段', f.x, f.y - f.r - 28);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }
}

function drawPlayer(ctx) {
  const p = G.player;
  if (!p) return;
  const blink = p.iframe > 0 && Math.floor(G.t * 20) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.45 : 1;
  // 影子
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(p.x + 1, p.y + 8, 9, 4, 0, 0, TAU); ctx.fill();

  // 翻滚拖影
  if (p.dodgeT > 0) {
    ctx.fillStyle = 'rgba(207,232,192,.22)';
    ctx.beginPath(); ctx.arc(p.x - p.vx * 0.02, p.y - p.vy * 0.02, p.r, 0, TAU); ctx.fill();
  }

  // 斗篷
  ctx.fillStyle = p.hurtT > 0 ? '#ffb3b3' : '#cfe8c0';
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.face) * 9, p.y + Math.sin(p.face) * 9);
  ctx.lineTo(p.x + Math.cos(p.face + 2.5) * 10, p.y + Math.sin(p.face + 2.5) * 10);
  ctx.lineTo(p.x + Math.cos(p.face - 2.5) * 10, p.y + Math.sin(p.face - 2.5) * 10);
  ctx.closePath();
  ctx.fill();

  // 头
  ctx.fillStyle = '#f0e2c8';
  ctx.beginPath(); ctx.arc(p.x, p.y - 2, 5.4, 0, TAU); ctx.fill();

  // 剑
  const sw = p.swing;
  const ang = p.swingDir + (1 - sw) * 1.5 - 0.75;
  const L = 20 + sw * 6;
  ctx.strokeStyle = sw > 0.05 ? '#ffffff' : '#b8c4c0';
  ctx.lineWidth = sw > 0.05 ? 3.6 : 2.4;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(ang) * 6, p.y + Math.sin(ang) * 6);
  ctx.lineTo(p.x + Math.cos(ang) * L, p.y + Math.sin(ang) * L);
  ctx.stroke();

  // 蓄力光环
  if (p.charging) {
    const t = p.charge / P.chargeT;
    ctx.strokeStyle = 'rgba(255,207,110,' + (0.35 + t * 0.5) + ')';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 20 + t * 12, -Math.PI / 2, -Math.PI / 2 + TAU * t); ctx.stroke();
    if (t >= 0.92) {
      ctx.fillStyle = 'rgba(255,207,110,.12)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 34, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

function drawProjs(ctx) {
  for (const pr of G.projs) {
    if (pr.dead) continue;
    if (pr.delay !== undefined && pr.delay > 0) {
      // 预警圈
      const k = 1 - pr.delay / (pr.kind === 'bolt' ? 0.42 : 0.55);
      ctx.strokeStyle = pr.color;
      ctx.globalAlpha = 0.45 + k * 0.4;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, 10 + k * 14, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.1 + k * 0.12;
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, (pr.radius || 26) * k, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.save();
    ctx.shadowColor = pr.color; ctx.shadowBlur = 14;
    ctx.fillStyle = pr.color;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r || 6, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

function drawFx(ctx) {
  // 刀光
  poolSlash.each((s) => {
    const k = s.t / s.life;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.ang);
    ctx.globalAlpha = (1 - k) * (s.heavy ? 0.55 : 0.35);
    ctx.strokeStyle = s.heavy ? '#ffcf6e' : '#ffffff';
    ctx.lineWidth = s.heavy ? 7 : 4;
    ctx.beginPath();
    ctx.arc(0, 0, s.reach * (0.72 + k * 0.34), -s.arc / 2 + s.arc * k * 0.5, s.arc / 2 + s.arc * k * 0.5);
    ctx.stroke();
    ctx.restore();
  });
  // 粒子
  poolParts.each((p) => {
    const a = clamp01(p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a, 0, TAU); ctx.fill();
  });
  ctx.globalAlpha = 1;
  // 环与标记
  for (const f of G.fx) {
    const k = f.t / f.life;
    if (f.kind === 'ring') {
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke();
    } else if (f.kind === 'mark') {
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = 0.8 - k * 0.6;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(f.x - 8, f.y); ctx.lineTo(f.x + 8, f.y); ctx.moveTo(f.x, f.y - 8); ctx.lineTo(f.x, f.y + 8); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawNums(ctx) {
  ctx.font = 'bold 12px ui-monospace,Menlo,monospace';
  ctx.textAlign = 'center';
  for (const n of G.nums) {
    const a = 1 - n.t / n.life;
    ctx.globalAlpha = clamp01(a * 1.4);
    ctx.fillStyle = n.color;
    ctx.fillText(n.text, n.x, n.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawDrops(ctx) {
  for (const d of G.drops) {
    const bob = Math.sin(G.t * 4 + d.x) * 2;
    let col = '#7ce8c4';
    if (d.kind === 'mp') col = '#8fd6ff';
    else if (d.kind === 'gear') col = RARITY[d.rarity || 0].color;
    else if (d.kind === 'relic') col = '#ffcf6e';
    ctx.save();
    ctx.shadowColor = col; ctx.shadowBlur = 10;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(d.x, d.y + bob, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

/* ---------------- 小地图 ---------------- */
function drawMinimap(ctx) {
  const R = 62, ox = W - R - 16, oy = 16;
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#0b120d';
  ctx.strokeStyle = '#31473a';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(ox + R, oy + R, R, 0, TAU); ctx.fill(); ctx.stroke();

  // 雷达网格：两圈同心 + 十字 + 外圈刻度。空地时不能只剩一个黑洞
  ctx.strokeStyle = 'rgba(158,227,125,.12)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(ox + R, oy + R, R * 0.62, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(ox + R, oy + R, R * 0.30, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ox + 2, oy + R); ctx.lineTo(ox + R * 2 - 2, oy + R);
  ctx.moveTo(ox + R, oy + 2); ctx.lineTo(ox + R, oy + R * 2 - 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(158,227,125,.22)';
  for (let i = 0; i < 12; i++) {
    const a0 = i * Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(ox + R + Math.cos(a0) * (R - 5), oy + R + Math.sin(a0) * (R - 5));
    ctx.lineTo(ox + R + Math.cos(a0) * (R - 1), oy + R + Math.sin(a0) * (R - 1));
    ctx.stroke();
  }

  const k = R / 1400;
  const p = G.player;
  ctx.beginPath(); ctx.arc(ox + R, oy + R, R - 1, 0, TAU); ctx.clip();

  // 敌人
  for (const f of G.foes) {
    if (f.dead) continue;
    const dx = (f.x - p.x) * k, dy = (f.y - p.y) * k;
    if (Math.hypot(dx, dy) > R - 3) continue;
    ctx.fillStyle = f.boss ? '#ffcf6e' : '#ff6b6b';
    ctx.beginPath(); ctx.arc(ox + R + dx, oy + R + dy, f.boss ? 3 : 1.8, 0, TAU); ctx.fill();
  }
  // 门
  for (const g of GATES) {
    const dx = (g.x - p.x) * k, dy = (g.y - p.y) * k;
    if (Math.hypot(dx, dy) > R - 3) continue;
    ctx.fillStyle = '#9ee37d';
    ctx.fillRect(ox + R + dx - 2.5, oy + R + dy - 2.5, 5, 5);
  }
  // 营地
  {
    const dx = (CAMP.x - p.x) * k, dy = (CAMP.y - p.y) * k;
    if (Math.hypot(dx, dy) < R - 3) {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(ox + R + dx, oy + R + dy, 3, 0, TAU); ctx.fill();
    }
  }
  // 自己
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ox + R, oy + R, 2.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.moveTo(ox + R, oy + R);
  ctx.lineTo(ox + R + Math.cos(p.face) * 8, oy + R + Math.sin(p.face) * 8); ctx.stroke();
  ctx.restore();
}

/* ---------------- 主渲染 ---------------- */
function render(alpha) {
  if (!cx2) return;
  const ctx = cx2;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#050805';
  ctx.fillRect(0, 0, W, H);

  if (G.inDungeon) {
    ctx.save();
    ctx.translate(W / 2 + K.Fx.ox, H / 2 + K.Fx.oy);
    drawDungeon(ctx);
    ctx.restore();
  } else {
    const z = G.cam.zoom;
    const ox = K.Fx.ox, oy = K.Fx.oy;
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-view.x + ox / z, -view.y + oy / z);
    drawGround(ctx);
    drawCamp(ctx);
    drawProps(ctx);
    drawGates(ctx);
    drawDrops(ctx);
    drawFoes(ctx);
    drawProjs(ctx);
    drawPlayer(ctx);
    drawFx(ctx);
    drawNums(ctx);
    // 暗角
    const vg = ctx.createRadialGradient(view.x + view.w / 2, view.y + view.h / 2, view.h * 0.42,
      view.x + view.w / 2, view.y + view.h / 2, view.h * 0.94);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(view.x, view.y, view.w, view.h);
    ctx.restore();
    drawMinimap(ctx);
  }

  // 屏幕闪
  if (K.Fx.flash > 0) {
    ctx.fillStyle = 'rgba(' + K.Fx.flashCol + ',' + (K.Fx.flash * 0.5) + ')';
    ctx.fillRect(0, 0, W, H);
  }

  drawBanner(ctx);

  // 准星
  if (G.mode === 'play' && G.mouseActive && !isTouch) {
    ctx.strokeStyle = 'rgba(233,240,230,.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(G.mouseX, G.mouseY, 5, 0, TAU);
    ctx.moveTo(G.mouseX - 9, G.mouseY); ctx.lineTo(G.mouseX - 6, G.mouseY);
    ctx.moveTo(G.mouseX + 6, G.mouseY); ctx.lineTo(G.mouseX + 9, G.mouseY);
    ctx.stroke();
  }
}

function drawBanner(ctx) {
  const b = G.banner;
  if (!b || b.t <= 0) return;
  const k = b.t / b.max;
  const a = k > 0.82 ? (1 - k) / 0.18 : Math.min(1, k / 0.25);
  ctx.save();
  ctx.globalAlpha = clamp01(a);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(6,10,6,.55)';
  ctx.fillRect(0, H * 0.18, W, 74);
  ctx.fillStyle = '#e9f0e6';
  ctx.font = 'bold 24px -apple-system,PingFang SC,sans-serif';
  ctx.fillText(b.text, W / 2, H * 0.18 + 34);
  if (b.sub) {
    ctx.fillStyle = '#9ee37d';
    ctx.font = '12px ui-monospace,Menlo,monospace';
    ctx.fillText(b.sub, W / 2, H * 0.18 + 56);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}
