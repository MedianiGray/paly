
  /* ------------------------------------------------------------------
     17. 音频：全部现场合成，没有一个音频文件
     ------------------------------------------------------------------ */
  var AC = null, master = null, muted = false, musicT = 0, musicOn = true;

  function initAudio() {
    if (AC) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      AC = new Ctx();
      master = AC.createGain();
      master.gain.value = 0.34;
      master.connect(AC.destination);
    } catch (e) { AC = null; }
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!AC || muted) return;
    try {
      var t0 = AC.currentTime + (delay || 0);
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.2, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }

  function noise(dur, gain, hp) {
    if (!AC || muted) return;
    try {
      var n = Math.floor(AC.sampleRate * dur);
      var buf = AC.createBuffer(1, n, AC.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      var src = AC.createBufferSource(); src.buffer = buf;
      var f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 400;
      var g = AC.createGain(); g.gain.value = gain || 0.12;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
    } catch (e) {}
  }

  function sfx(name) {
    if (!AC || muted) return;
    switch (name) {
      case 'jump':    tone(430, 0.11, 'square', 0.16, 720); break;
      case 'djump':   tone(560, 0.10, 'triangle', 0.15, 880); break;
      case 'wall':    tone(300, 0.09, 'sawtooth', 0.13, 520); break;
      case 'dash':    noise(0.16, 0.14, 900); tone(220, 0.14, 'sawtooth', 0.10, 660); break;
      case 'land':    noise(0.06, 0.07, 260); break;
      case 'star':    tone(880, 0.07, 'triangle', 0.16, 1320); tone(1320, 0.09, 'triangle', 0.12, 1760, 0.05); break;
      case 'gem':     tone(660, 0.08, 'square', 0.14, 990); tone(990, 0.1, 'square', 0.11, 1480, 0.06); break;
      case 'hurt':    noise(0.2, 0.16, 200); tone(180, 0.2, 'sawtooth', 0.14, 80); break;
      case 'shoot':   tone(760, 0.05, 'square', 0.07, 420); break;
      case 'stomp':   tone(180, 0.13, 'square', 0.18, 90); noise(0.1, 0.1, 180); break;
      case 'crumble': noise(0.14, 0.1, 300); break;
      case 'bossdown':tone(220, 0.3, 'sawtooth', 0.16, 60); tone(330, 0.34, 'square', 0.12, 80, 0.06); break;
      case 'start':   tone(440, 0.1, 'triangle', 0.13, 660); tone(660, 0.12, 'triangle', 0.11, 880, 0.09); break;
      case 'win':     tone(523, 0.1, 'triangle', 0.15, 784); tone(784, 0.12, 'triangle', 0.13, 1046, 0.1); tone(1046, 0.18, 'triangle', 0.12, 1318, 0.2); break;
      case 'over':    tone(300, 0.2, 'sawtooth', 0.14, 120); tone(200, 0.3, 'sawtooth', 0.11, 70, 0.14); break;
    }
  }

  // 极简背景：三音循环，速度随章节走
  function stepMusic(dt) {
    if (!AC || muted || !musicOn) return;
    musicT -= dt;
    if (musicT > 0) return;
    musicT = 0.42 - G.ch * 0.03;
    var scale = [220, 261.6, 293.7, 349.2, 392, 466.2, 523.3];
    var base = scale[(G.ch + 1) % scale.length];
    var step = Math.floor(G.t * 1.9) % 4;
    var note = base * (1 + (step % 2 ? 0.25 : 0));
    tone(note, 0.3, 'sine', 0.035, note * 1.002);
  }

  /* ------------------------------------------------------------------
     18. 渲染
     ------------------------------------------------------------------ */
  var cv, ctx, DPR = 1, camX = 0, camY = 0, camTargetY = 0;
  var cvsW = VW, cvsH = VH;

  // 直接把镜头摆到位，不走插值：进关第一帧就得看见人
  function snapCamera() {
    if (!G.st || !G.lv) return;
    camX = clamp(G.st.x + PW / 2 - VW / 2, 0, Math.max(0, WORLD_W - VW));
    camY = clamp(G.st.y + PH / 2 - VH * 0.58, -80, Math.max(-80, G.lv.H - VH + 120));
  }

  function initCanvas() {
    cv = document.getElementById('cv');
    if (!cv) return;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.floor(VW * DPR);
    cv.height = Math.floor(VH * DPR);
    ctx = cv.getContext('2d');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function bgStars(seed) {
    // 背景星点位置由种子决定，切关也跟着换
    var arr = [], r = mkRand(seed);
    for (var i = 0; i < 90; i++) {
      arr.push({ x: r() * VW, y: r() * VH * 2, s: 0.5 + r() * 1.6, a: 0.15 + r() * 0.55, p: r() * 6.283 });
    }
    return arr;
  }
  var starsBg = null, starsBgSeed = -1;

  function drawBg(t) {
    if (!ctx) return;
    var cfg = CHAPTERS[G.ch];
    // 天空
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, cfg.sky[1]);
    g.addColorStop(0.55, cfg.sky[0]);
    g.addColorStop(1, '#05080d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);

    // 塔身：楼层横线 + 壁柱。视差 0.22，让"往上"这件事有参照物
    (function () {
      ctx.save();
      ctx.strokeStyle = cfg.accent;
      ctx.globalAlpha = 0.085;
      ctx.lineWidth = 1;
      var fy = 96 - ((camY * 0.22) % 96);
      for (var yy = fy - 96; yy < VH + 96; yy += 96) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(yy) + 0.5);
        ctx.lineTo(VW, Math.round(yy) + 0.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.13;
      for (var c2 = 0; c2 < 3; c2++) {
        var px2 = 54 + c2 * 186;
        var g2 = ctx.createLinearGradient(px2, 0, px2 + 7, 0);
        g2.addColorStop(0, 'rgba(0,0,0,0)');
        g2.addColorStop(0.45, cfg.accent);
        g2.addColorStop(0.55, cfg.accent);
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(px2, 0, 7, VH);
      }
      ctx.restore();
    })();

    if (!starsBg || starsBgSeed !== G.lv.parallaxSeed) {
      starsBg = bgStars(G.lv.parallaxSeed);
      starsBgSeed = G.lv.parallaxSeed;
    }
    // 星点（视差 0.08）
    var off = camY * 0.08;
    ctx.save();
    for (var i = 0; i < starsBg.length; i++) {
      var s = starsBg[i];
      var sy = ((s.y - off) % (VH * 2) + VH * 2) % (VH * 2) - VH * 0.5;
      var tw = 0.55 + 0.45 * Math.sin(t * 1.6 + s.p);
      ctx.globalAlpha = s.a * tw;
      ctx.fillStyle = '#cfe8ff';
      ctx.fillRect(s.x, sy, s.s, s.s);
    }
    ctx.restore();

    // 远景塔身：几条竖线，视差 0.18
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.strokeStyle = cfg.accent;
    ctx.lineWidth = 1;
    var voff = camY * 0.18;
    for (var k = 0; k < 9; k++) {
      var x = (k * 61 + 13) % VW;
      var y0 = ((k * 137 - voff) % (VH + 200) + VH + 200) % (VH + 200) - 100;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + 120 + (k % 3) * 40);
      ctx.stroke();
    }
    ctx.restore();

    // 章节风格层
    if (cfg.bg === 'grid') {
      ctx.save(); ctx.globalAlpha = 0.06; ctx.strokeStyle = cfg.accent; ctx.lineWidth = 1;
      var gy = (camY * 0.3) % 48;
      for (var yy = -48; yy < VH + 48; yy += 48) {
        ctx.beginPath(); ctx.moveTo(0, yy - gy); ctx.lineTo(VW, yy - gy); ctx.stroke();
      }
      for (var xx = 0; xx < VW; xx += 48) {
        ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, VH); ctx.stroke();
      }
      ctx.restore();
    } else if (cfg.bg === 'aurora') {
      ctx.save();
      for (var a = 0; a < 3; a++) {
        var gr = ctx.createLinearGradient(0, VH * 0.1 + a * 80, VW, VH * 0.3 + a * 80);
        gr.addColorStop(0, 'rgba(159,232,255,0)');
        gr.addColorStop(0.5, 'rgba(159,232,255,' + (0.04 - a * 0.01) + ')');
        gr.addColorStop(1, 'rgba(159,232,255,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(0, VH * 0.08 + a * 70 + Math.sin(t * 0.4 + a) * 8, VW, 110);
      }
      ctx.restore();
    } else if (cfg.bg === 'void') {
      ctx.save();
      ctx.globalAlpha = 0.1;
      var rr = mkRand(77);
      for (var v = 0; v < 26; v++) {
        var vx = rr() * VW, vy = rr() * VH;
        ctx.fillStyle = '#c49bff';
        ctx.beginPath();
        ctx.arc(vx, vy, 14 + rr() * 34, 0, 6.283);
        ctx.fill();
      }
      ctx.restore();
    } else if (cfg.bg === 'core') {
      ctx.save();
      ctx.globalAlpha = 0.09 + 0.03 * Math.sin(t * 1.3);
      var cg = ctx.createRadialGradient(VW / 2, VH * 0.75, 20, VW / 2, VH * 0.75, VW * 0.8);
      cg.addColorStop(0, 'rgba(255,143,143,.75)');
      cg.addColorStop(1, 'rgba(255,143,143,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();
    }

    // 底部积雾：让"下面很深"看得见，同时托住画面
    var fog = ctx.createLinearGradient(0, VH * 0.52, 0, VH);
    fog.addColorStop(0, 'rgba(5,8,13,0)');
    fog.addColorStop(1, 'rgba(5,8,13,.82)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, VH * 0.52, VW, VH * 0.48);
  }

  // 圆角矩形（自写，不依赖任何库）
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  var KIND_STYLE = {
    solid:   { fill: '#2b3a52', top: '#4a6488', edge: '#1b2637', r: 5 },
    oneway:  { fill: '#22384f', top: '#3f7ba8', edge: '#16283a', r: 4 },
    crumble: { fill: '#4a3620', top: '#8a6531', edge: '#2e2113', r: 4 },
    move:    { fill: '#1d4a41', top: '#3f9a86', edge: '#123029', r: 5 },
    ice:     { fill: '#2a4759', top: '#8fd8f0', edge: '#1a2e3a', r: 4 },
    bounce:  { fill: '#4a1f42', top: '#c15aa4', edge: '#2e1329', r: 6 }
  };

  function drawPlat(p, t, inView) {
    var pp = platPos(p, t);
    if (!inView(pp.x, pp.y, p.w, p.h)) return;
    var st = KIND_STYLE[p.kind] || KIND_STYLE.solid;
    var sx = pp.x - camX, sy = pp.y - camY;

    // 底部投影，让平台有厚度
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    rr(sx + 2, sy + p.h - 2, p.w - 4, 6, 3);
    ctx.fill();
    cu(ctx, st.fill, st.edge, sx, sy, p.w, p.h, st.r);
    // 顶面高光
    ctx.fillStyle = st.top;
    rr(sx + 2, sy + 1, p.w - 4, 3.5, 2);
    ctx.fill();
    // 两端封边：像砌上去的砖头，而不是一块浮着的色块
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = st.top;
    ctx.fillRect(sx + 1.5, sy + 2, 2, p.h - 4);
    ctx.fillRect(sx + p.w - 3.5, sy + 2, 2, p.h - 4);
    ctx.globalAlpha = 1;

    if (p.kind === 'crumble') {
      // 裂纹随计时变亮
      var warn = p.crumbleT > 0 ? 1 : 0;
      ctx.strokeStyle = warn ? 'rgba(255,140,90,.85)' : 'rgba(255,180,110,.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx + p.w * 0.25, sy + 2); ctx.lineTo(sx + p.w * 0.33, sy + p.h - 2);
      ctx.moveTo(sx + p.w * 0.62, sy + 1); ctx.lineTo(sx + p.w * 0.55, sy + p.h - 1);
      ctx.stroke();
    } else if (p.kind === 'move') {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = st.top;
      ctx.fillRect(sx + 4, sy + p.h + 3, p.w - 8, 1.5);
      ctx.globalAlpha = 1;
    } else if (p.kind === 'ice') {
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#dff6ff';
      ctx.fillRect(sx + 5, sy + 2, p.w * 0.32, 1.6);
      ctx.globalAlpha = 1;
    }
  }

  function cu(c, fill, edge, x, y, w, h, r) {
    c.fillStyle = fill; rr(x, y, w, h, r); c.fill();
    c.strokeStyle = edge; c.lineWidth = 1; rr(x + 0.5, y + 0.5, w - 1, h - 1, r); c.stroke();
  }

  function drawHazards(t) {
    var hz = G.lv.hazs;
    for (var i = 0; i < hz.length; i++) {
      var h = hz[i];
      var sx = h.x - camX, sy = h.y - camY;
      if (sx < -60 || sx > VW + 60 || sy < -80 || sy > VH + 80) continue;

      if (h.kind === 'spike') {
        ctx.fillStyle = '#ff6b7a';
        var teeth = Math.max(1, Math.floor(h.w / 10));
        var tw = h.w / teeth;
        ctx.beginPath();
        for (var k = 0; k < teeth; k++) {
          ctx.moveTo(sx + k * tw, sy + h.h);
          ctx.lineTo(sx + k * tw + tw / 2, sy);
          ctx.lineTo(sx + (k + 1) * tw, sy + h.h);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,107,122,.35)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(sx, sy + h.h + 1); ctx.lineTo(sx + h.w, sy + h.h + 1); ctx.stroke();
      } else if (h.kind === 'saw') {
        var cx2 = sx + h.w / 2, cy2 = sy + h.h / 2;
        ctx.save();
        ctx.translate(cx2, cy2);
        ctx.rotate(h.ang || 0);
        ctx.fillStyle = '#ffa06b';
        ctx.beginPath();
        for (var s = 0; s < 10; s++) {
          var ag = s / 10 * 6.283;
          var rd = s % 2 ? 8 : 14;
          ctx.lineTo(Math.cos(ag) * rd, Math.sin(ag) * rd);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2a1a12';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, 6.283); ctx.fill();
        ctx.restore();
      } else if (h.kind === 'laser') {
        var on = h.on;
        ctx.globalAlpha = on ? 0.9 : 0.16;
        ctx.fillStyle = on ? '#ffd166' : '#7a6a3c';
        ctx.fillRect(sx, sy, h.w, h.h);
        if (on) {
          ctx.globalAlpha = 0.28;
          ctx.fillRect(sx - 3, sy, h.w + 6, h.h);
        }
        ctx.globalAlpha = 1;
        // 发射器
        ctx.fillStyle = '#3a3220';
        ctx.fillRect(sx - 2, sy - 5, h.w + 4, 5);
        ctx.fillRect(sx - 2, sy + h.h, h.w + 4, 5);
      }
    }
  }

  function drawCollect(t) {
    var lv = G.lv;
    for (var i = 0; i < lv.stars.length; i++) {
      var s = lv.stars[i];
      if (s.got) continue;
      var sx = s.x - camX, sy = s.y - camY + Math.sin(t * 2.4 + s.ph) * 4;
      if (sx < -30 || sx > VW + 30 || sy < -30 || sy > VH + 30) continue;
      // 光晕
      var g = ctx.createRadialGradient(sx, sy, 1, sx, sy, 16);
      g.addColorStop(0, 'rgba(255,209,102,.5)');
      g.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 16, 0, 6.283); ctx.fill();
      // 五角星
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.sin(t * 1.4 + s.ph) * 0.25);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      for (var k = 0; k < 10; k++) {
        var ang = -Math.PI / 2 + k * Math.PI / 5;
        var rad = k % 2 ? 3.6 : 8.4;
        ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    for (var j = 0; j < lv.gems.length; j++) {
      var gm = lv.gems[j];
      if (gm.got) continue;
      var gx = gm.x - camX, gy = gm.y - camY + Math.sin(t * 1.8 + gm.ph) * 3;
      if (gx < -30 || gx > VW + 30 || gy < -30 || gy > VH + 30) continue;
      ctx.save(); ctx.translate(gx, gy); ctx.rotate(t * 1.2 + gm.ph);
      ctx.fillStyle = '#ff86b3';
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(7, 0); ctx.lineTo(0, 8); ctx.lineTo(-7, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
  }

  function drawFoes(t) {
    var fs = G.lv.foes;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (!f.alive) continue;
      var sx = f.x - camX, sy = f.y - camY;
      if (sx < -60 || sx > VW + 60 || sy < -60 || sy > VH + 60) continue;

      if (f.type === 'walker') {
        cu(ctx, '#3a4454', '#8b98a5', sx, sy, f.w, f.h, 5);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(sx + (f.dir > 0 ? f.w - 8 : 4), sy + 6, 3, 3);
      } else if (f.type === 'flyer') {
        cu(ctx, '#20404f', '#9fe8ff', sx, sy, f.w, f.h, 8);
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 7);
        ctx.fillStyle = '#9fe8ff';
        ctx.fillRect(sx - 3, sy + 5, 4, 6);
        ctx.fillRect(sx + f.w - 1, sy + 5, 4, 6);
        ctx.globalAlpha = 1;
      } else if (f.type === 'jumper') {
        cu(ctx, '#4a2a3a', '#ff86b3', sx, sy, f.w, f.h, 6);
      } else if (f.type === 'chaser') {
        cu(ctx, '#2e2340', '#c49bff', sx, sy, f.w, f.h, 7);
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#c49bff';
        ctx.beginPath(); ctx.arc(sx + f.w / 2, sy + f.h / 2, f.w * 0.9, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (f.type === 'shooter' || f.type === 'turret') {
        cu(ctx, '#3a2228', '#ff8f8f', sx, sy, f.w, f.h, 5);
        ctx.fillStyle = f.cd < 0.35 ? '#ff6b7a' : '#7a4a50';
        ctx.beginPath(); ctx.arc(sx + f.w / 2, sy + f.h / 2, 3, 0, 6.283); ctx.fill();
      }
    }
  }

  function drawBoss(t) {
    var bs = G.lv.boss;
    if (!bs || !bs.alive) return;
    var sx = bs.x - camX, sy = bs.y - camY;
    var pulse = 1 + Math.sin(t * 3.2) * 0.04;
    ctx.save();
    ctx.translate(sx, sy);
    // 外圈
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, 0, 40 * pulse, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
    // 本体
    var hurt = bs.hurtT > 0;
    ctx.fillStyle = hurt ? '#fff0c0' : '#2a1f10';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var k = 0; k < 8; k++) {
      var ag = k / 8 * 6.283 + t * 0.4;
      var rd = k % 2 ? 24 : 30;
      ctx.lineTo(Math.cos(ag) * rd, Math.sin(ag) * rd);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 眼
    ctx.fillStyle = '#ff6b7a';
    ctx.beginPath(); ctx.arc(-7, -4, 3.4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -4, 3.4, 0, 6.283); ctx.fill();
    ctx.restore();

    // 血条
    var bw = 300, bx = VW / 2 - bw / 2, by = 40;
    ctx.fillStyle = 'rgba(10,14,20,.8)';
    rr(bx - 3, by - 3, bw + 6, 14, 7); ctx.fill();
    ctx.fillStyle = '#2a1f10';
    rr(bx, by, bw, 8, 4); ctx.fill();
    ctx.fillStyle = '#ffd166';
    rr(bx, by, bw * (bs.hp / bs.maxHp), 8, 4); ctx.fill();
    ctx.font = '10px ui-monospace,monospace';
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText('守顶的 · ' + CHAPTERS[G.ch].name, VW / 2, by - 8);
    ctx.textAlign = 'left';
  }

  function drawPlayer(t) {
    var st = G.st;
    if (!st) return;
    var sx = st.x - camX, sy = st.y - camY;
    var blink = st.invul > 0 && Math.floor(st.invul * 14) % 2 === 0;

    // 拖尾
    if (st.trail.length > 1) {
      for (var i = 0; i < st.trail.length; i++) {
        var tr = st.trail[i];
        var a = (i / st.trail.length) * 0.22;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#7cc4ff';
        ctx.fillRect(tr.x - camX + 4, tr.y - camY + 4, PW - 8, PH - 8);
      }
      ctx.globalAlpha = 1;
    }

    if (blink) return;

    // 脚下影子：贴着落点，不是贴着人
    if (st.onGround) {
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(sx + PW / 2, sy + PH + 2, PW * 0.58, 3.4, 0, 0, 6.283);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 身体
    var sq = st.squash > 0 ? st.squash : 0;
    var w = PW + sq * 4, h = PH - sq * 4;
    var bx = sx - sq * 2, by = sy + sq * 4;
    var bodyGrad = ctx.createLinearGradient(bx, by, bx, by + h);
    bodyGrad.addColorStop(0, st.hurt > 0 ? '#ffb3bb' : '#cfe8ff');
    bodyGrad.addColorStop(1, st.hurt > 0 ? '#ff6b7a' : '#7cc4ff');
    ctx.fillStyle = bodyGrad;
    rr(bx, by, w, h, 6); ctx.fill();
    ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 1;
    rr(bx + 0.5, by + 0.5, w - 1, h - 1, 6); ctx.stroke();

    // 眼：朝向 + 冲刺发光
    ctx.fillStyle = '#0b1220';
    var ex = st.face > 0 ? bx + w - 9 : bx + 4;
    ctx.fillRect(ex, by + 7, 2.6, 3.4);
    ctx.fillRect(ex + (st.face > 0 ? -5 : 5), by + 7, 2.6, 3.4);

    // 冲刺残影
    if (st.dashT > 0) {
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = '#9fe8ff';
      rr(bx - st.dashDir * 16, by, w, h, 6); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawBullets() {
    for (var i = 0; i < G.bullets.length; i++) {
      var b = G.bullets[i];
      var sx = b.x - camX, sy = b.y - camY;
      if (sx < -20 || sx > VW + 20 || sy < -20 || sy > VH + 20) continue;
      ctx.fillStyle = '#ff8f8f';
      ctx.beginPath(); ctx.arc(sx, sy, 3.4, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawParts() {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      var a = 1 - p.t / p.life;
      var sx = p.x - camX, sy = p.y - camY;
      if (p.kind === 'dot') {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.c;
        ctx.fillRect(sx, sy, p.sz, p.sz);
      } else if (p.kind === 'txt') {
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 13px ui-monospace,monospace';
        ctx.fillText(p.s, sx, sy - (1 - a) * 22);
      }
    }
    ctx.globalAlpha = 1;
    for (var r = 0; r < G.ripples.length; r++) {
      var rp = G.ripples[r];
      var ra = 1 - rp.t / rp.life;
      ctx.globalAlpha = ra * 0.6;
      ctx.strokeStyle = rp.c;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x - camX, rp.y - camY, 8 + (1 - ra) * 30, 0, 6.283);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawGoal(t) {
    var gl = G.lv.goal;
    if (!gl) return;
    var sx = gl.x - camX, sy = gl.y - camY;
    if (sx < -80 || sx > VW + 80 || sy < -80 || sy > VH + 80) return;
    var pulse = 0.72 + 0.28 * Math.sin(t * 2.6);
    ctx.globalAlpha = 0.5 * pulse;
    var g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 42);
    g.addColorStop(0, 'rgba(94,230,168,.75)');
    g.addColorStop(1, 'rgba(94,230,168,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, 42, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#5ee6a8';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, 14 + Math.sin(t * 2.2) * 2, 0, 6.283); ctx.stroke();
    ctx.fillStyle = 'rgba(94,230,168,.18)';
    ctx.beginPath(); ctx.arc(sx, sy, 12, 0, 6.283); ctx.fill();
  }

  function render(t) {
    if (!ctx || !G.lv) return;
    // 相机
    var st = G.st;
    var tx = st.x + PW / 2 - VW / 2;
    camX = clamp(lerp(camX, tx, 0.16), 0, Math.max(0, WORLD_W - VW));
    var ty = st.y + PH / 2 - VH * 0.58;
    camTargetY = clamp(ty, -80, G.lv.H - VH + 120);
    camY = lerp(camY, camTargetY, 0.12);

    var shx = 0, shy = 0;
    if (G.shake > 0) {
      shx = (Math.random() - 0.5) * G.shake * 22;
      shy = (Math.random() - 0.5) * G.shake * 22;
    }

    ctx.save();
    ctx.translate(shx, shy);

    drawBg(t);

    var inView = function (x, y, w, h) {
      return !(x - camX + w < -40 || x - camX > VW + 40 || y - camY + h < -40 || y - camY > VH + 40);
    };

    // 平台
    for (var i = 0; i < G.lv.plats.length; i++) {
      var p = G.lv.plats[i];
      if (p.gone) continue;
      drawPlat(p, t, inView);
    }
    drawHazards(t);
    drawGoal(t);
    drawCollect(t);
    drawFoes(t);
    drawBoss(t);
    drawPlayer(t);
    drawBullets();
    drawParts();

    // 上下压暗，让画面收口
    var gTop = ctx.createLinearGradient(0, 0, 0, 90);
    gTop.addColorStop(0, 'rgba(5,8,13,.85)');
    gTop.addColorStop(1, 'rgba(5,8,13,0)');
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, VW, 90);
    var gBot = ctx.createLinearGradient(0, VH - 110, 0, VH);
    gBot.addColorStop(0, 'rgba(5,8,13,0)');
    gBot.addColorStop(1, 'rgba(5,8,13,.9)');
    ctx.fillStyle = gBot; ctx.fillRect(0, VH - 110, VW, 110);

    // 视野引导：给跳到的那块平台打三个下沉的箭头
    (function () {
      if (!G.st) return;
      var best = null, bd = 1e9;
      for (var gi = 0; gi < G.lv.plats.length; gi++) {
        var gp = G.lv.plats[gi];
        if (gp.gone) continue;
        var gpp = platPos(gp, t);
        if (gpp.y > G.st.y + PH - 10) continue;
        var gd = Math.abs(gpp.x + gp.w / 2 - (G.st.x + PW / 2)) + (G.st.y - gpp.y) * 1.2;
        if (gd < bd) { bd = gd; best = { p: gpp, w: gp.w }; }
      }
      if (!best) return;
      var mx = best.p.x + best.w / 2 - camX, my = best.p.y - 16 - camY;
      if (mx < -30 || mx > VW + 30 || my < 30 || my > VH - 30) return;
      var pulse = 0.35 + 0.3 * Math.sin(t * 4);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#7cc4ff';
      for (var a2 = 0; a2 < 3; a2++) {
        var ay = my + a2 * 5;
        ctx.beginPath();
        ctx.moveTo(mx - 5, ay);
        ctx.lineTo(mx + 5, ay);
        ctx.lineTo(mx, ay + 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    })();

    // 连击飘字
    if (G.combo >= 5 && G.mode === 'run') {
      var stx = G.st.x - camX;
      var sy2 = G.st.y - camY - 14;
      var sc = 1 + Math.min(G.combo, 40) * 0.012;
      ctx.save();
      ctx.translate(stx + PW / 2, sy2);
      ctx.scale(sc, sc);
      ctx.font = 'bold 12px ui-monospace,monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.globalAlpha = 0.9;
      ctx.fillText('x' + G.combo, 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    // 画布内读数：左边章关，右边本关收集
    ctx.save();
    ctx.font = '10px ui-monospace,monospace';
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = CHAPTERS[G.ch].accent;
    ctx.fillText('CH' + (G.ch + 1) + ' / LV' + (G.li + 1 < 10 ? '0' : '') + (G.li + 1), 14, 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText('★' + G.levelStars + '/3  ◆' + G.levelGems + '/2', VW - 14, 24);
    ctx.restore();
    ctx.textAlign = 'left';

    // 开场三拍
    if (G.riteT > 0) {
      var rn = Math.ceil(G.riteT / 0.3);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = CHAPTERS[G.ch].accent;
      ctx.font = 'bold 62px ui-monospace,monospace';
      ctx.fillText(rn > 0 ? String(rn) : '走', VW / 2, VH / 2 + 12);
      ctx.globalAlpha = 0.6;
      ctx.font = '11px ui-monospace,monospace';
      ctx.fillStyle = '#8794a8';
      ctx.fillText('第 ' + (G.ch + 1) + ' 章 · ' + CHAPTERS[G.ch].name, VW / 2, VH / 2 + 44);
      ctx.restore();
      ctx.textAlign = 'left';
    }

    // 暗角
    var vg = ctx.createRadialGradient(VW / 2, VH * 0.46, VH * 0.3, VW / 2, VH * 0.5, VH * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);

    // 左下角提示
    if (G.mode === 'run' && G.t < 4.2) {
      ctx.globalAlpha = Math.min(1, (4.2 - G.t) / 1.2);
      ctx.fillStyle = '#8794a8';
      ctx.font = '11px ui-monospace,monospace';
      ctx.fillText(CHAPTERS[G.ch].tip, 14, VH - 44);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }
