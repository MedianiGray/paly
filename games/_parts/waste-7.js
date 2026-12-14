  /* =========================================================
     托管驾驶
     ========================================================= */
  var botMem = { stuck: 0, rev: 0, tgt: -1, lastD: 1e9 };

  function nearestUnlit() {
    var best = -1, bd = 1e18;
    for (var i = 0; i < G.bcn.length; i++) {
      if (G.bcn[i].lit) continue;
      var d = dist(G.car.x, G.car.y, G.bcn[i].x, G.bcn[i].y);
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: bd };
  }

  function nearestCan() {
    var best = -1, bd = 1e18;
    for (var i = 0; i < G.cans.length; i++) {
      if (G.cans[i].got) continue;
      var d = dist(G.car.x, G.car.y, G.cans[i].x, G.cans[i].y);
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, d: bd };
  }

  function botDrive() {
    var c = G.car;
    var spd = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
    var bx = 0, by = 0;

    var u = nearestUnlit();
    var k = nearestCan();
    var wantHome = (u.i < 0);

    if (G.fuel < 26 && k.i >= 0 && k.d < 900) {
      bx = G.cans[k.i].x; by = G.cans[k.i].y;
    } else if (!wantHome) {
      bx = G.bcn[u.i].x; by = G.bcn[u.i].y;
    } else {
      bx = 0; by = 0;
    }

    var wantA = Math.atan2(by - c.y, bx - c.x);
    var da = angDiff(wantA, c.a);
    var st = clamp(da * 2.1, -1, 1);
    var dd = dist(c.x, c.y, bx, by);

    // 卡住检测
    if (spd < 24) botMem.stuck += FIXED; else botMem.stuck = Math.max(0, botMem.stuck - FIXED * 2);
    if (botMem.stuck > 1.1) { botMem.rev = 0.85; botMem.stuck = 0; }
    if (botMem.rev > 0) {
      botMem.rev -= FIXED;
      return { thr: 0, br: 1, st: -clamp(da * 2, -1, 1) };
    }

    // 油门：直就踩，弯大就收
    var straight = 1 - clamp(Math.abs(da) / 1.1, 0, 1);
    var thr = dd > 120 ? (0.45 + straight * 0.55) : 0.34;
    var br = 0;
    if (Math.abs(da) > 1.5 && spd > 210) { thr = 0.1; br = 0.5; }
    if (dd < 90 && wantHome) { thr = 0.28; }
    if (G.fuel < 6) thr *= 0.6;

    return { thr: clamp(thr, 0, 1), br: br, st: st };
  }

  /* =========================================================
     验收钩子
     ========================================================= */
  window.__state = function () {
    return {
      mode: G.mode, seed: G.seed,
      x: +G.car.x.toFixed(2), y: +G.car.y.toFixed(2), a: +G.car.a.toFixed(3),
      vx: +G.car.vx.toFixed(2), vy: +G.car.vy.toFixed(2),
      spd: +Math.sqrt(G.car.vx * G.car.vx + G.car.vy * G.car.vy).toFixed(2),
      fuel: +G.fuel.toFixed(2), dmg: +G.dmg.toFixed(2), odo: +G.odo.toFixed(1),
      lit: G.lit, score: G.score, dayT: +G.dayT.toFixed(3),
      stormOn: G.stormOn, bot: G.bot, biome: BIOS[biomeAt(G.car.x, G.car.y, G.seed)].id
    };
  };

  window.__beacons = function () {
    return G.bcn.map(function (b) {
      return { i: b.i, x: b.x, y: b.y, lit: b.lit, d: +dist(b.x, b.y, G.car.x, G.car.y).toFixed(1) };
    });
  };

  window.__cans = function () {
    return G.cans.map(function (k) {
      return { x: k.x, y: k.y, got: k.got, amt: k.amt };
    });
  };

  window.__biomeAt = function (x, y) {
    return { i: biomeAt(x, y, G.seed), id: BIOS[biomeAt(x, y, G.seed)].id };
  };

  window.__pose = function (x, y, a) {
    // 只在空地放人：周围 1 格内不能有障碍
    var pcx = Math.floor(x / CELL), pcy = Math.floor(y / CELL);
    for (var oy = -1; oy <= 1; oy++) {
      for (var ox = -1; ox <= 1; ox++) {
        var list = cellObstacles(pcx + ox, pcy + oy, G.seed);
        for (var i = 0; i < list.length; i++) {
          if (dist(x, y, list[i].x, list[i].y) < list[i].r + 26) return null;
        }
      }
    }
    G.car.x = x; G.car.y = y;
    if (a !== undefined) G.car.a = a;
    G.car.vx = 0; G.car.vy = 0;
    return { x: x, y: y, a: G.car.a };
  };

  window.__teleportBeacon = function (i) {
    var b = G.bcn[i];
    if (!b) return null;
    G.car.x = b.x + 20; G.car.y = b.y;
    G.car.vx = 0; G.car.vy = 0;
    return { x: G.car.x, y: G.car.y };
  };

  window.__forceFinish = function (home) { finishRun(!!home); };
  window.__startRun = function () { startRun(); };
  window.__bot = function (on) { G.bot = on ? 1 : 0; if (on) startRun(); };
  window.__freeze = function (on) { G.freeze = on ? 1 : 0; };

  /* 一次推进若干秒，不依赖 rAF —— 演示模式与截图都走它 */
  function simRun(sec, useBot) {
    var n = Math.floor((sec || 1) / FIXED);
    var last = null;
    for (var i = 0; i < n; i++) {
      var inp = useBot ? botDrive() : { thr: 1, br: 0, st: 0 };
      last = stepCar(FIXED, inp.thr, inp.br, inp.st);
      G.t += FIXED;
      stepParts(FIXED);
      tryPickups();
      G.dayT = (G.dayT + FIXED / SKY.dayLen) % 1;
      if (G.fuel <= 0 && last.spd < 12) break;
      if (G.dmg <= 0) break;
    }
    return window.__state();
  }
  window.__simDrive = function (sec, useBot) { return simRun(sec, useBot); };
  window.__setDay = function (v) { G.dayT = clamp(v, 0, 1); };
  window.__setStorm = function (on) { G.stormOn = on ? 1 : 0; };
  window.__goReady = function () { goReady(); };
  window.__step = function (n, thr, br, st) {
    var r = null;
    for (var i = 0; i < n; i++) {
      r = stepCar(FIXED, thr || 0, br || 0, st || 0);
      G.t += FIXED;
    }
    return r;
  };
  window.__setFuel = function (v) { G.fuel = clamp(v, 0, 100); };
  window.__setDmg = function (v) { G.dmg = clamp(v, 0, 100); };
  window.__pickAll = function () { tryPickups(); };

  /* =========================================================
     自检
     ========================================================= */
  function __audit() {
    var T = [], pass = 0, fail = 0, bad = [];
    function ok(name, cond, info) {
      T.push(name);
      if (cond) pass++;
      else { fail++; bad.push(name + (info ? (' · ' + info) : '')); }
    }

    var keepMode = G.mode, keepFuel = G.fuel, keepDmg = G.dmg;

    // ---- 常量 ----
    ok('CELL 是 64', CELL === 64, '' + CELL);
    ok('极速为正', CAR.maxSpd > 100, '' + CAR.maxSpd);
    ok('信标 8 个', WORLD.beaconR === 8, '' + WORLD.beaconR);
    ok('群系 6 种', BIOS.length === 6, '' + BIOS.length);
    ok('成就 10 条', ACHS.length === 10, '' + ACHS.length);
    ok('评级 6 档', RANKS.length === 6, '' + RANKS.length);
    ok('固定步长 1/120', Math.abs(FIXED - 1 / 120) < 1e-9, '' + FIXED);

    // ---- 噪声确定性 ----
    var n1 = fbm(12.34, 56.78, 7, 3);
    var n2 = fbm(12.34, 56.78, 7, 3);
    var n3 = fbm(12.34, 56.78, 8, 3);
    ok('噪声可复现', n1 === n2, n1 + ' vs ' + n2);
    ok('换种子就变', Math.abs(n1 - n3) > 1e-9, n1 + ' vs ' + n3);

    // ---- 群系分布：采样 4000 点，6 种都要出现 ----
    var cnt = [0, 0, 0, 0, 0, 0];
    var total = 0;
    for (var sy = -12; sy <= 12; sy++) {
      for (var sx = -12; sx <= 12; sx++) {
        var wx = sx * 260, wy = sy * 260;
        if (Math.sqrt(wx * wx + wy * wy) > WORLD.radius) continue;
        var bi = biomeIdxAt(wx, wy, 12345);
        cnt[bi]++; total++;
      }
    }
    var kinds = 0;
    for (var ci = 0; ci < 6; ci++) if (cnt[ci] > 0) kinds++;
    ok('六种地貌都能生成', kinds === 6, JSON.stringify(cnt));
    ok('没有一种地貌霸屏', Math.max.apply(null, cnt) / total < 0.55, JSON.stringify(cnt));

    // ---- 群系属性合法 ----
    var attrOk = true;
    for (var gi = 0; gi < BIOS.length; gi++) {
      var B = BIOS[gi];
      if (!(B.grip > 0 && B.grip <= 1.2)) attrOk = false;
      if (!(B.roll > 0)) attrOk = false;
      if (!/^#[0-9a-f]{6}$/i.test(B.col)) attrOk = false;
    }
    ok('群系属性合法', attrOk);

    // ---- 信标布置 ----
    var bs = makeBeacons(777);
    var inRing = true, noDup = true;
    for (var b1 = 0; b1 < bs.length; b1++) {
      var rr = Math.sqrt(bs[b1].x * bs[b1].x + bs[b1].y * bs[b1].y);
      if (rr < WORLD.beaconRing[0] * 0.9 || rr > WORLD.beaconRing[1] * 1.05) inRing = false;
      for (var b2 = b1 + 1; b2 < bs.length; b2++) {
        if (dist(bs[b1].x, bs[b1].y, bs[b2].x, bs[b2].y) < 200) noDup = false;
      }
    }
    ok('信标都在环带上', inRing);
    ok('信标互不重叠', noDup);

    // ---- 油桶 ----
    var cs = makeFuelCans(777);
    ok('油桶够量', cs.length >= 20, '' + cs.length);
    var canIn = true;
    for (var c1 = 0; c1 < cs.length; c1++) {
      if (Math.sqrt(cs[c1].x * cs[c1].x + cs[c1].y * cs[c1].y) > WORLD.radius) canIn = false;
      if (!(cs[c1].amt > 0)) canIn = false;
    }
    ok('油桶都在界内且给油', canIn);

    // ---- 物理：起步 / 刹车 / 转向 ----
    startRun();
    G.car.a = 0;
    window.__step(120, 1, 0, 0);
    var v1 = Math.sqrt(G.car.vx * G.car.vx + G.car.vy * G.car.vy);
    ok('踩一秒油门会动', v1 > 40, v1.toFixed(1));

    window.__step(90, 0, 1, 0);
    var v2 = Math.sqrt(G.car.vx * G.car.vx + G.car.vy * G.car.vy);
    ok('刹一秒半会慢下来', v2 < v1, v1.toFixed(1) + ' → ' + v2.toFixed(1));

    // 转向
    startRun();
    G.car.a = 0;
    window.__step(40, 1, 0, 0);
    var a0 = G.car.a;
    window.__step(40, 1, 0, 1);
    ok('打方向会改朝向', Math.abs(G.car.a - a0) > 0.12, a0.toFixed(2) + ' → ' + G.car.a.toFixed(2));

    // 低速转不动
    startRun();
    G.car.a = 0;
    window.__step(20, 0, 0, 1);
    ok('停着转不动', Math.abs(G.car.a) < 0.02, G.car.a.toFixed(3));

    // ---- 侧滑：盐碱比砾漠滑 ----
    function slipTest(biomeId) {
      BIOME_CACHE = Object.create(null);
      for (var yy = -2; yy <= 2; yy++) for (var xx = -2; xx <= 2; xx++) BIOME_CACHE[xx + ',' + yy] = biomeId;
      G.car = { x: 0, y: 0, a: 0, vx: 260, vy: 0, steer: 0, slip: 0, bob: 0, roll: 0 };
      G.seed = 1;
      G.fuel = 100;
      window.__step(30, 0, 0, 0);
      return Math.abs(-G.car.vx * Math.sin(G.car.a) + G.car.vy * Math.cos(G.car.a));
    }
    var gGravel = slipTest(0);
    var gSalt = slipTest(1);
    ok('盐碱比砾漠滑', gSalt >= gGravel, gGravel.toFixed(2) + ' vs ' + gSalt.toFixed(2));

    // ---- 油耗 ----
    startRun();
    var f0 = G.fuel;
    window.__step(240, 1, 0, 0);
    ok('踩油门会掉油', G.fuel < f0, f0.toFixed(1) + ' → ' + G.fuel.toFixed(1));

    // ---- 没油开不动 ----
    startRun();
    G.fuel = 0;
    G.car.vx = 0; G.car.vy = 0;
    window.__step(120, 1, 0, 0);
    var v0 = Math.sqrt(G.car.vx * G.car.vx + G.car.vy * G.car.vy);
    ok('没油油门无效', v0 < 20, v0.toFixed(1));

    // ---- 边界软墙 ----
    startRun();
    G.car.x = WORLD.radius - 6; G.car.y = 0; G.car.a = 0;
    G.car.vx = 300; G.car.vy = 0;
    window.__step(60, 1, 0, 0);
    var rr2 = Math.sqrt(G.car.x * G.car.x + G.car.y * G.car.y);
    ok('出界会被拉回', rr2 <= WORLD.radius + 1, rr2.toFixed(1));

    // ---- 拾取油桶 ----
    startRun();
    if (G.cans.length) {
      var kk = G.cans[0];
      G.fuel = 40;
      G.car.x = kk.x; G.car.y = kk.y;
      tryPickups();
      ok('开到油桶上会加油', G.fuel > 40 && kk.got, G.fuel.toFixed(1));
      ok('油桶拿过就不会再拿', (function () {
        var f1 = G.fuel; tryPickups(); return Math.abs(G.fuel - f1) < 1e-6;
      })());
    } else { ok('油桶列表非空', false, '0'); ok('油桶去重', false); }

    // ---- 点亮信标 ----
    startRun();
    if (G.bcn.length) {
      G.car.x = G.bcn[0].x; G.car.y = G.bcn[0].y;
      tryPickups();
      ok('开到信标会点亮', G.bcn[0].lit && G.lit === 1, '' + G.lit);
      ok('点亮加分', G.score >= SCORE.perBeacon, '' + G.score);
    } else { ok('信标列表非空', false, '0'); ok('点亮加分', false); }

    // ---- 结算 ----
    startRun();
    G.lit = 3; G.score = SCORE.perBeacon * 3; G.odo = 20000; G.fuel = 30; G.dmg = 70;
    finishRun(true);
    ok('回库结算有分', G.score > SCORE.perBeacon * 3, '' + G.score);
    ok('结算会记一局', SAVE.runs.length > 0, '' + SAVE.runs.length);
    ok('前五最多五条', SAVE.runs.length <= 5, '' + SAVE.runs.length);
    ok('评级能算', rankOf(G.score)[1].length > 0, rankOf(G.score)[1]);

    // ---- 存档键 ----
    ok('存档键名固定', SAVE_KEY === 'paly_waste_v1', SAVE_KEY);
    ok('榜键名固定', RUN_KEY === 'paly.waste.runs', RUN_KEY);

    // ---- 页面结构 ----
    ok('画布存在', !!$id('cv'));
    ok('覆盖层存在', !!$id('ov'));
    var hudIds = ['vOdo', 'vFuel', 'vDmg', 'vBcn', 'vSpd', 'vBiome'];
    var hudOk = true;
    for (var hi = 0; hi < hudIds.length; hi++) if (!$id(hudIds[hi])) hudOk = false;
    ok('HUD 六读数齐', hudOk);
    ok('地貌卡六张', (document.querySelectorAll('#bios .bio') || []).length === 6,
      '' + document.querySelectorAll('#bios .bio').length);
    ok('成就卡十条', (document.querySelectorAll('#achs .ach') || []).length === 10,
      '' + document.querySelectorAll('#achs .ach').length);
    ok('页脚断言位存在', !!$id('footAssert'));

    // ---- 渲染不抛 ----
    var renderOk = true;
    try { G.mode = 'run'; render(); } catch (e) { renderOk = false; }
    ok('一帧渲染不抛', renderOk);

    // ---- 回到可玩状态 ----
    startRun();
    G.mode = 'run';

    return {
      ok: fail === 0, total: T.length, pass: pass, fail: fail,
      bad: bad, bios: BIOS.length, achs: ACHS.length, beacons: WORLD.beaconR
    };
  }

  window.__audit = __audit;

  /* =========================================================
     启动
     ========================================================= */
  /* 演示模式：?demo=1&t=8&d=0.9&storm=1 —— 同步跑到指定时刻就停住，可直接截图 */
  function demoFromUrl() {
    var q = location.search || '';
    if (q.indexOf('demo') < 0) return false;
    var mt = /[?&]t=([\d.]+)/.exec(q);
    var md = /[?&]d=([\d.]+)/.exec(q);
    var sec = mt ? parseFloat(mt[1]) : 8;
    startRun();
    G.bot = 1;
    if (md) G.dayT = clamp(parseFloat(md[1]), 0, 1);
    if (/[?&]storm/.test(q)) G.stormOn = 1;
    simRun(sec, true);
    cam.x = G.car.x + G.car.vx * 0.42;
    cam.y = G.car.y + G.car.vy * 0.42;
    cam.zoom = 1 - clamp(Math.sqrt(G.car.vx * G.car.vx + G.car.vy * G.car.vy) / CAR.maxSpd, 0, 1) * 0.16;
    G.freeze = 1;
    paintHud();
    renderBios();
    renderAchs();
    render();
    return true;
  }

  function boot() {
    loadSave();
    initCanvas();
    bindInput();
    renderBios();
    renderAchs();

    if (demoFromUrl()) {
      requestAnimationFrame(loop);
      try {
        var st = window.__state();
        var fd = $id('footR');
        if (fd) fd.textContent = '演示 · ' + (st.biome) + ' · ' + st.spd.toFixed(0) + ' u/s';
        var fb = $id('footAssert');
        if (fb) fb.textContent = '演示模式 · 分母页自检';
      } catch (e0) {}
      return;
    }

    goReady();
    requestAnimationFrame(loop);

    try {
      var a = __audit();
      window.__auditResult = a;
      var f = $id('footR');
      if (f) f.textContent = '种子 ' + G.seed + ' · 自检 ' + a.pass + '/' + a.total;
      var fa = $id('footAssert');
      if (fa) fa.textContent = '断言 ' + a.total + ' ／ 通过 ' + a.pass + (a.fail ? (' ／ 未过 ' + a.fail) : '');
    } catch (e) {}

    // 自检会把状态推着走一遍，跑完必须回到车库，别让玩家一进来就看见结算
    try {
      G.bot = 0; G.freeze = 0;
      goReady();
    } catch (e2) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})();
