  /* ================= DOM ================= */
  function $(id) { return document.getElementById(id); }
  function setTxt(id, v) { var e = $(id); if (e) e.textContent = v; }

  function paintHud() {
    var p = G.p;
    setTxt('vCh', (G.ch + 1) + '/' + CH_N);
    setTxt('vLv', (G.li + 1) + '/' + LV_PER_CH);
    setTxt('vHp', Math.round(p.hp));
    setTxt('vAm', p.mag + '/' + MAG);
    var left = G.lv ? aliveCount() : 0;
    setTxt('vLeft', left);
    var acc = G.shots ? Math.round(G.hits / G.shots * 100) : '—';
    setTxt('vAcc', G.shots ? acc + '%' : '—');
    var hp = $('tHp'), cl = $('tCl');
    if (hp) hp.style.width = clamp(p.hp, 0, 100) + '%';
    if (cl) {
      var total = G.lv ? G.lv.foes.length : 0;
      var done = total ? (total - left) / total : 0;
      cl.style.width = Math.round(clamp(done, 0, 1) * 100) + '%';
    }
    setTxt('tHpT', '血 ' + Math.round(p.hp));
    setTxt('tClT', '剩 ' + left);
    setTxt('footL', CH_N > 0 ? ('层 ' + (G.ch + 1) + ' · 关 ' + (G.li + 1) + ' · ' + CHAPTERS[G.ch].name) : '—');
    setTxt('footR', '种子 ' + G.seed);
  }

  function overlay(on) {
    var ov = $('ov');
    if (!ov) return;
    if (on) ov.classList.remove('hide'); else ov.classList.add('hide');
  }
  function hideOverlay() { overlay(false); }

  function showOverlay(k, h, p, nums, keys, rank) {
    setTxt('ovK', k); setTxt('ovH', h);
    var pp = $('ovP'); if (pp) pp.innerHTML = p || '';
    var nn = $('ovNums'); if (nn) nn.innerHTML = nums || '';
    var kk = $('ovKeys'); if (kk) kk.innerHTML = keys || '';
    var rr = $('ovRank'); if (rr) rr.textContent = rank || '';
    overlay(true);
  }

  function showWin(pts) {
    var isLast = (G.ch === CH_N - 1 && G.li === LV_PER_CH - 1);
    var rk = rankOf(G.score);
    var acc = G.levelShots ? Math.round(G.levelHits / G.levelShots * 100) : 0;
    var cleared = 0, kk;
    for (kk in SAVE.clears) if (SAVE.clears.hasOwnProperty(kk)) cleared++;
    showOverlay(
      isLast ? 'ALL CLEAR' : 'CLEAR',
      isLast ? '整座清空了' : ('第 ' + (G.ch + 1) + ' 章 · 第 ' + (G.li + 1) + ' 层清空'),
      isLast
        ? '十二层走完，墙是逐列射出来的，人是逐笔画的，枪声是当场算的。'
        : '这一层没人了。出口这会儿才认你。',
      '本层 <b>' + pts + '</b> / ' + PER_MAX + '　·　总分 <b>' + G.score + '</b><br>'
      + '击杀 ' + G.levelKills + '　命中率 ' + acc + '%　用时 ' + G.levelT.toFixed(1) + 's　受伤 ' + G.levelDmg,
      '已清 ' + cleared + '/12 层　·　最高分 ' + SAVE.best,
      rk[1] + ' · ' + rk[2]
    );
    var go = $('btnGo'), bot = $('btnBot');
    if (go) { go.textContent = isLast ? '再来一局' : '下一层'; go.onclick = function () { initAudio(); if (isLast) startRun(); else nextLevel(); }; }
    if (bot) { bot.textContent = '回到起点'; bot.onclick = function () { initAudio(); startRun(); }; }
    G.mode = 'win';
    sfx('clear');
    if (G.score > SAVE.best) { SAVE.best = G.score; }
    if (isLast) { unlockAch('ch3'); pushRun(G.score); }
    saveSave();
    paintHud(); renderAchs(); renderChapters();
  }

  function showGameOver() {
    var rk = rankOf(G.score);
    var cleared = 0, kk;
    for (kk in SAVE.clears) if (SAVE.clears.hasOwnProperty(kk)) cleared++;
    showOverlay('GAME OVER', '这层没清完',
      '血用完了。你在第 ' + (G.ch + 1) + ' 章第 ' + (G.li + 1) + ' 层倒下，还剩 ' + aliveCount() + ' 个没清。',
      '总分 <b>' + G.score + '</b>　击杀 <b>' + G.kills + '</b>　命中率 <b>'
      + (G.shots ? Math.round(G.hits / G.shots * 100) : 0) + '%</b><br>'
      + '已清 ' + cleared + '/12 层　·　最高分 ' + Math.max(SAVE.best, G.score),
      '按空格或点下面按钮，从第一层重来',
      rk[1] + ' · ' + rk[2]
    );
    var go = $('btnGo'), bot = $('btnBot');
    if (go) { go.textContent = '重来'; go.onclick = function () { initAudio(); startRun(); }; }
    if (bot) { bot.textContent = '回到起点'; bot.onclick = function () { initAudio(); startRun(); }; }
    paintHud();
  }

  function renderChapters() {
    var box = $('chs');
    if (!box) return;
    var html = '';
    for (var c = 0; c < CH_N; c++) {
      var done = 0;
      for (var l = 0; l < LV_PER_CH; l++) if (SAVE.clears[c * LV_PER_CH + l]) done++;
      html += '<div class="chc" data-ch="' + c + '"><b>' + CHAPTERS[c].n + ' · ' + CHAPTERS[c].name + '</b>'
        + '<span>' + done + '/' + LV_PER_CH + ' 层已清</span>'
        + '<i>' + CHAPTERS[c].tip + '</i></div>';
    }
    box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll('.chc'), function (el) {
      el.onclick = function () {
        initAudio();
        var c = +el.getAttribute('data-ch');
        G.seed = 1 + ((SAVE.plays * 37) % 90000);
        beginLevel(c, 0);
      };
    });
  }

  function renderAchs() {
    var box = $('achs');
    if (!box) return;
    var on = 0, html = '';
    for (var i = 0; i < ACHS.length; i++) {
      var a = ACHS[i], got = !!SAVE.achs[a.id];
      if (got) on++;
      html += '<div class="ach' + (got ? ' on' : '') + '"><u>' + (got ? '✓' : '·') + '</u>'
        + '<span><b>' + a.n + '</b><br>' + a.d + '</span></div>';
    }
    box.innerHTML = html;
    setTxt('achN', on + '/' + ACHS.length);
  }

  /* ================= 输入 ================= */
  function bindInput() {
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.fwd = 1;
      else if (k === 's' || k === 'arrowdown') keys.back = 1;
      else if (k === 'a') keys.left = 1;
      else if (k === 'd') keys.right = 1;
      else if (k === 'arrowleft') keys.turnL = 1;
      else if (k === 'arrowright') keys.turnR = 1;
      else if (k === ' ') { keys.fire = 1; if (G.mode === 'ready' || G.mode === 'over' || G.mode === 'win') { initAudio(); startRun(); } e.preventDefault(); }
      else if (k === 'r') reload();
      else if (k === 'p') togglePause();
      else if (k === 'm') toggleMute();
      if (k === 'arrowup' || k === 'arrowdown' || k === ' ') e.preventDefault();
    }, { passive: false });

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keys.fwd = 0;
      else if (k === 's' || k === 'arrowdown') keys.back = 0;
      else if (k === 'a') keys.left = 0;
      else if (k === 'd') keys.right = 0;
      else if (k === 'arrowleft') keys.turnL = 0;
      else if (k === 'arrowright') keys.turnR = 0;
      else if (k === ' ') keys.fire = 0;
    });

    if (!cv) return;
    // 鼠标锁定：有就 movementX 转身，左键开火
    cv.addEventListener('click', function () {
      initAudio();
      if (cv.requestPointerLock && !('ontouchstart' in window)) {
        try { cv.requestPointerLock(); } catch (e) {}
      }
    });
    document.addEventListener('mousemove', function (e) {
      if (document.pointerLockElement === cv) {
        G.p.a = normAng(G.p.a + (e.movementX || 0) * 0.0026);
      }
    });
    cv.addEventListener('mousedown', function (e) {
      if (e.button === 0) { keys.fire = 1; initAudio(); }
    });
    window.addEventListener('mouseup', function (e) { if (e.button === 0) keys.fire = 0; });

    // 触屏摇杆
    var stick = $('stick'), knob = $('stickK');
    if (stick) {
      var rect = null, sid = null;
      stick.addEventListener('pointerdown', function (e) {
        sid = e.pointerId;
        rect = stick.getBoundingClientRect();
        stickV.on = 1;
        try { stick.setPointerCapture(sid); } catch (er) {}
        moveStick(e);
        e.preventDefault();
      });
      function moveStick(e) {
        if (!rect) return;
        var dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        var dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        var m = Math.hypot(dx, dy);
        if (m > 1) { dx /= m; dy /= m; }
        stickV.x = dx; stickV.y = dy;
        if (knob) knob.style.transform = 'translate(' + (dx * 26) + 'px,' + (dy * 26) + 'px)';
      }
      stick.addEventListener('pointermove', function (e) { if (e.pointerId === sid) { moveStick(e); e.preventDefault(); } });
      function endStick(e) {
        if (e.pointerId !== sid) return;
        sid = null; stickV.on = 0; stickV.x = 0; stickV.y = 0;
        if (knob) knob.style.transform = 'translate(0,0)';
      }
      stick.addEventListener('pointerup', endStick);
      stick.addEventListener('pointercancel', endStick);
    }
    function bindHold(id, on, off) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('pointerdown', function (e) { initAudio(); on(); e.preventDefault(); });
      el.addEventListener('pointerup', function (e) { off(); e.preventDefault(); });
      el.addEventListener('pointercancel', function () { off(); });
      el.addEventListener('pointerleave', function () { off(); });
    }
    bindHold('btnTurnL', function () { keys.turnL = 1; }, function () { keys.turnL = 0; });
    bindHold('btnTurnR', function () { keys.turnR = 1; }, function () { keys.turnR = 0; });
    bindHold('btnFire', function () { keys.fire = 1; }, function () { keys.fire = 0; });
  }

  function togglePause() {
    if (G.mode === 'run') {
      G.mode = 'pause';
      showOverlay('PAUSED', '停一下', '按 P 或点下面按钮继续。', '已清 ' + (G.lv ? (G.lv.foes.length - aliveCount()) : 0) + '/' + (G.lv ? G.lv.foes.length : 0) + ' 个', '', '');
      var go = $('btnGo'), bot = $('btnBot');
      if (go) { go.textContent = '继续'; go.onclick = function () { G.mode = 'run'; overlay(false); }; }
      if (bot) { bot.textContent = '重开这一层'; bot.onclick = function () { beginLevel(G.ch, G.li); }; }
    } else if (G.mode === 'pause') {
      G.mode = 'run'; overlay(false);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (MG) MG.gain.value = muted ? 0 : 0.42;
  }

  /* ================= 主循环 ================= */
  var FIXED = 1 / 60, accT = 0, lastT = 0, rafId = 0;

  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    if (!lastT) lastT = ts;
    var dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt > 0.25) dt = 0.25;
    accT += dt;
    var guard = 0;
    while (accT >= FIXED && guard++ < 6) {
      update(FIXED);
      accT -= FIXED;
    }
    render(G.t);
  }
