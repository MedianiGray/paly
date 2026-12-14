
  /* ------------------------------------------------------------------
     10. 运行状态
     ------------------------------------------------------------------ */
  var G = {
    mode: 'ready',          // ready | run | pause | win | lose | gameover
    seed: 1, ch: 0, li: 0,
    lv: null, st: null,
    t: 0, acc: 0,
    hearts: 3, score: 0, combo: 0, maxCombo: 0,
    stars: 0, gems: 0, hits: 0, falls: 0,
    levelStars: 0, levelGems: 0, levelHits: 0, levelCrum: 0,
    timeLeft: 0, timeUsed: 0,
    bot: 0, muted: 0, noJumpStreak: 0,
    bullets: [], parts: [], ripples: [],
    bossT: 0, bossHitT: 0, shake: 0,
    chStartHits: 0, chStartDashes: 0, chRun: 0,
    bgOff: 0
  };

  function levelId(seed, ch, li) { return seed + ':' + ch + ':' + li; }

  // 前五榜：只留五条，按分降序
  function pushRun(score) {
    if (!(score > 0)) return;
    SAVE.runs = SAVE.runs || [];
    SAVE.runs.push({ s: score, ch: G.ch, li: G.li, t: Date.now() });
    SAVE.runs.sort(function (a, b) { return b.s - a.s; });
    SAVE.runs = SAVE.runs.slice(0, 5);
    store.set(RUNS_KEY, SAVE.runs);
  }

  // 开场仪式：进关先给三拍，信号之前不给操作
  function __rite() {
    G.riteT = 0.9;
    sfx('start');
  }

  /* ------------------------------------------------------------------
     11. 开一局 / 进一关
     ------------------------------------------------------------------ */
  function startRun(seed) {
    G.seed = (seed || ((Date.now() % 100000) | 1)) >>> 0;
    G.ch = 0; G.li = 0;
    G.hearts = 3; G.score = 0; G.combo = 0; G.maxCombo = 0;
    G.stars = 0; G.gems = 0; G.hits = 0; G.falls = 0;
    G.chRun = 0; G.chStartHits = 0; G.chStartDashes = 0;
    beginLevel(0, 0);
  }

  function beginLevel(ch, li) {
    G.ch = clamp(ch, 0, CH_N - 1);
    G.li = clamp(li, 0, LV_PER_CH - 1);
    G.lv = genLevel(G.seed, G.ch, G.li);
    G.st = newBody(G.lv.startX, G.lv.startY);
    G.st.maxJumps = SAVE.abil.double ? 2 : 1;
    G.timeLeft = G.lv.timeLimit;
    G.timeUsed = 0;
    G.levelStars = 0; G.levelGems = 0; G.levelHits = 0; G.levelCrum = 0;
    G.noJumpStreak = 0;
    G.bullets.length = 0; G.parts.length = 0; G.ripples.length = 0;
    G.t = 0; G.acc = 0; G.bossT = 0; G.bossHitT = 0; G.shake = 0;
    G.mode = 'run';
    snapCamera();
    hideOverlay();
    paintHud();
    // 进关就把这关会出现的图鉴标出来
    for (var i = 0; i < G.lv.plats.length; i++) unlockCodex('p_' + shortKind(G.lv.plats[i].kind));
    for (var j = 0; j < G.lv.hazs.length; j++) unlockCodex('h_' + G.lv.hazs[j].kind);
    for (var k = 0; k < G.lv.foes.length; k++) unlockCodex(foeCodex(G.lv.foes[k].type));
    if (G.lv.boss) unlockCodex('boss');
    G.riteT = 0;
    if (G.li === 0 || G.lv.isBoss) __rite(); else sfx('start');
  }

  function shortKind(k) {
    if (k === 'solid') return 'solid';
    if (k === 'oneway') return 'oneway';
    if (k === 'crumble') return 'crum';
    if (k === 'move') return 'move';
    if (k === 'ice') return 'ice';
    if (k === 'bounce') return 'bounce';
    return 'solid';
  }
  function foeCodex(t) {
    if (t === 'walker') return 'e_walker';
    if (t === 'flyer') return 'e_flyer';
    if (t === 'chaser') return 'e_chaser';
    if (t === 'shooter' || t === 'turret') return 'e_shot';
    return 'e_walker';
  }

  /* ------------------------------------------------------------------
     12. 危险物与敌人
     ------------------------------------------------------------------ */
  function updateHazards(dt, t) {
    var hz = G.lv.hazs;
    for (var i = 0; i < hz.length; i++) {
      var h = hz[i];
      if (h.kind === 'saw') {
        var off = Math.sin(t * h.spd + h.phase);
        h.x = h.ox + off * h.rngX;
        h.y = h.oy + Math.sin(t * h.spd * 1.7 + h.phase) * h.rngY;
        h.ang = (h.ang || 0) + dt * 7.5;
      } else if (h.kind === 'laser') {
        var ph = ((t + h.phase) % h.period) / h.period;
        h.on = ph < h.duty;
      }
    }
  }

  function updateFoes(dt, t) {
    var fs = G.lv.foes, st = G.st;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (!f.alive) continue;
      if (f.type === 'walker') {
        f.x += f.vx * f.dir * dt;
        var p = f.plank;
        if (p) {
          if (f.x < p.x - 4) { f.x = p.x - 4; f.dir = 1; }
          if (f.x + f.w > p.x + p.w + 4) { f.x = p.x + p.w + 4 - f.w; f.dir = -1; }
        }
      } else if (f.type === 'flyer') {
        f.x = f.ox + Math.sin(t * f.spd + f.phase) * f.amp;
        f.y = f.oy + Math.cos(t * f.spd * 1.3 + f.phase) * f.amp * 0.7;
      } else if (f.type === 'jumper') {
        f.vy += 1600 * dt;
        f.y += f.vy * dt;
        if (f.y > f.oy + 26) { f.y = f.oy + 26; f.vy = -420; }
        if (f.y < f.oy - 40) { f.y = f.oy - 40; f.vy = 0; }
      } else if (f.type === 'chaser') {
        var dx = (st.x + PW / 2) - (f.x + f.w / 2);
        var dy = (st.y + PH / 2) - (f.y + f.h / 2);
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d > 26) { f.x += dx / d * f.spd * dt; f.y += dy / d * f.spd * dt; }
      } else if (f.type === 'shooter' || f.type === 'turret') {
        f.cd -= dt;
        if (f.cd <= 0 && Math.abs(st.x - f.x) < 340 && Math.abs(st.y - f.y) < 380) {
          f.cd = f.period;
          var ax = st.x + PW / 2 - (f.x + f.w / 2);
          var ay = st.y + PH / 2 - (f.y + f.h / 2);
          var ad = Math.sqrt(ax * ax + ay * ay) || 1;
          var sp = f.type === 'turret' ? 190 : 160;
          G.bullets.push({ x: f.x + f.w / 2, y: f.y + f.h / 2,
            vx: ax / ad * sp, vy: ay / ad * sp, life: 3.4, w: 7, h: 7 });
          sfx('shoot');
        }
      }
    }
    // 子弹
    for (var b = G.bullets.length - 1; b >= 0; b--) {
      var bu = G.bullets[b];
      bu.x += bu.vx * dt; bu.y += bu.vy * dt; bu.life -= dt;
      if (bu.life <= 0 || bu.x < -40 || bu.x > WORLD_W + 40 || bu.y < -80 || bu.y > G.lv.H + 80) {
        G.bullets.splice(b, 1);
      }
    }
  }

  /* ------------------------------------------------------------------
     13. 碰撞与伤害
     ------------------------------------------------------------------ */
  function hitByHazards() {
    var st = G.st, hz = G.lv.hazs;
    var box = { x: st.x + 3, y: st.y + 3, w: PW - 6, h: PH - 6 };
    for (var i = 0; i < hz.length; i++) {
      var h = hz[i];
      if (h.kind === 'laser' && !h.on) continue;
      if (h.kind === 'spike') {
        if (aabb(box, { x: h.x, y: h.y + 4, w: h.w, h: h.h - 4 })) return 1;
      } else if (h.kind === 'saw') {
        var cx = h.x + h.w / 2, cy = h.y + h.h / 2;
        var dx = st.x + PW / 2 - cx, dy = st.y + PH / 2 - cy;
        if (dx * dx + dy * dy < 20 * 20) return 1;
      } else if (h.kind === 'laser') {
        if (aabb(box, { x: h.x, y: h.y, w: h.w, h: h.h })) return 1;
      }
    }
    for (var f = 0; f < G.lv.foes.length; f++) {
      var e = G.lv.foes[f];
      if (!e.alive) continue;
      if (aabb(box, { x: e.x + 2, y: e.y + 2, w: e.w - 4, h: e.h - 4 })) return 2;
    }
    for (var b = 0; b < G.bullets.length; b++) {
      var bu = G.bullets[b];
      if (aabb(box, { x: bu.x - 3, y: bu.y - 3, w: 6, h: 6 })) return 3;
    }
    // Boss 本体
    if (G.lv.boss && G.lv.boss.alive) {
      var bs = G.lv.boss;
      if (aabb(box, { x: bs.x - 26, y: bs.y - 26, w: 52, h: 52 })) return 4;
    }
    return 0;
  }

  // 踩到 Boss：从上方落下且正在下降
  function tryStompBoss() {
    var bs = G.lv.boss;
    if (!bs || !bs.alive) return 0;
    var st = G.st;
    if (st.vy <= 120) return 0;
    if (st.x + PW < bs.x - 26 || st.x > bs.x + 26) return 0;
    var foot = st.y + PH;
    if (foot > bs.y - 34 && foot < bs.y + 10) {
      bs.hp--;
      bs.hurtT = 0.7;
      G.bossHitT = 0.5;
      G.shake = 0.32;
      st.vy = -640;
      addScore(60, null);
      sfx('stomp');
      burst(bs.x, bs.y - 20, 22, '#ffd166');
      if (bs.hp <= 0) {
        bs.alive = 0;
        sfx('bossdown');
        burst(bs.x, bs.y - 10, 60, '#ffd166');
        addScore(200, null);
        unlockAch(['boss1', 'boss2', 'boss3', 'boss4', 'boss5'][G.ch]);
        if (G.ch === CH_N - 1) unlockAch('boss5');
      } else {
        bs.phase = (bs.phase + 1) % 3;
      }
      return 1;
    }
    return 0;
  }

  function hurtPlayer(reason) {
    var st = G.st;
    if (st.invul > 0 || G.mode !== 'run') return;
    st.invul = 1.15;
    st.hurt = 0.42;
    G.levelHits++;
    G.hits++;
    G.combo = 0;
    G.hearts--;
    G.shake = 0.3;
    sfx('hurt');
    burst(st.x + PW / 2, st.y + PH / 2, 16, '#ff6b7a');
    if (G.hearts <= 0) { gameOver(); return; }
    paintHud();
    if (reason === 'fall') {
      // 掉下去：整关重置，星与宝石重新可以捡
      resetLevelSoft();
    }
  }

  function resetLevelSoft() {
    var lv = G.lv;
    for (var i = 0; i < lv.plats.length; i++) { lv.plats[i].gone = 0; lv.plats[i].crumbleT = 0; }
    for (var s = 0; s < lv.stars.length; s++) lv.stars[s].got = 0;
    for (var g = 0; g < lv.gems.length; g++) lv.gems[g].got = 0;
    for (var f = 0; f < lv.foes.length; f++) lv.foes[f].alive = 1;
    if (lv.boss) { lv.boss.alive = 1; lv.boss.hp = lv.boss.maxHp; }
    G.levelStars = 0; G.levelGems = 0;
    G.bullets.length = 0;
    G.st = newBody(lv.startX, lv.startY);
    G.st.maxJumps = SAVE.abil.double ? 2 : 1;
    G.timeLeft = lv.timeLimit;
    snapCamera();
  }

  /* ------------------------------------------------------------------
     14. 计分与结算
     ------------------------------------------------------------------ */
  function addScore(n, x, y) {
    G.score += n;
    if (x != null) G.parts.push({ kind: 'txt', x: x, y: y, t: 0, life: 0.9, s: '+' + n });
    paintHud();
  }

  function winLevel() {
    if (G.mode !== 'run') return;
    G.mode = 'win';
    var lv = G.lv;
    var pts = CLEAR_PTS;
    var noHit = G.levelHits === 0;
    var fast = G.timeUsed <= lv.timeLimit * 0.5;
    if (noHit) pts += NOHIT_PTS;
    if (fast) pts += SPEED_PTS;
    if (G.levelStars >= 3) unlockAch('star1');
    if (noHit) { G.chRun++; if (G.chRun >= LV_PER_CH) unlockAch('noHit'); } else G.chRun = 0;
    addScore(pts, null);
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    if (fast) unlockAch('speed1');
    if (lapScore() >= PER_MAX) unlockAch('scoreMax');
    if (G.score >= 500) unlockAch('score500');
    if (G.maxCombo >= 20) unlockAch('combo20');
    if (G.maxCombo >= 50) unlockAch('combo50');
    // 记录
    var id = levelId(G.seed, G.ch, G.li);
    if (!SAVE.clears[id] || SAVE.clears[id] < lapScore()) SAVE.clears[id] = lapScore();
    SAVE.stars = Math.max(SAVE.stars, (SAVE.stars || 0));
    SAVE.chStars[G.ch] = (SAVE.chStars[G.ch] || 0) + G.levelStars;
    if (G.chStarsTotal === undefined) G.chStarsTotal = 0;
    saveSave();
    unlockAch('first');
    if (G.li === LV_PER_CH - 1) unlockAch(['c1', 'c2', 'c3', 'c4', 'c5'][G.ch]);
    if (SAVE.stars >= 30) unlockAch('stars30');
    if (SAVE.stars >= 90) unlockAch('stars90');
    if (SAVE.stars >= 150) unlockAch('stars150');
    if (SAVE.gems >= 10) unlockAch('gems10');
    if (SAVE.gems >= 40) unlockAch('gems40');
    if (SAVE.falls >= 100) unlockAch('fall100');
    var cxGot = 0;
    for (var i = 0; i < CX_N; i++) if (SAVE.codex[CODEX[i].id]) cxGot++;
    if (cxGot >= CX_N) unlockAch('codex');
    sfx('win');
    renderAll();
    if (G.ch === CH_N - 1 && G.li === LV_PER_CH - 1) pushRun(G.score);
    showWin();
  }

  function lapScore() {
    var lv = G.lv;
    var pts = CLEAR_PTS;
    if (G.levelHits === 0) pts += NOHIT_PTS;
    if (G.timeUsed <= lv.timeLimit * 0.5) pts += SPEED_PTS;
    pts += G.levelStars * STAR_PTS + G.levelGems * GEM_PTS;
    return pts;
  }

  function nextLevel() {
    if (G.li < LV_PER_CH - 1) beginLevel(G.ch, G.li + 1);
    else if (G.ch < CH_N - 1) { giveChapterAbility(G.ch + 1); beginLevel(G.ch + 1, 0); }
    else gameOver();
  }

  function giveChapterAbility(ch) {
    if (ch >= 1 && !SAVE.abil.double) { SAVE.abil.double = 1; saveSave(); toast('解锁 · 二段跳'); refreshAbil(); }
    if (ch >= 2 && !SAVE.abil.wall) { SAVE.abil.wall = 1; saveSave(); toast('解锁 · 贴墙蹬'); refreshAbil(); }
    if (ch >= 3 && !SAVE.abil.dash) { SAVE.abil.dash = 1; saveSave(); toast('解锁 · 冲刺'); refreshAbil(); }
    if (SAVE.abil.double && SAVE.abil.wall && SAVE.abil.dash) unlockAch('allAbil');
  }

  function gameOver() {
    G.mode = 'gameover';
    if (G.score > SAVE.best) { SAVE.best = G.score; }
    saveSave();
    pushRun(G.score);
    sfx('over');
    showGameOver();
  }

  /* ------------------------------------------------------------------
     15. Boss 行为
     ------------------------------------------------------------------ */
  function updateBoss(dt, t) {
    var bs = G.lv.boss;
    if (!bs || !bs.alive) return;
    bs.t += dt;
    if (bs.hurtT > 0) bs.hurtT -= dt;
    var cx = WORLD_W / 2;
    // 三个阶段：来回撞 → 撞 + 撒弹 → 追人
    if (bs.phase === 0) {
      bs.x = cx + Math.sin(bs.t * 1.15) * 150;
      bs.y = G.lv.topY - 90;
    } else if (bs.phase === 1) {
      bs.x = cx + Math.sin(bs.t * 1.55) * 180;
      bs.y = G.lv.topY - 90 + Math.abs(Math.sin(bs.t * 2.1)) * -40;
      if (Math.floor(bs.t * 2) !== Math.floor((bs.t - dt) * 2)) {
        for (var i = -1; i <= 1; i++) {
          G.bullets.push({ x: bs.x, y: bs.y, vx: i * 90, vy: 120, life: 3, w: 8, h: 8 });
        }
        sfx('shoot');
      }
    } else {
      var dx = G.st.x - bs.x, dy = G.st.y - bs.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      bs.x += dx / d * 78 * dt;
      bs.y += dy / d * 62 * dt;
      bs.y = clamp(bs.y, G.lv.topY - 260, G.lv.topY - 40);
      if (Math.floor(bs.t * 3) !== Math.floor((bs.t - dt) * 3)) {
        G.bullets.push({ x: bs.x, y: bs.y, vx: dx / d * 170, vy: dy / d * 170, life: 2.6, w: 8, h: 8 });
      }
    }
  }

  /* ------------------------------------------------------------------
     16. 粒子
     ------------------------------------------------------------------ */
  function burst(x, y, n, color) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, sp = 40 + Math.random() * 190;
      G.parts.push({ kind: 'dot', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        t: 0, life: 0.42 + Math.random() * 0.5, c: color, sz: 1.6 + Math.random() * 2.4 });
    }
  }
  function ring(x, y, color) {
    G.ripples.push({ x: x, y: y, t: 0, life: 0.5, c: color });
  }

  function updateParts(dt) {
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.t += dt;
      if (p.kind === 'dot') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += 620 * dt; p.vx *= 0.985;
      }
      if (p.t >= p.life) G.parts.splice(i, 1);
    }
    for (var r = G.ripples.length - 1; r >= 0; r--) {
      G.ripples[r].t += dt;
      if (G.ripples[r].t >= G.ripples[r].life) G.ripples.splice(r, 1);
    }
  }
