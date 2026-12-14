  /* ================= 音频 ================= */
  var AC = null, MG = null, muted = false;

  function initAudio() {
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      AC = new C();
      MG = AC.createGain();
      MG.gain.value = 0.42;
      MG.connect(AC.destination);
    } catch (e) { AC = null; }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!AC || muted) return;
    try {
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, AC.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), AC.currentTime + dur);
      g.gain.setValueAtTime(0.0001, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(gain || 0.2, AC.currentTime + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
      o.connect(g); g.connect(MG);
      o.start(); o.stop(AC.currentTime + dur + 0.02);
    } catch (e) {}
  }

  function noise(dur, gain, hp) {
    if (!AC || muted) return;
    try {
      var n = Math.floor(AC.sampleRate * dur);
      var buf = AC.createBuffer(1, n, AC.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = AC.createBufferSource();
      src.buffer = buf;
      var g = AC.createGain();
      g.gain.value = gain || 0.3;
      var f = AC.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = hp || 400;
      src.connect(f); f.connect(g); g.connect(MG);
      src.start();
    } catch (e) {}
  }

  var SFXMAP = {
    shot: function () { noise(0.11, 0.4, 900); tone(180, 0.09, 'square', 0.22, 60); },
    hit: function () { noise(0.05, 0.22, 1600); tone(620, 0.05, 'triangle', 0.14, 380); },
    miss: function () { noise(0.06, 0.1, 2400); },
    reload: function () { tone(300, 0.05, 'square', 0.1, 190); },
    loaded: function () { tone(520, 0.06, 'square', 0.14, 760); },
    hurt: function () { tone(160, 0.18, 'sawtooth', 0.26, 70); noise(0.12, 0.2, 200); },
    spit: function () { tone(420, 0.12, 'sine', 0.13, 210); },
    down: function () { tone(300, 0.16, 'square', 0.2, 90); noise(0.14, 0.22, 300); },
    bossdown: function () { tone(140, 0.5, 'sawtooth', 0.28, 40); noise(0.4, 0.3, 160); tone(520, 0.3, 'square', 0.16, 90); },
    clear: function () { tone(523, 0.1, 'triangle', 0.2); setTimeout(function () { tone(659, 0.1, 'triangle', 0.2); }, 90); setTimeout(function () { tone(880, 0.2, 'triangle', 0.22); }, 190); },
    over: function () { tone(220, 0.5, 'sawtooth', 0.26, 55); },
    start: function () { tone(392, 0.07, 'square', 0.16); setTimeout(function () { tone(523, 0.07, 'square', 0.16); }, 110); setTimeout(function () { tone(784, 0.12, 'square', 0.18); }, 220); },
    step: function () { noise(0.04, 0.05, 200); }
  };
  function sfx(name) { var f = SFXMAP[name]; if (f) f(); }

  /* ================= 画布 ================= */
  var cv = null, ctx = null, DPR = 1;
  var zbuf = new Float32Array(COLS);
  var camX = 0, camY = 0;

  function initCanvas() {
    cv = document.getElementById('cv');
    if (!cv) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.floor(W * DPR);
    cv.height = Math.floor(H * DPR);
    ctx = cv.getContext('2d');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function mix(hex, k) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    r = Math.min(255, (r * k) | 0); g = Math.min(255, (g * k) | 0); b = Math.min(255, (b * k) | 0);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawWorld(t) {
    var ch = CHAPTERS[G.ch], lv = G.lv, p = G.p;
    ctx.fillStyle = ch.ceil; ctx.fillRect(0, 0, W, H);

    // 视角抖动（走路 + 受击）
    var bob = Math.sin(p.bobT) * 2.2;
    var shakeY = 0;
    if (G.shake > 0) shakeY = (Math.random() - 0.5) * G.shake * 7;
    var horizon = H * 0.5 + bob + shakeY * 0.4;

    // 天花板 / 地面：以地平线为界，上暗下亮，远处收进雾里
    var gTop = ctx.createLinearGradient(0, 0, 0, horizon);
    gTop.addColorStop(0, mix(ch.ceil, 1.55));
    gTop.addColorStop(0.55, mix(ch.ceil, 1.15));
    gTop.addColorStop(1, mix(ch.ceil, 2.1));
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, W, horizon);

    var gBot = ctx.createLinearGradient(0, horizon, 0, H);
    gBot.addColorStop(0, mix(ch.floor, 1.05));
    gBot.addColorStop(0.35, mix(ch.floor, 1.5));
    gBot.addColorStop(1, mix(ch.floor, 2.4));
    ctx.fillStyle = gBot; ctx.fillRect(0, horizon, W, H - horizon);

    // 地平线：远处收口的一条亮边，让空间有底
    ctx.fillStyle = 'rgba(124,196,255,.10)';
    ctx.fillRect(0, horizon - 1.5, W, 3);

    // 地砖：按透视距离画横线，近处密、远处挤在一起
    ctx.strokeStyle = 'rgba(255,255,255,.075)';
    ctx.lineWidth = 1;
    for (var i = 1; i <= 14; i++) {
      var dd = i * 0.62;
      var yy = horizon + (H * 0.5) / dd;
      if (yy > H) break;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
    }

    // 地板纵向缝：从消失点放射出去，随走位横向滑动，制造“往前走”的错觉
    var slide = ((p.x * 0.55 + p.y * 0.32) % 1 + 1) % 1;
    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    for (var gi = -10; gi <= 10; gi++) {
      var gxx = gi - slide;
      var bx = W * 0.5 + gxx * 96;
      ctx.beginPath(); ctx.moveTo(W * 0.5 + gxx * 7, horizon); ctx.lineTo(bx, H); ctx.stroke();
    }

    // 天花板纵向缝：跟地面同一条消失点，上下对称才有“筒子”感
    ctx.strokeStyle = 'rgba(255,255,255,.026)';
    for (var gj = -10; gj <= 10; gj++) {
      var gxj = gj - slide;
      ctx.beginPath();
      ctx.moveTo(W * 0.5 + gxj * 7, horizon);
      ctx.lineTo(W * 0.5 + gxj * 104, -H * 0.4);
      ctx.stroke();
    }

    // 天花板横梁：越往上越稀，把顶上那片空补出结构
    ctx.strokeStyle = 'rgba(255,255,255,.055)';
    ctx.lineWidth = 1.5;
    for (var j = 1; j <= 9; j++) {
      var dj = j * 0.55;
      var yt = horizon - (H * 0.46) / dj;
      if (yt < -20) break;
      ctx.beginPath(); ctx.moveTo(0, yt); ctx.lineTo(W, yt); ctx.stroke();
    }

    // 脚下的地面反光：一团很淡的亮斑，别让近处死黑
    var gr = ctx.createRadialGradient(W * 0.5, H * 0.94, 4, W * 0.5, H * 0.94, W * 0.42);
    gr.addColorStop(0, 'rgba(150,205,255,.055)');
    gr.addColorStop(0.45, 'rgba(150,205,255,.02)');
    gr.addColorStop(1, 'rgba(150,205,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, horizon, W, H - horizon);

    var dirX = Math.cos(p.a), dirY = Math.sin(p.a);
    var planeX = -dirY * 0.66, planeY = dirX * 0.66;
    var wallA = ch.wall[0], wallB = ch.wall[1];

    var prevMX = -1, prevMY = -1;
    for (var col = 0; col < COLS; col++) {
      var cam = 2 * col / COLS - 1;
      var rx = dirX + planeX * cam;
      var ry = dirY + planeY * cam;

      var mapX = p.x | 0, mapY = p.y | 0;
      var ddx = rx === 0 ? 1e30 : Math.abs(1 / rx);
      var ddy = ry === 0 ? 1e30 : Math.abs(1 / ry);
      var stepX, stepY, sdx, sdy;
      if (rx < 0) { stepX = -1; sdx = (p.x - mapX) * ddx; } else { stepX = 1; sdx = (mapX + 1 - p.x) * ddx; }
      if (ry < 0) { stepY = -1; sdy = (p.y - mapY) * ddy; } else { stepY = 1; sdy = (mapY + 1 - p.y) * ddy; }

      var side = 0, hitType = 0, guard = 0;
      while (guard++ < 96) {
        if (sdx < sdy) { sdx += ddx; mapX += stepX; side = 0; }
        else { sdy += ddy; mapY += stepY; side = 1; }
        hitType = cellAt(lv, mapX, mapY);
        if (hitType !== 0) break;
      }
      var perp = side === 0 ? (sdx - ddx) : (sdy - ddy);
      if (perp < 0.02) perp = 0.02;
      zbuf[col] = perp;

      var lineH = H / perp;
      var top = horizon - lineH * 0.5;
      var x0 = col * COLW;

      // 距离雾 + 侧面明暗 + 格子棋盘 + 砖纹
      // 远处不能跟背景同色，否则长走廊尽头直接消失；下限压到 0.55 保住轮廓
      var k = 1.15 / (1 + perp * 0.09);
      if (side === 1) k *= 0.82;
      var grain = 0.9 + ((hash(mapX * 73 + mapY * 151) % 100) / 100) * 0.2;
      var chess = (((mapX + mapY) & 1) ? 1.08 : 0.92);
      var base = side === 0 ? wallA : wallB;
      ctx.fillStyle = mix(base, clamp(k * grain * chess, 0.55, 2.2));
      ctx.fillRect(x0, top, COLW + 0.6, lineH);

      // 每个格子边界留一道缝：长走廊才不会糊成一整片
      if (col > 0 && (mapX !== prevMX || mapY !== prevMY) && perp < 24) {
        ctx.fillStyle = 'rgba(0,0,0,.34)';
        ctx.fillRect(x0 - 1, top, 2, lineH);
      }
      prevMX = mapX; prevMY = mapY;

      // 砖缝：隔一段来一条暗线
      if (perp < 11) {
        ctx.fillStyle = 'rgba(0,0,0,.2)';
        var stepH = Math.max(5, lineH / 5);
        for (var by = top + stepH; by < top + lineH; by += stepH) ctx.fillRect(x0, by, COLW + 0.6, 1);
      }
      // 墙顶霓虹条：远处连成一条发光线，一眼看出这是什么地方
      if (perp < 18) {
        ctx.fillStyle = ch.accent;
        ctx.globalAlpha = clamp(0.86 - perp * 0.028, 0.16, 0.86);
        ctx.fillRect(x0, top, COLW + 0.6, clamp(lineH * 0.022, 1.4, 3));
        ctx.globalAlpha = 1;
      }
      // 墙脚压暗
      ctx.fillStyle = 'rgba(0,0,0,.30)';
      ctx.fillRect(x0, top + lineH - Math.max(1.5, lineH * 0.05), COLW + 0.6, Math.max(1.5, lineH * 0.05));
      // 侧面留一道亮边，让转角看得见
      if (side === 0 && col > 0 && zbuf[col - 1] > perp + 0.6) {
        ctx.fillStyle = 'rgba(255,255,255,.12)';
        ctx.fillRect(x0, top, 1.2, lineH);
      }
      // 接地暗影
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      var shH = Math.min(7, lineH * 0.09);
      ctx.fillRect(x0, top + lineH - shH, COLW + 0.6, shH);
    }

    // 精灵：出口 → 敌人 → 粒子，按远到近
    var sprites = [];
    var ex = lv.exit.x - p.x, ey = lv.exit.y - p.y;
    sprites.push({ kind: 'exit', x: lv.exit.x, y: lv.exit.y, d: ex * ex + ey * ey });
    for (var fi = 0; fi < lv.foes.length; fi++) {
      var f = lv.foes[fi];
      var fdx = f.x - p.x, fdy = f.y - p.y;
      sprites.push({ kind: 'foe', f: f, x: f.x, y: f.y, d: fdx * fdx + fdy * fdy });
    }
    for (var pi = 0; pi < G.parts.length; pi++) {
      var q = G.parts[pi];
      var qdx = q.x - p.x, qdy = q.y - p.y;
      sprites.push({ kind: 'part', q: q, x: q.x, y: q.y, d: qdx * qdx + qdy * qdy });
    }
    sprites.sort(function (a, b) { return b.d - a.d; });

    var invDet = 1 / (planeX * dirY - dirX * planeY);
    for (var si = 0; si < sprites.length; si++) {
      var sp = sprites[si];
      var sx = sp.x - p.x, sy = sp.y - p.y;
      var tX = invDet * (dirY * sx - dirX * sy);
      var tY = invDet * (-planeY * sx + planeX * sy);
      if (tY <= 0.16) continue;
      var scrX = (W / 2) * (1 + tX / tY);
      var size = H / tY;

      if (sp.kind === 'exit') drawExit(scrX, size, horizon, tY);
      else if (sp.kind === 'foe') drawFoe(sp.f, scrX, size, horizon, tY, t);
      else drawPart(sp.q, scrX, size, horizon, tY);
    }

    // 受击红闪
    if (G.p.hurtT > 0) {
      ctx.fillStyle = 'rgba(255,60,80,' + (G.p.hurtT * 1.5) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // 暗角
    var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.86);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    drawGun(t);
    drawCross(t);
    if (G.riteT > 0) drawRite();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function drawExit(scrX, size, horizon, tY) {
    var open = aliveCount() === 0;
    var h = size * 0.86, w = size * 0.44;
    var alpha = clamp(1.4 / tY, 0.12, 1);
    var x = scrX - w / 2, y = horizon - h * 0.5;
    var col = G.lv.exit.x, cy = G.lv.exit.y;
    // 逐列遮挡
    var c0 = Math.max(0, Math.floor((x) / COLW)), c1 = Math.min(COLS - 1, Math.floor((x + w) / COLW));
    var vis = false;
    for (var c = c0; c <= c1; c++) if (zbuf[c] > tY) { vis = true; break; }
    if (!vis) return;
    ctx.globalAlpha = alpha;
    if (open) {
      var gg = ctx.createLinearGradient(0, y, 0, y + h);
      gg.addColorStop(0, 'rgba(124,232,164,.34)');
      gg.addColorStop(1, 'rgba(124,232,164,.04)');
      ctx.fillStyle = gg; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#7ce8a4'; ctx.lineWidth = Math.max(1, size * 0.012);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'rgba(124,232,164,.9)';
      var pulse = 0.4 + 0.3 * Math.sin(G.t * 4);
      ctx.globalAlpha = alpha * pulse;
      ctx.fillRect(x + w * 0.44, y + h * 0.34, w * 0.12, h * 0.32);
    } else {
      ctx.fillStyle = 'rgba(90,46,52,.5)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,107,129,.55)'; ctx.lineWidth = Math.max(1, size * 0.01);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'rgba(255,107,129,.8)';
      ctx.fillRect(x + w * 0.2, y + h * 0.46, w * 0.6, Math.max(1, h * 0.03));
    }
    ctx.globalAlpha = 1;
  }

  function drawFoe(f, scrX, size, horizon, tY, t) {
    if (f.dead) {
      var dt2 = f.deadT || 0;
      if (dt2 > 0.5) return;
    }
    var h = size * f.h, w = size * f.r * 2.1;
    var x = scrX - w / 2;
    var c0 = Math.max(0, Math.floor(x / COLW)), c1 = Math.min(COLS - 1, Math.floor((x + w) / COLW));
    var vis = false;
    for (var c = c0; c <= c1; c++) if (zbuf[c] > tY) { vis = true; break; }
    if (!vis) return;

    var alpha = clamp(1.6 / tY, 0.2, 1);
    ctx.globalAlpha = f.dead ? alpha * (1 - (f.deadT || 0) / 0.5) : alpha;

    var body, dark, glow;
    if (f.type === 'boss') { body = '#7443b0'; dark = '#231338'; glow = '#e0a8ff'; }
    else if (f.type === 'brute') { body = '#9a5a28'; dark = '#32200e'; glow = '#ffb45c'; }
    else if (f.type === 'spitter') { body = '#37854f'; dark = '#0f2a19'; glow = '#8dffae'; }
    else { body = '#a8383f'; dark = '#2e0d12'; glow = '#ffcf6b'; }
    if (f.hitT > 0) { body = '#ffffff'; glow = '#ffffff'; }

    var cx = scrX, baseY = horizon + size * 0.5;
    var wob = Math.sin(f.t * 6 + f.wob) * w * 0.045;
    var bw = w * 0.66;

    // 接地影
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY, bw * 0.62, Math.max(1, size * 0.026), 0, 0, 6.2832);
    ctx.fill();

    // 腿
    ctx.fillStyle = dark;
    ctx.fillRect(cx - bw * 0.34 + wob, baseY - h * 0.32, bw * 0.24, h * 0.32);
    ctx.fillRect(cx + bw * 0.10 + wob, baseY - h * 0.32, bw * 0.24, h * 0.32);
    // 靴
    ctx.fillStyle = '#0c0f14';
    ctx.fillRect(cx - bw * 0.38 + wob, baseY - h * 0.06, bw * 0.30, h * 0.06);
    ctx.fillRect(cx + bw * 0.08 + wob, baseY - h * 0.06, bw * 0.30, h * 0.06);

    // 外轮廓（放大一号的暗色剪影，让怪从墙面上跳出来）
    ctx.fillStyle = '#05070a';
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.60 + wob, baseY - h * 0.26);
    ctx.lineTo(cx - bw * 0.50 + wob, baseY - h * 0.78);
    ctx.lineTo(cx + bw * 0.50 + wob, baseY - h * 0.78);
    ctx.lineTo(cx + bw * 0.60 + wob, baseY - h * 0.26);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - bw * 0.36 + wob, baseY - h * 0.99, bw * 0.72, h * 0.24);

    // 躯干（肩宽腰窄）
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.54 + wob, baseY - h * 0.28);
    ctx.lineTo(cx - bw * 0.44 + wob, baseY - h * 0.76);
    ctx.lineTo(cx + bw * 0.44 + wob, baseY - h * 0.76);
    ctx.lineTo(cx + bw * 0.54 + wob, baseY - h * 0.28);
    ctx.closePath(); ctx.fill();

    // 躯干分面：左暗右亮
    ctx.fillStyle = 'rgba(0,0,0,.46)';
    ctx.beginPath();
    ctx.moveTo(cx - bw * 0.54 + wob, baseY - h * 0.28);
    ctx.lineTo(cx - bw * 0.44 + wob, baseY - h * 0.76);
    ctx.lineTo(cx + wob, baseY - h * 0.76);
    ctx.lineTo(cx + wob, baseY - h * 0.28);
    ctx.closePath(); ctx.fill();

    // 胸甲纹
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.fillRect(cx - bw * 0.06 + wob, baseY - h * 0.70, bw * 0.12, h * 0.34);

    // 肩
    ctx.fillStyle = dark;
    ctx.fillRect(cx - bw * 0.56 + wob, baseY - h * 0.78, bw * 0.20, h * 0.16);
    ctx.fillRect(cx + bw * 0.36 + wob, baseY - h * 0.78, bw * 0.20, h * 0.16);

    // 手臂
    ctx.fillStyle = body;
    ctx.fillRect(cx - bw * 0.62 + wob, baseY - h * 0.62, bw * 0.16, h * 0.34);
    ctx.fillRect(cx + bw * 0.46 + wob, baseY - h * 0.62, bw * 0.16, h * 0.34);

    // 头
    ctx.fillStyle = dark;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cx - bw * 0.30 + wob, baseY - h * 0.96, bw * 0.60, h * 0.21, w * 0.04);
    else ctx.rect(cx - bw * 0.30 + wob, baseY - h * 0.96, bw * 0.60, h * 0.21);
    ctx.fill();

    // 护目镜（唯一的高光，一眼看到它盯你）
    var eyeY = baseY - h * 0.88, eyeH = Math.max(1.1, h * 0.05);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(cx - bw * 0.26 + wob, eyeY - 1, bw * 0.52, eyeH + 2);
    ctx.fillStyle = glow;
    if (f.alert) {
      ctx.globalAlpha = alpha * (0.6 + 0.4 * Math.sin(f.t * 12));
      ctx.fillRect(cx - bw * 0.24 + wob, eyeY, bw * 0.48, eyeH);
      ctx.globalAlpha = alpha;
    } else {
      ctx.fillRect(cx - bw * 0.24 + wob, eyeY, bw * 0.48, eyeH * 0.7);
    }

    // 血条
    if (f.hp < f.maxHp && !f.dead) {
      var bwid = bw * 0.86, bh = Math.max(1.4, h * 0.03);
      var bx = cx - bwid / 2, by = baseY - h - bh * 2.6;
      ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fillRect(bx, by, bwid, bh);
      ctx.fillStyle = '#ff6b81'; ctx.fillRect(bx, by, bwid * (f.hp / f.maxHp), bh);
    }
    ctx.globalAlpha = 1;
  }
  function drawPart(q, scrX, size, horizon, tY) {
    var s = Math.max(1, size * q.s);
    var y = horizon + size * 0.5 - size * 0.34;
    var c = Math.max(0, Math.min(COLS - 1, (scrX / COLW) | 0));
    if (zbuf[c] < tY) return;
    ctx.globalAlpha = clamp(1 - q.t / q.life, 0, 1) * clamp(1.6 / tY, 0.2, 1);
    ctx.fillStyle = q.col;
    ctx.fillRect(scrX - s / 2, y, s, s);
    ctx.globalAlpha = 1;
  }

  /* ---------- 枪 ---------- */
  function drawGun(t) {
    var p = G.p;
    var bobX = Math.sin(p.bobT * 0.55) * 7;
    var bobY = Math.abs(Math.cos(p.bobT * 0.55)) * 6;
    var rec = p.fireT > 0 ? (p.fireT / FIRE_COOL) * 16 : 0;
    var reload = p.reloadT > 0 ? Math.sin((1 - p.reloadT / RELOAD_T) * Math.PI) : 0;
    var cx = W * 0.70 + bobX;
    var by = H + 14 + bobY + rec + reload * 52;

    ctx.save();
    ctx.translate(cx, by);
    ctx.rotate(-0.25 + reload * 0.16);

    // 枪管（粗，带分色）
    ctx.fillStyle = '#3f4e63';
    ctx.fillRect(-11, -186, 22, 116);
    ctx.fillStyle = 'rgba(0,0,0,.52)';
    ctx.fillRect(-11, -186, 6, 116);
    ctx.fillStyle = 'rgba(0,0,0,.46)';
    ctx.fillRect(6, -186, 5, 116);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.fillRect(-2, -184, 3, 110);
    // 枪口制退器
    ctx.fillStyle = '#151c26'; ctx.fillRect(-16, -196, 32, 12);
    ctx.fillStyle = '#4e6280'; ctx.fillRect(-16, -196, 32, 3);
    ctx.fillStyle = '#0a0f16'; ctx.fillRect(-13, -190, 26, 4);

    // 护木 + 散热孔
    ctx.fillStyle = '#28323f';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-23, -112, 46, 70, 7); else ctx.rect(-23, -112, 46, 70);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    for (var hk = 0; hk < 4; hk++) ctx.fillRect(-15, -103 + hk * 16, 30, 6);
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    ctx.fillRect(-23, -112, 5, 70);
    // 护木下方的握持手
    ctx.fillStyle = '#3c4c60';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-26, -78, 18, 34, 5); else ctx.rect(-26, -78, 18, 34);
    ctx.fill();

    // 机匣
    ctx.fillStyle = '#2c3747';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-31, -58, 62, 92, 9); else ctx.rect(-31, -58, 62, 92);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(-28, -54, 8, 82);
    ctx.fillStyle = 'rgba(0,0,0,.46)';
    ctx.fillRect(21, -54, 7, 82);
    // 抛壳口
    ctx.fillStyle = '#0b0f16'; ctx.fillRect(-4, -48, 21, 13);
    ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(-4, -48, 21, 2);

    // 弹匣
    ctx.fillStyle = '#202a37';
    ctx.beginPath();
    ctx.moveTo(-22, 30); ctx.lineTo(19, 30); ctx.lineTo(27, 104); ctx.lineTo(-13, 104); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(-15, 40, 7, 58);

    // 握把 + 手
    ctx.fillStyle = '#1b2430';
    ctx.beginPath();
    ctx.moveTo(21, 24); ctx.lineTo(50, 13); ctx.lineTo(61, 92); ctx.lineTo(32, 103); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#43566e';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(23, 12, 37, 76, 9); else ctx.rect(23, 12, 37, 76);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.46)';
    for (var fg = 0; fg < 3; fg++) ctx.fillRect(25, 24 + fg * 19, 33, 5);
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    ctx.fillRect(23, 12, 6, 76);

    // 瞄具
    ctx.fillStyle = '#151c26';
    ctx.fillRect(-5, -70, 10, 16);
    ctx.fillStyle = '#7cc4ff';
    ctx.fillRect(-2, -73, 4, 5);

    // 枪口火焰
    if (p.muzzle > 0) {
      var m = p.muzzle / 0.07;
      ctx.globalAlpha = m;
      ctx.fillStyle = 'rgba(255,182,68,.85)';
      ctx.beginPath(); ctx.ellipse(0, -208, 26 * m, 44 * m, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,251,228,.95)';
      ctx.beginPath(); ctx.ellipse(0, -208, 11 * m, 22 * m, 0, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 换弹提示环
    if (p.reloadT > 0) {
      ctx.strokeStyle = 'rgba(255,209,102,.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.62, 26, -Math.PI / 2, -Math.PI / 2 + (1 - p.reloadT / RELOAD_T) * 6.2832);
      ctx.stroke();
    }
    // 曳光
    for (var i = 0; i < G.tracers.length; i++) {
      var tr = G.tracers[i];
      var aa = clamp(tr.t / 0.09, 0, 1);
      ctx.globalAlpha = aa * 0.75;
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2, H * 0.58);
      ctx.lineTo(W / 2 + (Math.random() - 0.5) * 8, H * 0.5 + (Math.random() - 0.5) * 8);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  function drawCross(t) {
    var cx = W / 2, cy = H * 0.5;
    var spread = 5 + (G.p.fireT > 0 ? 6 : 0) + (G.p.bobT % 6.2832 > 3 ? 1 : 0);
    ctx.strokeStyle = 'rgba(233,238,248,.82)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - spread - 5, cy); ctx.lineTo(cx - spread, cy);
    ctx.moveTo(cx + spread, cy); ctx.lineTo(cx + spread + 5, cy);
    ctx.moveTo(cx, cy - spread - 5); ctx.lineTo(cx, cy - spread);
    ctx.moveTo(cx, cy + spread); ctx.lineTo(cx, cy + spread + 5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(233,238,248,.9)';
    ctx.fillRect(cx - 0.8, cy - 0.8, 1.6, 1.6);
  }

  function drawRite() {
    var n = Math.ceil(G.riteT / 0.3833);
    var frac = 1 - (G.riteT % 0.3833) / 0.3833;
    var txt = n <= 0 ? 'GO' : String(n);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = clamp(frac * 1.6, 0, 1);
    ctx.font = 'bold 84px ui-monospace,monospace';
    ctx.fillStyle = '#7cc4ff';
    ctx.shadowColor = 'rgba(124,196,255,.7)'; ctx.shadowBlur = 26;
    ctx.fillText(txt, W / 2, H * 0.42);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.font = '11px ui-monospace,monospace';
    ctx.fillStyle = 'rgba(149,163,189,.85)';
    ctx.fillText('清空这一层', W / 2, H * 0.42 + 62);
    ctx.restore();
  }

  function render(t) {
    if (!ctx) return;
    if (G.lv) drawWorld(t);
    else idleRender();
  }

  function idleRender() {
    if (!ctx) return;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#101a28'); g.addColorStop(1, '#05080d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 46; i++) {
      var y = (i * 41 + (G.t * 9) % 41) % H;
      ctx.globalAlpha = 0.08 + (i % 5) * 0.025;
      ctx.fillStyle = '#7cc4ff';
      ctx.fillRect((i * 101) % W, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
