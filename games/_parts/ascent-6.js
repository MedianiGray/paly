
  /* ------------------------------------------------------------------
     19. HUD 与面板
     ------------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  function setTxt(id, v) { var e = $(id); if (e) e.textContent = v; }

  function paintHud() {
    setTxt('vCh', (G.ch + 1) + '/' + CH_N);
    setTxt('vLv', (G.li + 1) + '/' + LV_PER_CH);
    setTxt('vStar', String(G.stars));
    setTxt('vHp', String(G.hearts));
    setTxt('vCombo', String(G.combo));
    var ab = [];
    if (SAVE.abil.jump) ab.push('跳');
    if (SAVE.abil.double) ab.push('二');
    if (SAVE.abil.wall) ab.push('墙');
    if (SAVE.abil.dash) ab.push('冲');
    setTxt('vAbil', ab.join('+'));

    var hp = $('barHp');
    if (hp) hp.style.width = (G.hearts / 3 * 100) + '%';
    var air = $('barAir');
    if (air) air.style.width = clamp(G.timeLeft / (G.lv ? G.lv.timeLimit : 30) * 100, 0, 100) + '%';

    var cHp = $('cHp');
    if (cHp) { cHp.className = 'chip' + (G.hearts <= 1 ? ' bad' : (G.hearts === 2 ? ' warn' : ' ok')); }
    var cStar = $('cStar');
    if (cStar) cStar.className = 'chip' + (G.levelStars >= 3 ? ' ok' : '');
    var cCombo = $('cCombo');
    if (cCombo) cCombo.className = 'chip' + (G.combo >= 10 ? ' hot' : '');

    var fl = $('footL');
    if (fl && G.lv) fl.textContent = '第 ' + (G.ch + 1) + ' 章 · ' + CHAPTERS[G.ch].name + (G.lv.isBoss ? ' · 守顶的' : '');
    var fr = $('footR');
    if (fr) fr.textContent = '种子 ' + G.seed + ' · 层 ' + (G.lv ? G.lv.layers : 0);
  }

  function paintTall() {
    if (!G.st || !G.lv) return;
    var h = Math.max(0, Math.round((G.lv.baseY - G.st.y) / TILE * 10) / 10);
    setTxt('noteL', '高度 ' + h + ' m');
    setTxt('noteR', '时间 ' + G.timeUsed.toFixed(1) + ' s');
  }

  var toastT = 0;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    toastT = 2.1;
  }

  function renderChapters() {
    var box = $('chapters');
    if (!box) return;
    var html = '';
    for (var i = 0; i < CH_N; i++) {
      var cfg = CHAPTERS[i];
      var cleared = 0;
      for (var l = 0; l < LV_PER_CH; l++) {
        if (SAVE.clears[levelId(G.seed, i, l)]) cleared++;
      }
      // 解锁条件：上一章至少通 6 关，或者已经通过本章任何一关
      var unlocked = (i === 0) || cleared > 0 || chapterProgress(i - 1) >= 6;
      html += '<button class="ch' + (unlocked ? '' : ' lock') + '" data-ch="' + i + '"' + (unlocked ? '' : ' disabled') + '>'
        + '<div class="n">第 ' + (i + 1) + ' 章</div>'
        + '<div class="t">' + cfg.name + '</div>'
        + '<div class="p"><i style="width:' + (cleared / LV_PER_CH * 100) + '%"></i></div>'
        + '<div class="s"><span>' + cfg.sub + '</span><span>' + cleared + '/' + LV_PER_CH + '</span></div>'
        + '</button>';
    }
    box.innerHTML = html;
  }

  function chapterProgress(i) {
    if (i < 0) return 0;
    var n = 0;
    for (var l = 0; l < LV_PER_CH; l++) if (SAVE.clears[levelId(G.seed, i, l)]) n++;
    return n;
  }

  function renderAchs() {
    var box = $('achs');
    if (!box) return;
    var html = '', got = 0;
    for (var i = 0; i < ACHS.length; i++) {
      var a = ACHS[i], on = !!SAVE.achs[a.id];
      if (on) got++;
      html += '<div class="ac' + (on ? ' got' : '') + '"><div class="t">' + (on ? '✓ ' : '') + a.t + '</div>'
        + '<div class="d">' + a.d + '</div></div>';
    }
    box.innerHTML = html;
    setTxt('acCount', got + '/' + ACHS.length);
  }

  function renderCodex() {
    var box = $('codex');
    if (!box) return;
    var html = '', got = 0;
    for (var i = 0; i < CODEX.length; i++) {
      var c = CODEX[i], on = !!SAVE.codex[c.id];
      if (on) got++;
      html += '<div class="cx' + (on ? '' : ' lock') + '">'
        + '<div class="h"><span class="dot" style="background:' + c.c + '"></span><span class="t">' + (on ? c.t : '???') + '</span></div>'
        + '<div class="d">' + (on ? c.d : '还没遇到') + '</div></div>';
    }
    box.innerHTML = html;
    setTxt('cxCount', got + '/' + CODEX.length);
  }

  function refreshAbil() {
    var list = $('abilList');
    if (!list) return;
    var nodes = list.querySelectorAll('.ab');
    var n = 0;
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-ab');
      var on = !!SAVE.abil[k];
      if (on) n++;
      nodes[i].className = 'ab' + (on ? ' on' : '');
    }
    setTxt('abCount', n + '/4');
  }

  function renderStats() {
    var box = $('stats');
    if (!box) return;
    var totalStars = 0, totalClears = 0;
    for (var k in SAVE.clears) if (SAVE.clears.hasOwnProperty(k)) totalClears++;
    for (var i = 0; i < CH_N; i++) totalStars += SAVE.chStars[i] || 0;
    var rows = [
      ['最高分', SAVE.best],
      ['累计通关', totalClears],
      ['本局星', G.stars],
      ['累计星', totalStars],
      ['本局宝石', G.gems],
      ['坠落次数', SAVE.falls]
    ];
    var html = '';
    for (var r = 0; r < rows.length; r++) {
      html += '<div class="st"><div class="k">' + rows[r][0] + '</div><div class="v">' + rows[r][1] + '</div></div>';
    }
    box.innerHTML = html;
  }

  function renderAll() { renderChapters(); renderAchs(); renderCodex(); refreshAbil(); renderStats(); paintHud(); }

  /* ------------------------------------------------------------------
     20. 覆盖层
     ------------------------------------------------------------------ */
  function overlay(show) {
    var ov = $('ov');
    if (ov) ov.classList[show ? 'remove' : 'add']('hide');
  }
  function hideOverlay() { overlay(false); }

  function showOverlay(k, h, p, nums, keys, rank) {
    setTxt('ovK', k); setTxt('ovH', h);
    var pp0 = $('ovP'); if (pp0) pp0.innerHTML = p || '';
    var n = $('ovNums'); if (n) n.innerHTML = nums || '';
    var kk = $('ovKeys'); if (kk) kk.innerHTML = keys || '';
    var rk = $('ovRank'); if (rk) rk.textContent = rank || '';
    overlay(true);
  }

  function showWin() {
    var lv = G.lv;
    var pts = lapScore();
    var rk = rankOf(G.score);
    var isLast = (G.ch === CH_N - 1 && G.li === LV_PER_CH - 1);
    showOverlay(
      isLast ? 'ALL CLEAR' : 'CLEAR',
      isLast ? '你到顶了' : '第 ' + (G.ch + 1) + ' 章 · 第 ' + (G.li + 1) + ' 关',
      isLast ? '塔心在你脚下。这一路没有一张贴图，没有一段录音，全是你刚才跑出来的。' : CHAPTERS[G.ch].tip,
      '本关 <b>' + pts + '</b> / ' + PER_MAX + '　·　总分 <b>' + G.score + '</b><br>'
      + '星 ' + G.levelStars + '/3　宝石 ' + G.levelGems + '/2　受伤 ' + G.levelHits + '　用时 ' + G.timeUsed.toFixed(1) + 's',
      '',
      rk[1] + ' · ' + rk[2]
    );
    var go = $('btnGo'), bot = $('btnBot');
    if (go) { go.textContent = isLast ? '再来一局' : '下一关'; go.onclick = function () { initAudio(); if (isLast) startRun(); else nextLevel(); }; }
    if (bot) { bot.textContent = '回地图'; bot.onclick = function () { renderAll(); modalMap(); }; }
  }

  function showGameOver() {
    var rk = rankOf(G.score);
    showOverlay('GAME OVER', '这局到这儿',
      '心用完了。总共爬了 ' + (G.ch * LV_PER_CH + G.li + 1) + ' 关，掉了 ' + G.falls + ' 次。',
      '总分 <b>' + G.score + '</b>　最高 <b>' + Math.max(SAVE.best, G.score) + '</b><br>'
      + '最长连击 ' + G.maxCombo + '　受伤 ' + G.hits + ' 次',
      '按空格或点下面按钮，换一座塔重来',
      rk[1] + ' · ' + rk[2]
    );
    var go = $('btnGo'), bot = $('btnBot');
    if (go) { go.textContent = '再来一局'; go.onclick = function () { startRun(); }; }
    if (bot) { bot.textContent = '回地图'; bot.onclick = function () { renderAll(); modalMap(); }; }
  }

  function modalMap() {
    var cleared = 0;
    for (var k in SAVE.clears) if (SAVE.clears.hasOwnProperty(k)) cleared++;
    showOverlay('MAP', '爬到哪儿了',
      '五章一百关，每章第二十关有个守顶的。点下面的章节直接进。',
      '已通 <b>' + cleared + '</b> 关　累计星 <b>' + (SAVE.chStars[0] + SAVE.chStars[1] + SAVE.chStars[2] + SAVE.chStars[3] + SAVE.chStars[4]) + '</b><br>'
      + '最高分 <b>' + SAVE.best + '</b>',
      '能力：' + abilText(),
      ''
    );
    var go = $('btnGo'), bot = $('btnBot');
    if (go) { go.textContent = '从第一章开始'; go.onclick = function () { startRun(); }; }
    if (bot) { bot.textContent = '接着上次'; bot.onclick = function () { resumeLast(); }; }
  }

  function abilText() {
    var a = [];
    if (SAVE.abil.double) a.push('二段跳');
    if (SAVE.abil.wall) a.push('贴墙蹬');
    if (SAVE.abil.dash) a.push('冲刺');
    return a.length ? a.join(' · ') : '只有起跳';
  }

  function resumeLast() {
    // 找最后一关能进的
    for (var c = CH_N - 1; c >= 0; c--) {
      for (var l = LV_PER_CH - 1; l >= 0; l--) {
        if (SAVE.clears[levelId(G.seed, c, l)]) {
          var nl = l < LV_PER_CH - 1 ? l + 1 : l;
          beginLevel(c, nl); return;
        }
      }
    }
    startRun();
  }

  function rankOf(s) {
    var r = RANKS[0];
    for (var i = 0; i < RANKS.length; i++) if (s >= RANKS[i][0]) r = RANKS[i];
    return r;
  }

  /* ------------------------------------------------------------------
     21. 输入
     ------------------------------------------------------------------ */
  var keys = { left: 0, right: 0, jump: 0, dash: 0 };
  var keyMap = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
    KeyJ: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash'
  };

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      var k = keyMap[e.code];
      if (k) {
        if (!keys[k] && (k === 'jump' || k === 'dash')) {
          // 起跳瞬间：若在 ready/win 界面，先开局
          if (G.mode === 'ready' || G.mode === 'gameover') { initAudio(); startRun(); return; }
          if (G.mode === 'win') { return; }
        }
        keys[k] = 1;
        if (k === 'jump' || k === 'left' || k === 'right') e.preventDefault();
      }
      if (e.code === 'KeyR' && G.mode === 'run') { beginLevel(G.ch, G.li); }
      if (e.code === 'KeyP') { togglePause(); }
      if (e.code === 'KeyM') { toggleMute(); }
      initAudio();
    }, { passive: false });

    window.addEventListener('keyup', function (e) {
      var k = keyMap[e.code];
      if (k) { keys[k] = 0; if (k === 'jump') e.preventDefault(); }
    });

    // 触屏按钮
    var pad = $('pad');
    if (pad) {
      var nodes = pad.querySelectorAll('button');
      for (var i = 0; i < nodes.length; i++) {
        (function (btn) {
          var k = btn.getAttribute('data-k');
          var on = function (e) {
            e.preventDefault(); initAudio();
            if (G.mode === 'ready' || G.mode === 'gameover') { startRun(); return; }
            keys[k] = 1;
          };
          var off = function (e) { e.preventDefault(); keys[k] = 0; };
          btn.addEventListener('touchstart', on, { passive: false });
          btn.addEventListener('touchend', off, { passive: false });
          btn.addEventListener('touchcancel', off, { passive: false });
          btn.addEventListener('mousedown', on);
          btn.addEventListener('mouseup', off);
          btn.addEventListener('mouseleave', off);
        })(nodes[i]);
      }
    }

    // 画布点击也能开局
    if (cv) {
      cv.addEventListener('pointerdown', function () {
        initAudio();
        if (G.mode === 'ready' || G.mode === 'gameover') startRun();
      });
    }

    window.addEventListener('blur', function () {
      keys.left = keys.right = keys.jump = keys.dash = 0;
      if (G.mode === 'run') togglePause();
    });
  }

  function togglePause() {
    if (G.mode === 'run') {
      G.mode = 'pause';
      showOverlay('PAUSE', '停一下',
        '画面停住了。计时不走，怪也不动。',
        '第 ' + (G.ch + 1) + ' 章 · 第 ' + (G.li + 1) + ' 关　种子 ' + G.seed,
        '按 P 或点下面继续',
        '');
      var go = $('btnGo'), bot = $('btnBot');
      if (go) { go.textContent = '继续'; go.onclick = function () { G.mode = 'run'; hideOverlay(); }; }
      if (bot) { bot.textContent = '重开本关'; bot.onclick = function () { beginLevel(G.ch, G.li); }; }
    } else if (G.mode === 'pause') {
      G.mode = 'run'; hideOverlay();
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.34;
    toast(muted ? '静音' : '开声音');
  }

  /* ------------------------------------------------------------------
     22. 主循环：固定步长，掉帧不加速
     ------------------------------------------------------------------ */
  var lastTs = 0, rafId = 0;

  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > MAX_FRAME) dt = MAX_FRAME;

    if (G.mode === 'run' || G.mode === 'win' || G.mode === 'gameover') {
      G.acc += dt;
      var guard = 0;
      while (G.acc >= FIXED_DT && guard < 12) {
        update(FIXED_DT);
        G.acc -= FIXED_DT;
        guard++;
      }
      if (guard >= 12) G.acc = 0;
    } else {
      G.t += dt * 0.35;      // 暂停时背景仍缓慢呼吸
    }

    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) { var el = $('toast'); if (el) el.classList.remove('show'); }
    }

    if (G.lv) render(G.t);
    else idleRender();
  }

  function idleRender() {
    // 还没开局：先画一座静态的塔，别给黑屏
    if (!ctx) return;
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#121a28');
    g.addColorStop(1, '#05080d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (var i = 0; i < 40; i++) {
      var y = (i * 37 + (G.t * 12) % 37) % VH;
      ctx.globalAlpha = 0.1 + (i % 5) * 0.03;
      ctx.fillStyle = '#7cc4ff';
      ctx.fillRect((i * 97) % VW, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function update(dt) {
    if (G.mode !== 'run') {
      G.t += dt;
      updateParts(dt);
      if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
      return;
    }
    // 开场三拍：画面走，人不动，键不认
    if (G.riteT > 0) {
      G.riteT -= dt;
      G.t += dt;
      updateParts(dt);
      if (G.riteT <= 0) G.riteT = 0;
      return;
    }
    G.t += dt;
    G.timeUsed += dt;
    G.timeLeft -= dt;

    var inp = { left: keys.left, right: keys.right, jump: keys.jump, dash: keys.dash };
    if (G.bot) inp = botInput(dt);

    // 记录拖尾
    var st = G.st;
    st.trail.push({ x: st.x, y: st.y });
    if (st.trail.length > 6) st.trail.shift();

    var prevVy = st.vy, prevGround = st.onGround;
    var wasJump = keys.jump;

    physStep(st, inp, G.lv, dt, G.t);

    // 起跳音
    if (!prevGround && st.onGround === 0 && st.vy < -400 && prevVy > -100) sfx('jump');
    if (st.onGround && !prevGround) sfx('land');

    updateHazards(dt, G.t);
    updateFoes(dt, G.t);
    updateBoss(dt, G.t);
    updateParts(dt);
    stepMusic(dt);

    // 移动台带着人走
    ridePlat(dt);

    // 收集
    collectCheck();

    // 踩 Boss
    tryStompBoss();

    // 受伤
    if (st.invul <= 0) {
      var hit = hitByHazards();
      if (hit) hurtPlayer('hit');
    }

    // 掉出去
    if (st.y > G.lv.H + 60) {
      G.falls++; SAVE.falls++;
      saveSave();
      unlockAch('fall100');
      sfx('hurt');
      G.hearts--;
      G.combo = 0;
      if (G.hearts <= 0) { gameOver(); return; }
      resetLevelSoft();
      G.st.invul = 1.4;
      paintHud();
      return;
    }

    // 时间到
    if (G.timeLeft <= 0 && !G.lv.isBoss) {
      hurtPlayer('hit');
      G.timeLeft = G.lv.timeLimit * 0.5;
    }

    // 到终点
    var gl = G.lv.goal;
    if (gl && Math.abs(st.x + PW / 2 - gl.x) < gl.r + 6 && Math.abs(st.y + PH / 2 - gl.y) < gl.r + 16) {
      // Boss 关必须先把守卫打倒
      if (!G.lv.boss || !G.lv.boss.alive) winLevel();
    }

    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
    if (Math.floor(G.t * 10) % 3 === 0) paintTall();
    if (Math.floor(G.t * 10) % 12 === 0) paintHud();
  }

  // 站在移动台上跟随
  function ridePlat(dt) {
    var st = G.st;
    if (!st || !st.onGround) return;
    for (var i = 0; i < G.lv.plats.length; i++) {
      var p = G.lv.plats[i];
      if (p.kind !== 'move') continue;
      var pp = platPos(p, G.t);
      if (st.x + PW > pp.x && st.x < pp.x + p.w && Math.abs(st.y + PH - pp.y) < 5) {
        st.x = clamp(st.x, pp.x - PW + 4, pp.x + p.w - 4);
      }
    }
  }

  function collectCheck() {
    var st = G.st;
    var cx = st.x + PW / 2, cy = st.y + PH / 2;
    var lv = G.lv, i;

    for (i = 0; i < lv.stars.length; i++) {
      var s = lv.stars[i];
      if (s.got) continue;
      if (Math.abs(s.x - cx) < 18 && Math.abs(s.y - cy) < 20) {
        s.got = 1;
        G.levelStars++; G.stars++;
        SAVE.stars++;
        G.combo++;
        G.maxCombo = Math.max(G.maxCombo, G.combo);
        addScore(STAR_PTS + Math.min(G.combo, 10) * 2, s.x, s.y - 10);
        burst(s.x, s.y, 12, '#ffd166');
        ring(s.x, s.y, '#ffd166');
        sfx('star');
        saveSave();
        if (SAVE.stars >= 30) unlockAch('stars30');
        if (SAVE.stars >= 90) unlockAch('stars90');
        if (SAVE.stars >= 150) unlockAch('stars150');
        paintHud();
      }
    }

    for (i = 0; i < lv.gems.length; i++) {
      var gm = lv.gems[i];
      if (gm.got) continue;
      if (Math.abs(gm.x - cx) < 18 && Math.abs(gm.y - cy) < 20) {
        gm.got = 1;
        G.levelGems++; G.gems++;
        SAVE.gems++;
        G.combo++;
        G.maxCombo = Math.max(G.maxCombo, G.combo);
        addScore(GEM_PTS + 8, gm.x, gm.y - 10);
        burst(gm.x, gm.y, 16, '#ff86b3');
        ring(gm.x, gm.y, '#ff86b3');
        sfx('gem');
        saveSave();
        if (SAVE.gems >= 10) unlockAch('gems10');
        if (SAVE.gems >= 40) unlockAch('gems40');
        paintHud();
      }
    }

    // 碎砖：站上去开始读秒
    for (i = 0; i < lv.plats.length; i++) {
      var p = lv.plats[i];
      if (p.kind !== 'crumble' || p.gone) continue;
      var pp = platPos(p, G.t);
      var onIt = st.onGround && Math.abs(st.y + PH - pp.y) < 4 && st.x + PW > pp.x && st.x < pp.x + p.w;
      if (onIt) {
        p.crumbleT += FIXED_DT;
        if (p.crumbleT > P.crumbleDelay) {
          p.gone = 1;
          G.levelCrum++;
          sfx('crumble');
          burst(pp.x + p.w / 2, pp.y, 10, '#8a6531');
          if (G.levelCrum === 1) unlockAch('noCrum');
        }
      }
    }
  }
