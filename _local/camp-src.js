/* ---------------- 营地布景（纯绘制，不参与碰撞，不挡路） ---------------- */
function drawTent(ctx, x, y, s, flip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -1 : 1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.30)';
  ctx.beginPath(); ctx.ellipse(0, 6, s * 0.96, s * 0.30, 0, 0, TAU); ctx.fill();
  // 布面
  ctx.beginPath();
  ctx.moveTo(-s, 4); ctx.lineTo(0, -s * 1.05); ctx.lineTo(s, 4); ctx.closePath();
  ctx.fillStyle = '#4a4034'; ctx.fill();
  ctx.strokeStyle = '#241d14'; ctx.lineWidth = 1.4; ctx.stroke();
  // 受光面
  ctx.beginPath();
  ctx.moveTo(-s, 4); ctx.lineTo(0, -s * 1.05); ctx.lineTo(-s * 0.10, 4); ctx.closePath();
  ctx.fillStyle = 'rgba(206,182,132,.15)'; ctx.fill();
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
  g.addColorStop(0, 'rgba(104,86,58,.50)');
  g.addColorStop(0.52, 'rgba(92,80,54,.28)');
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
  }

  // 木栅栏：绕营地一圈，三个门口留缺口
  const FR = 536;
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * TAU;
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
  }

  // 帐篷三顶
  drawTent(ctx, -318, -236, 46, false);
  drawTent(ctx, 258, -286, 38, true);
  drawTent(ctx, -246, 296, 40, false);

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
