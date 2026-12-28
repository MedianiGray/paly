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

  // 地表草簇：每格 3 根一丛。单根、过淡的草等于没有草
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
  RS.prop++;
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
/* 渲染计数：本帧实际画了几顶帐篷/几段栅栏/几块石头。闸门读它，不读常量 */
const RS = { tent: 0, barrel: 0, stump: 0, fence: 0, stone: 0, road: 0, tentFx: 0, prop: 0, flag: 0 };
try { window.__rs = RS; } catch (e) { }

/* ---------------- 营地布景（纯绘制，不参与碰撞，不挡路） ---------------- */
function drawTent(ctx, x, y, s, flip) {
  RS.tent++;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -1 : 1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  ctx.beginPath(); ctx.ellipse(0, 6, s * 0.96, s * 0.30, 0, 0, TAU); ctx.fill();
  // 布面
  ctx.beginPath();
  ctx.moveTo(-s, 4); ctx.lineTo(0, -s * 1.05); ctx.lineTo(s, 4); ctx.closePath();
  ctx.fillStyle = '#585040'; ctx.fill();
  ctx.strokeStyle = '#241d14'; ctx.lineWidth = 1.4; ctx.stroke();
  // 受光面
  ctx.beginPath();
  ctx.moveTo(-s, 4); ctx.lineTo(0, -s * 1.05); ctx.lineTo(-s * 0.10, 4); ctx.closePath();
  ctx.fillStyle = 'rgba(214,192,142,.24)'; ctx.fill();
  // 帘口
  ctx.beginPath();
  ctx.moveTo(-s * 0.33, 4); ctx.lineTo(0, -s * 0.40); ctx.lineTo(s * 0.33, 4); ctx.closePath();
  ctx.fillStyle = '#120f0a'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,100,66,.55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -s * 0.40); ctx.lineTo(0, 4); ctx.stroke();
  // 顶旗
  ctx.strokeStyle = '#3b3122'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, -s * 1.05); ctx.lineTo(0, -s * 1.05 - 13); ctx.stroke();
  ctx.fillStyle = '#8f5a3a';
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.05 - 13); ctx.lineTo(9, -s * 1.05 - 9); ctx.lineTo(0, -s * 1.05 - 5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBarrel(ctx, x, y) {
  RS.barrel++;
  ctx.fillStyle = 'rgba(0,0,0,.26)';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 8, 3.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4b3b28';
  roundRect(ctx, x - 7, y - 10, 14, 18, 3); ctx.fill();
  ctx.fillStyle = '#6a5236';
  roundRect(ctx, x - 7, y - 10, 5.5, 18, 3); ctx.fill();
  ctx.strokeStyle = '#2b2117'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x - 7, y - 4); ctx.lineTo(x + 7, y - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 7, y + 4); ctx.lineTo(x + 7, y + 4); ctx.stroke();
}

function drawStump(ctx, x, y, r) {
  RS.stump++;
  ctx.fillStyle = 'rgba(0,0,0,.26)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.72, r * 1.06, r * 0.44, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4a3a26';
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.76, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6f5a3c';
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.22, r * 0.84, r * 0.58, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(58,42,24,.55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.22, r * 0.46, r * 0.30, 0, 0, TAU); ctx.stroke();
}

