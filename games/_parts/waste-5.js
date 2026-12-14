  /* =========================================================
     声音：引擎是连续的，撞与拾取是一次性的
     ========================================================= */

  var AC = null, MASTER = null, ENG = null, ENG2 = null, ENGF = null, ENGG = null;
  var WIND = null, WINDG = null, MUTED = 0;

  function initAudio() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      AC = new Ctor();
      MASTER = AC.createGain();
      MASTER.gain.value = MUTED ? 0 : 0.5;
      MASTER.connect(AC.destination);

      // 引擎：两个锯齿波 + 低通
      ENG = AC.createOscillator(); ENG.type = 'sawtooth'; ENG.frequency.value = 48;
      ENG2 = AC.createOscillator(); ENG2.type = 'square'; ENG2.frequency.value = 25;
      ENGF = AC.createBiquadFilter(); ENGF.type = 'lowpass'; ENGF.frequency.value = 420; ENGF.Q.value = 6;
      ENGG = AC.createGain(); ENGG.gain.value = 0;
      ENG.connect(ENGF);
      var g2 = AC.createGain(); g2.gain.value = 0.45; ENG2.connect(g2); g2.connect(ENGF);
      ENGF.connect(ENGG); ENGG.connect(MASTER);
      ENG.start(); ENG2.start();

      // 风：噪声 buffer 循环
      var len = AC.sampleRate * 2;
      var buf = AC.createBuffer(1, len, AC.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
      WIND = AC.createBufferSource(); WIND.buffer = buf; WIND.loop = true;
      var wf = AC.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 720; wf.Q.value = 0.7;
      WINDG = AC.createGain(); WINDG.gain.value = 0;
      WIND.connect(wf); wf.connect(WINDG); WINDG.connect(MASTER);
      WIND.start();
    } catch (e) { AC = null; }
  }

  function engineTone(spd, thr) {
    if (!AC || !ENG) return;
    var r = clamp(spd / CAR.maxSpd, 0, 1);
    var f = 42 + r * 96 + thr * 14;
    ENG.frequency.setTargetAtTime(f, AC.currentTime, 0.06);
    ENG2.frequency.setTargetAtTime(f * 0.5, AC.currentTime, 0.08);
    ENGF.frequency.setTargetAtTime(380 + r * 900, AC.currentTime, 0.08);
    ENGG.gain.setTargetAtTime(0.035 + r * 0.075 + thr * 0.02, AC.currentTime, 0.09);
    if (WINDG) {
      var storm = G.stormOn ? 0.09 : 0;
      WINDG.gain.setTargetAtTime(storm + r * 0.022, AC.currentTime, 0.12);
    }
  }

  function sfx(kind, mag) {
    if (!AC || !MASTER) return;
    var t = AC.currentTime;
    if (kind === 'bump') {
      var n = AC.createBufferSource();
      var len = Math.floor(AC.sampleRate * 0.13);
      var b = AC.createBuffer(1, len, AC.sampleRate);
      var dd = b.getChannelData(0);
      for (var i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * (1 - i / len);
      n.buffer = b;
      var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520 + 900 * (mag || 0.5);
      var g = AC.createGain(); g.gain.setValueAtTime(0.2 * (mag || 0.5), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      n.connect(f); f.connect(g); g.connect(MASTER); n.start(t);
      return;
    }
    var o = AC.createOscillator(), gg = AC.createGain();
    var freqs = { pick: [520, 880], beacon: [330, 990], win: [392, 784], fail: [180, 90], ui: [660, 660] };
    var fr = freqs[kind] || [440, 440];
    o.type = kind === 'fail' ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(fr[0], t);
    o.frequency.exponentialRampToValueAtTime(fr[1], t + 0.18);
    gg.gain.setValueAtTime(0.0001, t);
    gg.gain.exponentialRampToValueAtTime(0.15, t + 0.012);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(gg); gg.connect(MASTER); o.start(t); o.stop(t + 0.3);
  }

  function setMuted(m) {
    MUTED = m;
    if (MASTER) MASTER.gain.setTargetAtTime(m ? 0 : 0.5, AC.currentTime, 0.05);
  }

  /* =========================================================
     粒子
     ========================================================= */
  function spawnDust(x, y, a, spd) {
    if (G.parts.length > 260) return;
    var back = a + Math.PI;
    var sp = 18 + Math.random() * 30;
    G.parts.push({
      x: x + Math.cos(back) * 20, y: y + Math.sin(back) * 20,
      vx: Math.cos(back + (Math.random() - 0.5) * 0.9) * sp,
      vy: Math.sin(back + (Math.random() - 0.5) * 0.9) * sp,
      r: 3 + Math.random() * 7, life: 1, kind: 'dust',
      col: biomeAt(x, y, G.seed) === 1 ? '210,200,180' : '150,128,96'
    });
  }
  function spawnDebris(x, y, ux, uy, n) {
    for (var i = 0; i < n; i++) {
      var sp = 40 + Math.random() * 90;
      var ang = Math.atan2(-uy, -ux) + (Math.random() - 0.5) * 1.6;
      G.parts.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: 1.4 + Math.random() * 2.6, life: 1, kind: 'bit', col: '190,160,120'
      });
    }
  }
  function spawnSpark(x, y, col, n) {
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = 30 + Math.random() * 120;
      G.parts.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: 1.5 + Math.random() * 2.4, life: 1, kind: 'spark', col: col.replace('#', '')
      });
    }
  }
  function stepParts(dt) {
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - 1.6 * dt); p.vy *= (1 - 1.6 * dt);
      p.life -= dt * (p.kind === 'dust' ? 0.9 : 2.2);
      if (p.life <= 0) G.parts.splice(i, 1);
    }
    for (var j = G.trail.length - 1; j >= 0; j--) {
      G.trail[j].life -= dt * 0.055;
      if (G.trail[j].life <= 0) G.trail.splice(j, 1);
    }
  }

  /* =========================================================
     渲染
     ========================================================= */
  var cv = null, cx2 = null;
  var cam = { x: 0, y: 0, zoom: 1 };

  function initCanvas() {
    cv = $id('cv');
    if (!cv) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr; cv.height = H * dpr;
    cx2 = cv.getContext('2d');
    cx2.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function nightAmt() {
    // 0 = 全亮，1 = 全黑
    var t = G.dayT;
    if (t < SKY.dawn) return 1 - t / SKY.dawn;
    if (t > SKY.dusk) return (t - SKY.dusk) / (1 - SKY.dusk);
    return 0;
  }

  /* ---------- 地面：低分辨率连续场 + 世界坐标撒点纹理 ---------- */
  var BIO_RGB = null;
  function initBioRGB() {
    if (BIO_RGB) return;
    BIO_RGB = [];
    for (var i = 0; i < BIOS.length; i++) {
      var h = BIOS[i].col;
      BIO_RGB.push([
        parseInt(h.substr(1, 2), 16),
        parseInt(h.substr(3, 2), 16),
        parseInt(h.substr(5, 2), 16)
      ]);
    }
  }

  var GB = null, gbx = null, GBW = 96, GBH = 56;
  var gBufX = -1e9, gBufY = -1e9, gBufZ = 0, gSpan = 1.55;
  var gW = [0, 0, 0, 0, 0, 0];

  function buildGroundMap() {
    if (!GB) {
      GB = document.createElement('canvas');
      GB.width = GBW; GB.height = GBH;
      gbx = GB.getContext('2d');
    }
    initBioRGB();
    var z = cam.zoom;
    var spanW = W / z * gSpan, spanH = H / z * gSpan;
    gBufX = cam.x - spanW / 2;
    gBufY = cam.y - spanH / 2;
    gBufZ = z;

    var img = gbx.createImageData(GBW, GBH);
    var d = img.data;
    var sx = spanW / GBW, sy = spanH / GBH;
    var w = gW;
    for (var j = 0; j < GBH; j++) {
      var wy = gBufY + (j + 0.5) * sy;
      for (var i = 0; i < GBW; i++) {
        var wx = gBufX + (i + 0.5) * sx;
        biomeWeights(wx, wy, G.seed, w);
        var rr = 0, gg = 0, bb = 0;
        for (var k = 0; k < 6; k++) {
          var ww = w[k];
          if (ww < 0.004) continue;
          var c = BIO_RGB[k];
          rr += c[0] * ww; gg += c[1] * ww; bb += c[2] * ww;
        }
        var tone = 0.80 + fbm(wx * 0.0032, wy * 0.0032, G.seed + 77, 2) * 0.42;
        var o = (j * GBW + i) * 4;
        d[o] = clamp(rr * tone, 0, 255);
        d[o + 1] = clamp(gg * tone, 0, 255);
        d[o + 2] = clamp(bb * tone, 0, 255);
        d[o + 3] = 255;
      }
    }
    gbx.putImageData(img, 0, 0);
  }

  function groundNeedsRebuild() {
    if (!GB) return true;
    // zoom 是 lerp 出来的浮点，不能拿相等当判据，否则每帧都重建整块地面
    if (Math.abs(gBufZ - cam.zoom) > 0.02) return true;
    var spanW = W / cam.zoom * gSpan, spanH = H / cam.zoom * gSpan;
    if (Math.abs(cam.x - (gBufX + spanW / 2)) > spanW * 0.10) return true;
    if (Math.abs(cam.y - (gBufY + spanH / 2)) > spanH * 0.10) return true;
    return false;
  }

  function drawGround() {
    if (groundNeedsRebuild()) buildGroundMap();
    var z = cam.zoom;
    var spanW = W / z * gSpan, spanH = H / z * gSpan;
    cx2.imageSmoothingEnabled = true;
    // 注意：这里已经在世界坐标系里，直接用世界矩形贴图
    cx2.drawImage(GB, 0, 0, GBW, GBH, gBufX, gBufY, spanW, spanH);
    drawGroundDetail();
  }

  /* 撒点纹理：全部按世界坐标网格定位，跨格连续，不再有方格边 */
  function drawGroundDetail() {
    var z = cam.zoom;
    var halfW = W / 2 / z, halfH = H / 2 / z;
    var x0 = Math.floor((cam.x - halfW) / 30) - 1, x1 = Math.ceil((cam.x + halfW) / 30) + 1;
    var y0 = Math.floor((cam.y - halfH) / 30) - 1, y1 = Math.ceil((cam.y + halfH) / 30) + 1;
    var gx, gy, h, h2, wx, wy, bi;

    // 细颗粒层：密度高、体量极小
    for (gy = y0; gy <= y1; gy++) {
      for (gx = x0; gx <= x1; gx++) {
        h = hash2(gx, gy, G.seed + 311);
        if (h > 0.62) continue;
        wx = (gx + 0.12 + h * 0.76) * 30;
        wy = (gy + 0.12 + hash2(gx + 7, gy + 3, G.seed + 313) * 0.76) * 30;
        cx2.fillStyle = h < 0.24 ? 'rgba(255,246,224,.15)' : 'rgba(26,20,14,.19)';
        cx2.fillRect(wx, wy, 1.7, 1.7);
      }
    }

    // 地貌物件层
    for (gy = y0; gy <= y1; gy++) {
      for (gx = x0; gx <= x1; gx++) {
        h = hash2(gx, gy, G.seed + 501);
        h2 = hash2(gx - 5, gy + 11, G.seed + 503);
        wx = (gx + 0.1 + h * 0.8) * 30;
        wy = (gy + 0.1 + h2 * 0.8) * 30;
        bi = biomeAt(wx, wy, G.seed);
        var x = wx, y = wy;
        // 密度场：让物件有聚有散，而不是铺满
        var dens = fbm(wx * 0.0052, wy * 0.0052, G.seed + 1201, 2);
        var h3 = hash2(gx + 41, gy - 23, G.seed + 509);
        if (h3 > dens * 1.05) continue;

        if (bi === 0) {
          // 砾漠：碎石
          cx2.fillStyle = h > 0.5 ? 'rgba(176,152,116,.34)' : 'rgba(58,47,35,.34)';
          cx2.beginPath();
          cx2.ellipse(x, y, 1.4 + h * 2.6, 1.0 + h2 * 1.8, h * 3.14, 0, 6.283);
          cx2.fill();
        } else if (bi === 1) {
          // 盐碱：硬壳白斑 + 细裂
          cx2.fillStyle = 'rgba(246,242,232,.20)';
          cx2.beginPath();
          cx2.ellipse(x, y, 4 + h * 9, 2.5 + h2 * 5, h * 3.14, 0, 6.283);
          cx2.fill();
          if (h > 0.72) {
            cx2.strokeStyle = 'rgba(206,200,184,.16)';
            cx2.lineWidth = 0.9;
            cx2.beginPath();
            cx2.moveTo(x - 5, y);
            cx2.lineTo(x + 3, y + (h2 - 0.5) * 8);
            cx2.lineTo(x + 9, y + (h2 - 0.5) * 3);
            cx2.stroke();
          }
        } else if (bi === 2) {
          // 枯林：立着的枯杆（带影子）
          var tl = 8 + h * 15;
          cx2.strokeStyle = 'rgba(20,16,8,.30)';
          cx2.lineWidth = 1.4;
          cx2.beginPath(); cx2.moveTo(x + 2, y + 2); cx2.lineTo(x + 6, y + 4); cx2.stroke();
          cx2.strokeStyle = 'rgba(46,38,22,.80)';
          cx2.lineWidth = 1.2 + h2 * 1.6;
          cx2.beginPath(); cx2.moveTo(x, y); cx2.lineTo(x + (h - 0.5) * 4, y - tl); cx2.stroke();
          cx2.lineWidth = 1.0;
          cx2.beginPath();
          cx2.moveTo(x + (h - 0.5) * 2, y - tl * 0.62);
          cx2.lineTo(x + (h2 - 0.5) * 18, y - tl * (0.86 + h * 0.3));
          cx2.stroke();
        } else if (bi === 3) {
          // 裂谷：深缝折线
          if (h > 0.55) {
            cx2.strokeStyle = 'rgba(10,6,4,.62)';
            cx2.lineWidth = 1.2 + h2 * 3.2;
            cx2.beginPath();
            cx2.moveTo(x - 12, y - 9);
            cx2.lineTo(x + (h - 0.5) * 10, y);
            cx2.lineTo(x + 6, y + 11);
            cx2.stroke();
            cx2.strokeStyle = 'rgba(150,116,86,.13)';
            cx2.lineWidth = 0.8;
            cx2.beginPath();
            cx2.moveTo(x - 11, y - 10);
            cx2.lineTo(x + (h - 0.5) * 10, y - 1.5);
            cx2.stroke();
          }
        } else if (bi === 4) {
          // 残城：碎砖、钢筋、半截墙
          cx2.fillStyle = h > 0.55 ? 'rgba(158,150,136,.34)' : 'rgba(48,43,37,.46)';
          cx2.fillRect(x, y, 3 + h * 8, 2 + h2 * 5);
          if (h > 0.70) {
            cx2.strokeStyle = 'rgba(132,96,64,.44)';
            cx2.lineWidth = 0.9;
            cx2.beginPath();
            cx2.moveTo(x - 2, y + 3);
            cx2.lineTo(x + (h2 - 0.5) * 22, y - 8);
            cx2.stroke();
          }
        } else {
          // 绿洲：草簇 + 湿痕
          if (h > 0.34) {
            cx2.strokeStyle = 'rgba(118,170,92,.42)';
            cx2.lineWidth = 1.0;
            for (var b = 0; b < 3; b++) {
              cx2.beginPath();
              cx2.moveTo(x + (b - 1) * 2.4, y);
              cx2.lineTo(x + (b - 1) * 3.4 + (h2 - 0.5) * 3, y - (4 + h * 7));
              cx2.stroke();
            }
          }
          if (h < 0.10) {
            cx2.fillStyle = 'rgba(46,92,80,.16)';
            cx2.beginPath();
            cx2.ellipse(x, y, 9 + h2 * 14, 5 + h2 * 8, h * 3.14, 0, 6.283);
            cx2.fill();
          }
        }
      }
    }
  }

  /* 撒点纹理：全部按世界坐标网格定位，跨格连续，不再有方格边 */
  function drawObstacles() {
    var z = cam.zoom;
    var halfW = W / 2 / z, halfH = H / 2 / z;
    var x0 = Math.floor((cam.x - halfW) / CELL) - 1;
    var x1 = Math.ceil((cam.x + halfW) / CELL) + 1;
    var y0 = Math.floor((cam.y - halfH) / CELL) - 1;
    var y1 = Math.ceil((cam.y + halfH) / CELL) + 1;
    for (var cy = y0; cy <= y1; cy++) {
      for (var cxi = x0; cxi <= x1; cxi++) {
        var list = cellObstacles(cxi, cy, G.seed);
        for (var i = 0; i < list.length; i++) {
          var o = list[i];
          // 影子
          cx2.fillStyle = 'rgba(0,0,0,.36)';
          cx2.beginPath();
          cx2.ellipse(o.x + 5, o.y + 6, o.r * 1.16, o.r * 0.74, 0, 0, 6.283);
          cx2.fill();

          cx2.save();
          cx2.translate(o.x, o.y);
          cx2.rotate(o.rot || 0);

          if (o.kind === 'wall') {
            // 断墙：实体 + 顶面 + 破损锯齿 + 露出的钢筋
            cx2.fillStyle = '#3c362d';
            cx2.fillRect(-o.r, -o.r, o.r * 2, o.r * 2);
            cx2.fillStyle = '#6d6355';
            cx2.fillRect(-o.r + 1.5, -o.r + 1.5, o.r * 2 - 3, o.r * 1.15);
            cx2.fillStyle = '#524a3f';
            cx2.fillRect(-o.r + 3, o.r * 0.12, o.r * 0.95, o.r * 0.72);
            cx2.fillStyle = '#2b261f';
            cx2.beginPath();
            cx2.moveTo(-o.r, -o.r);
            cx2.lineTo(-o.r * 0.34, -o.r);
            cx2.lineTo(-o.r * 0.12, -o.r * 0.52);
            cx2.lineTo(o.r * 0.44, -o.r * 0.82);
            cx2.lineTo(o.r, -o.r * 0.18);
            cx2.lineTo(o.r, -o.r);
            cx2.closePath();
            cx2.fill();
            cx2.strokeStyle = 'rgba(16,12,8,.85)';
            cx2.lineWidth = 1.2 / z;
            cx2.strokeRect(-o.r, -o.r, o.r * 2, o.r * 2);
            cx2.strokeStyle = 'rgba(150,92,52,.8)';
            cx2.lineWidth = 1.5 / z;
            cx2.beginPath();
            cx2.moveTo(-o.r * 0.36, -o.r * 0.56);
            cx2.lineTo(-o.r * 0.52, -o.r * 1.5);
            cx2.moveTo(o.r * 0.2, -o.r * 0.72);
            cx2.lineTo(o.r * 0.44, -o.r * 1.36);
            cx2.stroke();
          } else {
            // 枯树桩：桩体 + 岔枝
            cx2.fillStyle = 'rgba(22,18,9,.92)';
            cx2.beginPath(); cx2.arc(0, 0, o.r * 0.86, 0, 6.283); cx2.fill();
            cx2.fillStyle = '#5d5433';
            cx2.beginPath(); cx2.arc(-o.r * 0.15, -o.r * 0.18, o.r * 0.72, 0, 6.283); cx2.fill();
            cx2.strokeStyle = 'rgba(72,64,37,.95)';
            cx2.lineWidth = 1.8 / z;
            cx2.beginPath();
            cx2.moveTo(0, -o.r * 0.5);
            cx2.lineTo(o.r * 0.92, -o.r * 2.1);
            cx2.moveTo(o.r * 0.3, -o.r * 1.1);
            cx2.lineTo(-o.r * 0.72, -o.r * 1.9);
            cx2.stroke();
          }
          cx2.restore();
        }
      }
    }
  }

  function drawTrail() {
    for (var i = 0; i < G.trail.length; i++) {
      var t = G.trail[i];
      var alpha = t.life * 0.20;
      if (alpha <= 0.008) continue;
      cx2.fillStyle = 'rgba(24,18,12,' + alpha.toFixed(3) + ')';
      var ox = Math.cos(t.a + Math.PI / 2) * CAR.wheel * 0.9;
      var oy = Math.sin(t.a + Math.PI / 2) * CAR.wheel * 0.9;
      cx2.fillRect(t.x + ox - 2, t.y + oy - 2, 4, 4);
      cx2.fillRect(t.x - ox - 2, t.y - oy - 2, 4, 4);
    }
  }

  function drawCans() {
    for (var i = 0; i < G.cans.length; i++) {
      var k = G.cans[i];
      if (k.got) continue;
      var d = dist(k.x, k.y, cam.x, cam.y);
      if (d > 1200) continue;
      cx2.fillStyle = 'rgba(0,0,0,.4)';
      cx2.beginPath(); cx2.ellipse(k.x + 2, k.y + 3, 9, 6, 0, 0, 6.283); cx2.fill();
      cx2.fillStyle = '#3d6f68';
      cx2.fillRect(k.x - 7, k.y - 9, 14, 18);
      cx2.fillStyle = '#8fd0c8';
      cx2.fillRect(k.x - 6, k.y - 8, 12, 4);
      cx2.strokeStyle = 'rgba(8,14,12,.8)';
      cx2.lineWidth = 1 / cam.zoom;
      cx2.strokeRect(k.x - 7, k.y - 9, 14, 18);
    }
  }

  function drawBeacons() {
    var pulse = 0.5 + 0.5 * Math.sin(G.t * 2.4);
    for (var i = 0; i < G.bcn.length; i++) {
      var b = G.bcn[i];
      var d = dist(b.x, b.y, cam.x, cam.y);
      if (d > 2600) continue;
      if (b.lit) {
        // 光柱
        var gr = cx2.createRadialGradient(b.x, b.y, 2, b.x, b.y, 96 + pulse * 26);
        gr.addColorStop(0, 'rgba(232,163,74,.46)');
        gr.addColorStop(0.45, 'rgba(232,163,74,.14)');
        gr.addColorStop(1, 'rgba(232,163,74,0)');
        cx2.fillStyle = gr;
        cx2.beginPath(); cx2.arc(b.x, b.y, 120, 0, 6.283); cx2.fill();
        cx2.fillStyle = '#e8a34a';
        cx2.beginPath(); cx2.arc(b.x, b.y, 7, 0, 6.283); cx2.fill();
        cx2.fillStyle = '#fff2d8';
        cx2.beginPath(); cx2.arc(b.x, b.y, 3, 0, 6.283); cx2.fill();
      } else {
        cx2.strokeStyle = 'rgba(232,163,74,' + (0.34 + pulse * 0.24).toFixed(3) + ')';
        cx2.lineWidth = 2 / cam.zoom;
        cx2.beginPath(); cx2.arc(b.x, b.y, 20 + pulse * 4, 0, 6.283); cx2.stroke();
        cx2.fillStyle = 'rgba(232,163,74,.22)';
        cx2.beginPath(); cx2.arc(b.x, b.y, 9, 0, 6.283); cx2.fill();
        cx2.fillStyle = 'rgba(255,240,214,.7)';
        cx2.beginPath(); cx2.arc(b.x, b.y, 3.4, 0, 6.283); cx2.fill();
      }
    }
  }

  function drawCar() {
    var c = G.car;
    cx2.save();
    cx2.translate(c.x, c.y);
    cx2.rotate(c.a + Math.PI / 2);

    // 影子
    cx2.fillStyle = 'rgba(0,0,0,.46)';
    cx2.beginPath();
    cx2.ellipse(3, 5, CAR.wid * 0.62, CAR.len * 0.56, 0, 0, 6.283);
    cx2.fill();

    var roll = c.roll;
    cx2.rotate(roll * 0.5);

    // 轮胎
    cx2.fillStyle = '#1a1612';
    var w = CAR.wid * 0.5, l = CAR.len * 0.5;
    cx2.fillRect(-w - 3, -l + 6, 7, 14);
    cx2.fillRect(w - 4, -l + 6, 7, 14);
    cx2.fillRect(-w - 3, l - 20, 7, 14);
    cx2.fillRect(w - 4, l - 20, 7, 14);

    // 车身
    cx2.fillStyle = G.dmg < 40 ? '#7a3a24' : '#8f5a2a';
    roundRect(-w, -l, w * 2, l * 2, 7);
    cx2.fill();
    // 明暗
    cx2.fillStyle = 'rgba(255,220,170,.24)';
    roundRect(-w + 2, -l + 3, w - 3, l * 2 - 8, 5);
    cx2.fill();
    // 引擎盖
    cx2.fillStyle = 'rgba(30,20,12,.62)';
    cx2.fillRect(-w + 4, -l + 8, w * 2 - 8, 9);
    // 挡风
    cx2.fillStyle = 'rgba(140,200,220,.62)';
    cx2.beginPath();
    cx2.moveTo(-w + 5, -l + 20);
    cx2.lineTo(w - 5, -l + 20);
    cx2.lineTo(w - 8, -l + 30);
    cx2.lineTo(-w + 8, -l + 30);
    cx2.closePath(); cx2.fill();
    // 驾驶舱
    cx2.fillStyle = 'rgba(22,16,10,.82)';
    roundRect(-w + 6, -l + 32, w * 2 - 12, 12, 3);
    cx2.fill();
    // 车灯
    cx2.fillStyle = '#ffe9b8';
    cx2.fillRect(-w + 3, -l + 1, 6, 4);
    cx2.fillRect(w - 9, -l + 1, 6, 4);
    // 尾灯
    cx2.fillStyle = '#c4402a';
    cx2.fillRect(-w + 3, l - 5, 6, 3);
    cx2.fillRect(w - 9, l - 5, 6, 3);

    cx2.restore();
  }

  function roundRect(x, y, w2, h2, r) {
    cx2.beginPath();
    cx2.moveTo(x + r, y);
    cx2.lineTo(x + w2 - r, y);
    cx2.quadraticCurveTo(x + w2, y, x + w2, y + r);
    cx2.lineTo(x + w2, y + h2 - r);
    cx2.quadraticCurveTo(x + w2, y + h2, x + w2 - r, y + h2);
    cx2.lineTo(x + r, y + h2);
    cx2.quadraticCurveTo(x, y + h2, x, y + h2 - r);
    cx2.lineTo(x, y + r);
    cx2.quadraticCurveTo(x, y, x + r, y);
    cx2.closePath();
  }

  function drawParts() {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      var a = p.life * (p.kind === 'dust' ? 0.34 : 0.9);
      if (a <= 0.01) continue;
      cx2.fillStyle = 'rgba(' + p.col + ',' + a.toFixed(3) + ')';
      cx2.beginPath();
      cx2.arc(p.x, p.y, p.r * (p.kind === 'dust' ? (1.6 - p.life * 0.6) : 1), 0, 6.283);
      cx2.fill();
    }
  }

  function drawLight() {
    var na = nightAmt();
    var storm = G.stormOn ? 1 : 0;
    if (na <= 0.01 && !storm) return;

    if (na > 0.01) {
      // 夜里：整屏压暗，车灯开一个锥形
      cx2.save();
      cx2.globalCompositeOperation = 'multiply';
      var dark = 1 - na * 0.72;
      cx2.fillStyle = 'rgba(' + Math.round(40 * dark) + ',' + Math.round(46 * dark) + ',' + Math.round(70 * dark) + ',1)';
      cx2.fillRect(0, 0, W, H);
      cx2.restore();

      cx2.save();
      cx2.globalCompositeOperation = 'lighter';
      var c = G.car;
      var z = cam.zoom;
      var sx = (c.x - cam.x) * z + W / 2;
      var sy = (c.y - cam.y) * z + H / 2;
      cx2.translate(sx, sy);
      cx2.rotate(c.a);
      var lg = cx2.createRadialGradient(0, 0, 8, 0, 0, 330 * z);
      lg.addColorStop(0, 'rgba(255,226,178,' + (0.34 * na).toFixed(3) + ')');
      lg.addColorStop(0.52, 'rgba(255,214,150,' + (0.14 * na).toFixed(3) + ')');
      lg.addColorStop(1, 'rgba(255,200,130,0)');
      cx2.fillStyle = lg;
      cx2.beginPath();
      cx2.moveTo(0, 0);
      cx2.arc(0, 0, 330 * z, -0.46, 0.46);
      cx2.closePath();
      cx2.fill();
      cx2.restore();
    }

    if (storm) {
      cx2.fillStyle = 'rgba(168,138,96,.26)';
      cx2.fillRect(0, 0, W, H);
      // 沙线
      cx2.strokeStyle = 'rgba(226,204,168,.20)';
      cx2.lineWidth = 1;
      var t = G.t * 420;
      for (var i = 0; i < 46; i++) {
        var yy = (i * 37 + t * 0.6) % H;
        var xx = (i * 131 + t) % (W + 160) - 80;
        cx2.beginPath();
        cx2.moveTo(xx, yy);
        cx2.lineTo(xx + 46 + (i % 5) * 12, yy - 6);
        cx2.stroke();
      }
    }
  }

  function drawVignette() {
    var g = cx2.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.96);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(8,6,4,.40)');
    cx2.fillStyle = g;
    cx2.fillRect(0, 0, W, H);
  }

  function drawMinimap() {
    var R = 62, pad = 14;
    var mx = W - R - pad, my = H - R - pad;
    cx2.save();
    cx2.beginPath(); cx2.arc(mx, my, R, 0, 6.283); cx2.clip();
    cx2.fillStyle = 'rgba(10,7,5,.72)';
    cx2.fillRect(mx - R, my - R, R * 2, R * 2);

    var scale = R / WORLD.radius;
    // 信标
    for (var i = 0; i < G.bcn.length; i++) {
      var b = G.bcn[i];
      var bx = mx + b.x * scale, by = my + b.y * scale;
      cx2.fillStyle = b.lit ? '#e8a34a' : 'rgba(232,163,74,.42)';
      cx2.beginPath(); cx2.arc(bx, by, b.lit ? 3.4 : 2.4, 0, 6.283); cx2.fill();
    }
    // 油桶
    cx2.fillStyle = 'rgba(143,208,200,.6)';
    for (var j = 0; j < G.cans.length; j++) {
      var k = G.cans[j];
      if (k.got) continue;
      cx2.fillRect(mx + k.x * scale - 1, my + k.y * scale - 1, 2, 2);
    }
    // 车
    var c = G.car;
    cx2.save();
    cx2.translate(mx + c.x * scale, my + c.y * scale);
    cx2.rotate(c.a);
    cx2.fillStyle = '#f4eee3';
    cx2.beginPath();
    cx2.moveTo(5, 0); cx2.lineTo(-3, 3.4); cx2.lineTo(-3, -3.4);
    cx2.closePath(); cx2.fill();
    cx2.restore();
    cx2.restore();

    cx2.strokeStyle = 'rgba(232,163,74,.34)';
    cx2.lineWidth = 1.4;
    cx2.beginPath(); cx2.arc(mx, my, R, 0, 6.283); cx2.stroke();
    cx2.strokeStyle = 'rgba(232,163,74,.12)';
    cx2.beginPath(); cx2.arc(mx, my, R * 0.5, 0, 6.283); cx2.stroke();
  }

  function render() {
    if (!cx2) return;
    var c = G.car;

    // 相机跟随 + 速度前瞻 + 抖动
    var zTarget = 1.0 - clamp(Math.sqrt(c.vx * c.vx + c.vy * c.vy) / CAR.maxSpd, 0, 1) * 0.16;
    cam.zoom = lerp(cam.zoom, zTarget, 0.08);
    var lookX = c.vx * 0.42, lookY = c.vy * 0.42;
    cam.x = lerp(cam.x, c.x + lookX, 0.10);
    cam.y = lerp(cam.y, c.y + lookY, 0.10);

    cx2.setTransform(1, 0, 0, 1, 0, 0);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cx2.scale(dpr, dpr);

    var sh = G.shake;
    var shx = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    var shy = sh > 0 ? (Math.random() - 0.5) * sh : 0;

    cx2.save();
    cx2.translate(W / 2 + shx, H / 2 + shy);
    cx2.scale(cam.zoom, cam.zoom);
    cx2.translate(-cam.x, -cam.y);

    drawGround();
    drawTrail();
    drawObstacles();
    drawCans();
    drawBeacons();
    drawParts();
    drawCar();

    cx2.restore();

    drawLight();
    drawVignette();
    drawMinimap();
  }

  function idleRender() {
    if (!cx2) return;
    cam.x = lerp(cam.x, 0, 0.05);
    cam.y = lerp(cam.y, 0, 0.05);
    render();
  }
