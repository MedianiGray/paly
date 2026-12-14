  /* =========================================================
     UI
     ========================================================= */
  var toastT = 0, toastMsg = '';

  function toast(m) {
    toastMsg = m;
    toastT = 2.6;
  }

  function paintHud() {
    setTxt('vOdo', (G.odo * 0.00004).toFixed(2));
    setTxt('vFuel', Math.round(G.fuel));
    setTxt('vDmg', Math.round(G.dmg));
    setTxt('vBcn', G.lit + '/' + WORLD.beaconR);
    var spd = Math.sqrt(G.car.vx * G.car.vx + G.car.vy * G.car.vy);
    setTxt('vSpd', Math.round(spd * 0.144));
    var bi = biomeAt(G.car.x, G.car.y, G.seed);
    setTxt('vBiome', BIOS[bi].name);

    var tf = $id('tFu'), td = $id('tDm'), tb = $id('tBc');
    if (tf) tf.style.width = clamp(G.fuel, 0, 100) + '%';
    if (td) td.style.width = clamp(G.dmg, 0, 100) + '%';
    if (tb) tb.style.width = (G.lit / WORLD.beaconR * 100) + '%';

    var fl = $id('footL');
    if (fl) {
      var nm = ['车库 · 起点', '正在路上', '正在路上'];
      fl.textContent = (G.mode === 'run' ? '里程 ' + (G.odo * 0.00004).toFixed(2) + ' km · ' + BIOS[bi].name
        : (G.mode === 'ready' ? '车库 · 起点' : nm[0]));
    }
  }

  function renderBios() {
    var box = $id('bios');
    if (!box) return;
    var h = '';
    for (var i = 0; i < BIOS.length; i++) {
      var B = BIOS[i];
      var on = G.bioSeen[B.id] ? ' on' : '';
      h += '<div class="bio' + on + '"><i style="background:' + B.col + '"></i><div>'
        + '<b>' + B.name + '</b><span>' + B.en + '</span>'
        + '<p>' + B.note + '</p></div></div>';
    }
    box.innerHTML = h;
  }

  function renderAchs() {
    var box = $id('achs');
    if (!box) return;
    var n = 0, h = '';
    for (var i = 0; i < ACHS.length; i++) {
      var a = ACHS[i];
      var on = SAVE.seen[a.id] ? ' on' : '';
      if (SAVE.seen[a.id]) n++;
      h += '<div class="ach' + on + '"><u>' + (SAVE.seen[a.id] ? '✓' : '·') + '</u><div>'
        + '<b>' + a.n + '</b><br>' + a.d + '</div></div>';
    }
    box.innerHTML = h;
    setTxt('achN', n + '/' + ACHS.length);
  }

  function unlock(id) {
    if (SAVE.seen[id]) return;
    SAVE.seen[id] = 1;
    renderAchs();
    sfx('ui');
    toast('成就 · ' + (function () {
      for (var i = 0; i < ACHS.length; i++) if (ACHS[i].id === id) return ACHS[i].n;
      return id;
    })());
    writeSave();
  }

  function checkAchs() {
    if (G.odo > 0) unlock('a1');
    if (G.lit >= 1) unlock('a2');
    var seen = 0;
    for (var k in G.bioSeen) if (G.bioSeen.hasOwnProperty(k)) seen++;
    if (seen >= 4) unlock('a3');
    if (seen >= 6) unlock('a4');
    if (G.odo > 3000 * 25 && !G.usedBrake) unlock('a5');
    if (G.stormKm > 1000) unlock('a6');
    if (G.lit >= WORLD.beaconR) unlock('a9');
    if (G.dayT < SKY.dusk && G.lit >= WORLD.beaconR) unlock('a10');
  }

  function overlay(on) {
    var ov = $id('ov');
    if (!ov) return;
    if (on) ov.classList.remove('hide');
    else ov.classList.add('hide');
  }

  function showOverlay(k, h, p, nums, keys, rank) {
    setTxt('ovK', k); setTxt('ovH', h);
    var pp = $id('ovP'); if (pp) pp.innerHTML = p || '';
    var nn = $id('ovNums'); if (nn) nn.innerHTML = nums || '';
    var kk = $id('ovKeys'); if (kk) kk.innerHTML = keys || '';
    var rr = $id('ovRank'); if (rr) rr.textContent = rank || '';
    overlay(true);
  }

  function rankOf(pts) {
    var r = RANKS[0];
    for (var i = 0; i < RANKS.length; i++) if (pts >= RANKS[i][0]) r = RANKS[i];
    return r;
  }

  function showWin(home) {
    var rk = rankOf(G.score);
    var km = (G.odo * 0.00004).toFixed(2);
    showOverlay(
      home ? 'HOME' : 'CLOSE',
      home ? '回到车库了' : '这一趟到此为止',
      home
        ? '油还有 ' + Math.round(G.fuel) + '，车况 ' + Math.round(G.dmg) + '。这箱油走到了头，路还在。'
        : '信标亮了 ' + G.lit + ' 个。灯会留在这儿，下一趟从它旁边过。',
      '信标 <b>' + G.lit + '/' + WORLD.beaconR + '</b>　·　里程 <b>' + km + ' km</b><br>'
      + '总分 <b>' + G.score + '</b>　·　历史最高 <b>' + SAVE.best + '</b>',
      '前五：' + (SAVE.runs.length ? SAVE.runs.map(function (r) { return r.pts; }).join(' · ') : '还没有'),
      rk[1] + ' · ' + rk[2]
    );
    var g = $id('btnGo'), b = $id('btnBot');
    if (g) { g.textContent = '再出发'; g.onclick = function () { initAudio(); startRun(); }; }
    if (b) { b.textContent = '回车库'; b.onclick = function () { initAudio(); G.mode = 'ready'; goReady(); }; }
  }

  function showOver(why) {
    var rk = rankOf(G.score);
    showOverlay('STRANDED', '抛在荒原上了',
      why + '。信标亮了 ' + G.lit + ' 个，剩下的路得下次接着走。',
      '信标 <b>' + G.lit + '/' + WORLD.beaconR + '</b>　·　里程 <b>' + (G.odo * 0.00004).toFixed(2) + ' km</b><br>'
      + '总分 <b>' + G.score + '</b>　·　历史最高 <b>' + SAVE.best + '</b>',
      '前五：' + (SAVE.runs.length ? SAVE.runs.map(function (r) { return r.pts; }).join(' · ') : '还没有'),
      rk[1] + ' · ' + rk[2]
    );
    var g = $id('btnGo'), b = $id('btnBot');
    if (g) { g.textContent = '再来一趟'; g.onclick = function () { initAudio(); startRun(); }; }
    if (b) { b.textContent = '回车库'; b.onclick = function () { initAudio(); G.mode = 'ready'; goReady(); }; }
  }

  function goReady() {
    BIOME_CACHE = Object.create(null); CACHE_N = 0;
    OBS_CACHE = Object.create(null);
    G.seed = 1 + (Math.floor(Date.now() / 1000) % 99991);
    garageClear(G.seed);
    G.car = { x: 0, y: 0, a: -Math.PI / 2, vx: 0, vy: 0, steer: 0, slip: 0, bob: 0, roll: 0 };
    G.fuel = 100; G.dmg = 100; G.odo = 0; G.score = 0; G.lit = 0;
    G.dayT = 0.30; G.trail = []; G.parts = []; G.bcn = makeBeacons(G.seed);
    G.cans = makeFuelCans(G.seed); G.bioSeen = {}; G.stormT = 0; G.stormOn = 0;
    G.mode = 'ready';
    renderBios();
    paintHud();
    showOverlay('READY', '荒原',
      '八个信标散在四周，油只有一箱。<br>点亮才认路，回库才算这一趟。',
      '地图半径 <b>2.9 km</b>　·　信标 <b>8</b>　·　地貌 <b>6</b> 种<br>车是后驱的，甩尾比刹车快',
      'W 油门　·　S 刹车 / 倒车　·　A D 转向　·　空格 手刹　·　M 静音　·　P 暂停',
      '');
    readyBtns();
  }

  function readyBtns() {
    var g = $id('btnGo'), b = $id('btnBot');
    if (g) { g.textContent = '出发'; g.onclick = function () { initAudio(); G.bot = 0; startRun(); }; }
    if (b) { b.textContent = '让它自己开'; b.onclick = function () { initAudio(); G.bot = 1; startRun(); }; }
  }

  /* =========================================================
     输入
     ========================================================= */
  var keys = Object.create(null);
  var touch = { on: 0, dx: 0, dy: 0, gas: 0, brake: 0 };

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      keys[k] = 1;
      if (k === ' ' || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') e.preventDefault();
      if (k === 'm') { initAudio(); setMuted(!MUTED); toast(MUTED ? '静音' : '声音开'); }
      if (k === 'p') { if (G.mode === 'run') { G.mode = 'pause'; showOverlay('PAUSED', '停一下', '轮子还在转，是时间停了。', '', '按 P 继续', ''); } else if (G.mode === 'pause') { G.mode = 'run'; overlay(false); } }
      if (k === 'r' && G.mode !== 'ready') { startRun(); overlay(false); }
    });
    window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = 0; });

    var stick = $id('stick'), knob = $id('stickK');
    if (stick) {
      var active = 0, cx0 = 0, cy0 = 0;
      var move = function (t) {
        var r = stick.getBoundingClientRect();
        var x = t.clientX - (r.left + r.width / 2);
        var y = t.clientY - (r.top + r.height / 2);
        var m = Math.sqrt(x * x + y * y);
        var lim = r.width * 0.36;
        if (m > lim) { x = x / m * lim; y = y / m * lim; }
        touch.dx = x / lim; touch.dy = y / lim;
        if (knob) knob.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      };
      stick.addEventListener('touchstart', function (e) {
        active = 1; move(e.touches[0]); e.preventDefault();
      }, { passive: false });
      stick.addEventListener('touchmove', function (e) {
        if (active) move(e.touches[0]);
        e.preventDefault();
      }, { passive: false });
      stick.addEventListener('touchend', function (e) {
        active = 0; touch.dx = 0; touch.dy = 0;
        if (knob) knob.style.transform = 'translate(0,0)';
        e.preventDefault();
      }, { passive: false });
    }

    var bg = $id('btnGas'), bb = $id('btnBrake');
    if (bg) {
      bg.addEventListener('touchstart', function (e) { touch.gas = 1; e.preventDefault(); }, { passive: false });
      bg.addEventListener('touchend', function (e) { touch.gas = 0; e.preventDefault(); }, { passive: false });
      bg.addEventListener('touchcancel', function () { touch.gas = 0; });
    }
    if (bb) {
      bb.addEventListener('touchstart', function (e) { touch.brake = 1; e.preventDefault(); }, { passive: false });
      bb.addEventListener('touchend', function (e) { touch.brake = 0; e.preventDefault(); }, { passive: false });
      bb.addEventListener('touchcancel', function () { touch.brake = 0; });
    }

    cv = $id('cv');
    if (cv) {
      cv.addEventListener('pointerdown', function () { initAudio(); });
    }
  }

  function readInput() {
    var thr = 0, br = 0, st = 0;
    if (keys['w'] || keys['arrowup']) thr = 1;
    if (keys['s'] || keys['arrowdown']) br = 1;
    if (keys['a'] || keys['arrowleft']) st -= 1;
    if (keys['d'] || keys['arrowright']) st += 1;
    if (keys[' ']) br = Math.max(br, 1);

    if (touch.gas) thr = 1;
    if (touch.brake) br = 1;
    if (Math.abs(touch.dx) > 0.12) st += touch.dx > 0 ? 1 : -1;
    if (touch.dy < -0.35) thr = 1;
    if (touch.dy > 0.35) br = 1;

    if (G.bot) {
      var bd = botDrive();
      thr = bd.thr; br = bd.br; st = bd.st;
    }
    return { thr: clamp(thr, 0, 1), br: clamp(br, 0, 1), st: clamp(st, -1, 1) };
  }

  /* =========================================================
     主循环
     ========================================================= */
  var lastT = 0, acc = 0, FIXED = 1 / 120;

  function loop(ts) {
    if (!lastT) lastT = ts;
    var dt = Math.min((ts - lastT) / 1000, 0.06);
    lastT = ts;

    if (G.mode === 'run' && !G.freeze) {
      acc += dt;
      var guard = 0;
      while (acc >= FIXED && guard < 8) {
        acc -= FIXED;
        guard++;
        var inp = readInput();
        var r = stepCar(FIXED, inp.thr, inp.br, inp.st);
        G.t += FIXED;
        stepParts(FIXED);
        tryPickups();
        engineTone(r.spd, inp.thr);
        // 昼夜
        G.dayT = (G.dayT + FIXED / SKY.dayLen) % 1;
        // 沙暴
        G.stormT += FIXED;
        if (!G.stormOn && G.stormT > SKY.stormEvery) { G.stormOn = 1; G.stormT = 0; toast('沙暴起了'); }
        else if (G.stormOn && G.stormT > SKY.stormLen) { G.stormOn = 0; G.stormT = 0; toast('沙暴过了'); }
        if (G.stormOn) G.stormKm += r.spd * FIXED;

        // 结算判定
        if (G.fuel <= 0 && r.spd < 12) { failRun('没油了'); break; }
        if (G.dmg <= 0) { failRun('车散架了'); break; }
        var nearHome = dist(G.car.x, G.car.y, 0, 0) < 78;
        if (nearHome && G.lit > 0) { finishRun(true); break; }
      }
      if (G.mode === 'run') checkAchs();
      paintHud();
    } else if (G.mode === 'ready') {
      idleRender();
    } else {
      render();
    }

    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 34);
    if (toastT > 0) {
      toastT -= dt;
      var tl = $id('toast');
      if (tl) {
        if (toastT > 0) { tl.textContent = toastMsg; tl.style.opacity = Math.min(1, toastT * 1.6); tl.style.display = 'block'; }
        else tl.style.display = 'none';
      }
    }
    requestAnimationFrame(loop);
  }