function drawCamp(ctx) {
  const c = CAMP;
  const t = G.t;

  // 踩秃的泥土地：营地不是草地，是一大片被走出来的土
  const g = ctx.createRadialGradient(c.x, c.y, 18, c.x, c.y, c.r);
  g.addColorStop(0, 'rgba(104,86,58,.28)');
  g.addColorStop(0.52, 'rgba(92,80,54,.15)');
  g.addColorStop(1, 'rgba(88,80,54,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();

  // 三条土路：这一屏唯一的指路牌，朝三座门
  for (const gt of GATES) {
    const a = Math.atan2(gt.y - c.y, gt.x - c.x);
    const len = c.r + 60;
    const nx = -Math.sin(a), ny = Math.cos(a);
    const bend = (hash2(gt.ch, 3, SEED) - 0.5) * 150;
    const mx = c.x + Math.cos(a) * len * 0.55 + nx * bend * 0.5;
    const my = c.y + Math.sin(a) * len * 0.55 + ny * bend * 0.5;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 27, c.y + ny * 27);
    ctx.quadraticCurveTo(mx + nx * 21, my + ny * 21,
      c.x + Math.cos(a) * len + nx * 11, c.y + Math.sin(a) * len + ny * 11);
    ctx.lineTo(c.x + Math.cos(a) * len - nx * 11, c.y + Math.sin(a) * len - ny * 11);
    ctx.quadraticCurveTo(mx - nx * 21, my - ny * 21, c.x - nx * 27, c.y - ny * 27);
    ctx.closePath();
    ctx.fillStyle = 'rgba(132,112,76,.26)';
    ctx.fill();
    RS.road++;
  }

  // 木栅栏：绕营地一圈，三个门口留缺口
  const FR = 536;
  const FN = 64;
  for (let i = 0; i < FN; i++) {
    const a = i / FN * TAU;
    let gap = false;
    for (const gt of GATES) {
      const ga = Math.atan2(gt.y, gt.x);
      const dd = Math.abs((((a - ga) % TAU) + TAU + Math.PI) % TAU - Math.PI);
      if (dd < 0.30) { gap = true; break; }
    }
    if (gap) continue;
    const x = c.x + Math.cos(a) * FR, y = c.y + Math.sin(a) * FR;
    if (x < view.x - 40 || x > view.x + view.w + 40) continue;
    if (y < view.y - 60 || y > view.y + view.h + 40) continue;
    const hh = 15 + hash2(i, 5, SEED) * 9;
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 4, 1.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#382e20';
    ctx.fillRect(x - 2.6, y - hh, 5.2, hh + 3);
    ctx.fillStyle = '#5b4c33';
    ctx.fillRect(x - 2.6, y - hh, 2.1, hh + 3);
    ctx.fillStyle = '#6f5c3d';
    ctx.beginPath(); ctx.ellipse(x, y - hh, 2.8, 1.9, 0, 0, TAU); ctx.fill();
    RS.fence++;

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
  }

  // 帐篷三顶
  drawTent(ctx, -322, -104, 46, false);
  drawTent(ctx, 272, -152, 40, true);
  drawTent(ctx, -300, 248, 44, false);

  // 桶与木箱
  drawBarrel(ctx, -212, -150);
  drawBarrel(ctx, -196, -132);
  drawBarrel(ctx, 176, -196);
  ctx.fillStyle = 'rgba(0,0,0,.26)';
  ctx.beginPath(); ctx.ellipse(206, -128, 12, 4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4a3c28';
  roundRect(ctx, 194, -146, 24, 20, 2); ctx.fill();
  ctx.strokeStyle = '#2b2117'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(194, -136); ctx.lineTo(218, -136); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(206, -146); ctx.lineTo(206, -126); ctx.stroke();

  // 火堆石圈
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.3;
    const rx = c.fire.x + Math.cos(a) * 20, ry = c.fire.y + Math.sin(a) * 15;
    ctx.fillStyle = 'rgba(0,0,0,.24)';
    ctx.beginPath(); ctx.ellipse(rx, ry + 2, 5, 2.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = i % 2 ? '#5d5a52' : '#4b4840';
    ctx.beginPath(); ctx.ellipse(rx, ry, 4.6, 3.2, a, 0, TAU); ctx.fill();
    RS.stone++;
  }

  // 火光（收小，别糊掉地面）
  const fl = 1 + Math.sin(t * 9) * 0.12;
  const lg = ctx.createRadialGradient(c.fire.x, c.fire.y, 4, c.fire.x, c.fire.y, 96 * fl);
  lg.addColorStop(0, 'rgba(255,186,96,.30)');
  lg.addColorStop(0.45, 'rgba(255,158,64,.13)');
  lg.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(c.fire.x, c.fire.y, 96 * fl, 0, TAU); ctx.fill();
  // 火焰
  ctx.fillStyle = '#ff9f3c';
  ctx.beginPath(); ctx.ellipse(c.fire.x, c.fire.y - 4, 9, 14 * fl, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffcf72';
  ctx.beginPath(); ctx.ellipse(c.fire.x, c.fire.y - 6, 5, 8 * fl, 0, 0, TAU); ctx.fill();
  // 火星
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.9 + i * 0.37) % 1;
    ctx.globalAlpha = (1 - ph) * 0.6;
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(c.fire.x + Math.sin(t * 3 + i * 2) * 6, c.fire.y - 8 - ph * 34, 1.3, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 火边木墩
  drawStump(ctx, -44, 40, 11);
  drawStump(ctx, 48, 34, 10);
  drawStump(ctx, 6, 62, 9);

  // 旗杆
  RS.flag++;
  const fx = -74, fy = -132;
  ctx.strokeStyle = '#2f2718'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(fx, fy + 6); ctx.lineTo(fx, fy - 78); ctx.stroke();
  ctx.fillStyle = '#7d4a2c';
  ctx.beginPath();
  ctx.moveTo(fx, fy - 78);
  const wav = Math.sin(t * 2.4) * 4;
  ctx.quadraticCurveTo(fx + 16, fy - 72 + wav, fx + 30, fy - 62 + wav);
  ctx.quadraticCurveTo(fx + 16, fy - 56 + wav, fx, fy - 50);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(210,180,120,.35)';
  ctx.beginPath();
  ctx.moveTo(fx, fy - 78);
  ctx.quadraticCurveTo(fx + 16, fy - 72 + wav, fx + 30, fy - 62 + wav);
  ctx.quadraticCurveTo(fx + 16, fy - 74 + wav, fx, fy - 78);
  ctx.closePath(); ctx.fill();

  // NPC
  for (const n of c.npcs) {
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.beginPath(); ctx.ellipse(n.x + 1, n.y + 7, 8, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3f4a3a';
    ctx.beginPath(); ctx.arc(n.x, n.y, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(190,205,160,.22)';
    ctx.beginPath(); ctx.arc(n.x - 2, n.y - 3, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d8c9a8';
    ctx.beginPath(); ctx.arc(n.x, n.y - 9, 5, 0, TAU); ctx.fill();
    const d = dist(G.player.x, G.player.y, n.x, n.y);
    if (d < 90) {
      ctx.fillStyle = 'rgba(10,18,12,.86)';
      ctx.strokeStyle = '#2f5a36';
      ctx.lineWidth = 1;
      ctx.font = '10px ui-monospace,Menlo,monospace';
      const tw = ctx.measureText(n.say).width;
      const bw = Math.max(72, tw + 22);
      roundRect(ctx, n.x - bw / 2, n.y - 52, bw, 20, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cfe8c0';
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
  RS.tent = 0; RS.barrel = 0; RS.stump = 0; RS.fence = 0; RS.stone = 0; RS.road = 0; RS.tentFx = 0; RS.prop = 0; RS.flag = 0;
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
    vg.addColorStop(1, 'rgba(0,0,0,.42)');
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
