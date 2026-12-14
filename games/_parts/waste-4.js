  /* =========================================================
     状态与物理：自行车模型 + 侧向摩擦，一格一格推
     ========================================================= */

  var G = {
    mode: 'ready',
    seed: 1,
    t: 0,
    car: { x: 0, y: 0, a: -Math.PI / 2, vx: 0, vy: 0, steer: 0, slip: 0, bob: 0, roll: 0 },
    fuel: 100,
    dmg: 100,
    odo: 0,
    bcn: [],
    cans: [],
    lit: 0,
    dayT: 0.30,
    stormT: 0,
    stormOn: 0,
    usedBrake: 0,
    bioSeen: {},
    trail: [],
    parts: [],
    score: 0,
    best: 0,
    bot: 0,
    freeze: 0,
    shake: 0,
    stormKm: 0,
    homeBonus: 0,
    started: 0
  };

  var SAVE = { best: 0, runs: [], seen: {} };

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        SAVE.best = o.best || 0;
        SAVE.seen = o.seen || {};
      }
      var rr = localStorage.getItem(RUN_KEY);
      if (rr) SAVE.runs = JSON.parse(rr) || [];
    } catch (e) {
      SAVE.best = 0; SAVE.runs = []; SAVE.seen = {};
    }
  }

  function pushRun(pts, lit, odo, dmg) {
    var row = { pts: Math.round(pts), lit: lit, odo: Math.round(odo), dmg: Math.round(dmg), at: Date.now() };
    SAVE.runs.push(row);
    SAVE.runs.sort(function (a, b) { return b.pts - a.pts; });
    SAVE.runs = SAVE.runs.slice(0, 5);
    try { localStorage.setItem(RUN_KEY, JSON.stringify(SAVE.runs)); } catch (e) {}
  }

  function writeSave() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        best: Math.round(Math.max(SAVE.best, G.score)),
        seen: G.bioSeen
      }));
    } catch (e) {}
  }

  /* ---------- 障碍：残城与枯林里有实体，裂谷没有 ---------- */
  var OBS_CACHE = Object.create(null);

  function cellObstacles(cx, cy, seed) {
    var k = cx + '|' + cy;
    var v = OBS_CACHE[k];
    if (v) return v;
    var bi = cellBiome(cx, cy, seed);
    var out = [];
    if (bi === 4 || bi === 2) {
      // 密度场调制：废墟成片、林地成丛，别均匀撒
      var dens = fbm(cx * 0.052, cy * 0.052, seed + 1701, 2);
      var p = (bi === 4 ? 0.66 : 0.52) * (0.22 + dens * 1.05);
      var h = hash2(cx + 7, cy + 13, seed + 909);
      if (h < p) {
        var n = h < p * 0.34 ? 2 : 1;
        for (var i = 0; i < n; i++) {
          var hx = hash2(cx + i * 3, cy + i * 5, seed + 131);
          var hy = hash2(cx - i * 7, cy + i * 2, seed + 271);
          out.push({
            x: (cx + 0.10 + hx * 0.80) * CELL,
            y: (cy + 0.10 + hy * 0.80) * CELL,
            r: bi === 4 ? 11 + hy * 13 : 8 + hy * 7,
            kind: bi === 4 ? 'wall' : 'stump',
            rot: (hx - 0.5) * 0.5
          });
        }
      }
    }
    OBS_CACHE[k] = out;
    return out;
  }

  /* ---------- 物理一步 ---------- */
  function stepCar(dt, throttle, brakeIn, steerIn) {
    var c = G.car;
    var bi = biomeAt(c.x, c.y, G.seed);
    var B = BIOS[bi];

    // 记录见过的地貌
    if (G.mode === 'run') G.bioSeen[B.id] = 1;

    // 转向（速度越低越转不动，倒车反向）
    var spd = Math.sqrt(c.vx * c.vx + c.vy * c.vy);
    var steerAuth = clamp(spd / 130, 0, 1) * CAR.turnMax;
    var fwd = (c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a));
    var sgn = fwd >= 0 ? 1 : -1;
    c.a += steerIn * steerAuth * dt * sgn;
    c.steer = lerp(c.steer, steerIn, clamp(dt * 12, 0, 1));

    // 分解为前向 / 侧向
    var ca = Math.cos(c.a), sa = Math.sin(c.a);
    var vf = c.vx * ca + c.vy * sa;
    var vs = -c.vx * sa + c.vy * ca;

    // 油门与刹车
    var thr = throttle;
    if (G.fuel <= 0) thr = 0;
    if (thr > 0) {
      if (vf < CAR.maxSpd) vf += CAR.accel * thr * B.grip * dt;
    }
    if (brakeIn > 0) {
      if (vf > 4) vf -= CAR.brake * brakeIn * dt;
      else if (vf > -CAR.revSpd) vf -= CAR.accel * 0.55 * brakeIn * dt;
      if (G.mode === 'run') G.usedBrake = 1;
    }

    // 阻力
    var dragF = (CAR.drag * 0.0016 * vf * Math.abs(vf)) + (CAR.roll * 0.9 * B.roll * vf * 0.06);
    vf -= dragF * dt;
    if (thr === 0 && brakeIn === 0 && Math.abs(vf) < 6) vf *= (1 - 2.4 * dt);

    // 侧向抓地：地形越滑，侧滑保留越久
    var grip = CAR.gripBase * B.grip;
    c.slip = clamp(Math.abs(vs) / 90, 0, 1);
    var keep = Math.exp(-grip * dt * (1 - c.slip * (1 - CAR.slipFall)));
    vs *= keep;

    // 回到世界速度
    c.vx = vf * ca - vs * sa;
    c.vy = vf * sa + vs * ca;

    // 位置
    c.x += c.vx * dt;
    c.y += c.vy * dt;

    // 世界边界：软墙
    var rr = Math.sqrt(c.x * c.x + c.y * c.y);
    if (rr > WORLD.radius) {
      var nx = c.x / rr, ny = c.y / rr;
      c.x = nx * WORLD.radius;
      c.y = ny * WORLD.radius;
      var dot = c.vx * nx + c.vy * ny;
      if (dot > 0) { c.vx -= nx * dot * 1.7; c.vy -= ny * dot * 1.7; }
      G.shake = Math.max(G.shake, 6);
    }

    // 障碍
    var pcx = Math.floor(c.x / CELL), pcy = Math.floor(c.y / CELL);
    var carR = 15;
    for (var oy = -1; oy <= 1; oy++) {
      for (var ox = -1; ox <= 1; ox++) {
        var list = cellObstacles(pcx + ox, pcy + oy, G.seed);
        for (var i = 0; i < list.length; i++) {
          var ob = list[i];
          var dx = c.x - ob.x, dy = c.y - ob.y;
          var dd = Math.sqrt(dx * dx + dy * dy);
          var minD = ob.r + carR;
          if (dd < minD && dd > 0.001) {
            var ux = dx / dd, uy = dy / dd;
            c.x = ob.x + ux * minD;
            c.y = ob.y + uy * minD;
            var vn = c.vx * ux + c.vy * uy;
            if (vn < 0) {
              var hit = Math.abs(vn);
              c.vx -= ux * vn * 1.45;
              c.vy -= uy * vn * 1.45;
              c.vx *= 0.72; c.vy *= 0.72;
              G.shake = Math.max(G.shake, clamp(hit * 0.09, 2, 11));
              if (hit > 80) {
                G.dmg = clamp(G.dmg - hit * 0.035, 0, 100);
                spawnDebris(c.x, c.y, ux, uy, clamp(hit / 22, 3, 12));
                sfx('bump', clamp(hit / 320, 0.2, 1));
              }
            }
          }
        }
      }
    }

    // 里程
    var mv = Math.sqrt(c.vx * c.vx + c.vy * c.vy) * dt;
    G.odo += mv;

    // 油耗
    var burn = (thr > 0 ? CAR.fuelRate * thr : CAR.idleRate) * (1 + Math.abs(vf) / CAR.maxSpd * 0.55);
    G.fuel = clamp(G.fuel - burn * dt, 0, 100);

    // 地形颠簸伤
    if (B.dmg > 0 && spd > 60) {
      G.dmg = clamp(G.dmg - B.dmg * (spd / CAR.maxSpd) * dt, 0, 100);
    }

    // 悬挂视觉
    c.roll = lerp(c.roll, -steerIn * clamp(spd / CAR.maxSpd, 0, 1) * 0.16, clamp(dt * 8, 0, 1));
    c.bob = Math.sin(G.t * (6 + spd * 0.05)) * clamp(spd / CAR.maxSpd, 0, 1) * 1.2;

    // 胎痕
    if (spd > 40) {
      if (G.trail.length > 900) G.trail.splice(0, 30);
      G.trail.push({ x: c.x, y: c.y, a: c.a, s: c.slip, life: 1 });
    }

    // 尘土
    if (spd > 90 && Math.random() < clamp(spd / CAR.maxSpd, 0, 1) * 0.7) {
      spawnDust(c.x, c.y, c.a, spd);
    }

    return { spd: spd, vf: vf, vs: vs, bi: bi };
  }

  /* ---------- 拾取与触发 ---------- */
  function tryPickups() {
    var c = G.car;
    for (var i = 0; i < G.cans.length; i++) {
      var k = G.cans[i];
      if (k.got) continue;
      if (dist(c.x, c.y, k.x, k.y) < 40) {
        k.got = true;
        G.fuel = clamp(G.fuel + k.amt, 0, 100);
        sfx('pick');
        spawnSpark(k.x, k.y, '#8fd0c8', 10);
        toast('捡到一桶油 +' + k.amt);
      }
    }
    for (var j = 0; j < G.bcn.length; j++) {
      var b = G.bcn[j];
      if (b.lit) continue;
      if (dist(c.x, c.y, b.x, b.y) < 66) {
        b.lit = true;
        G.lit++;
        G.score += SCORE.perBeacon;
        sfx('beacon');
        spawnSpark(b.x, b.y, '#e8a34a', 26);
        toast('点亮 ' + b.name + '　（' + G.lit + '/' + WORLD.beaconR + '）');
      }
    }
  }

  /* ---------- 开局 ---------- */
  function startRun() {
    BIOME_CACHE = Object.create(null); CACHE_N = 0;
    OBS_CACHE = Object.create(null);
    G.seed = 1 + (Date.now() % 99991);
    garageClear(G.seed);
    G.mode = 'run';
    G.t = 0;
    G.started = 1;
    G.car = { x: 0, y: 0, a: -Math.PI / 2, vx: 0, vy: 0, steer: 0, slip: 0, bob: 0, roll: 0 };
    G.fuel = 100;
    G.dmg = 100;
    G.odo = 0;
    G.score = 0;
    G.lit = 0;
    G.dayT = 0.30;
    G.stormT = 0;
    G.stormOn = 0;
    G.usedBrake = 0;
    G.bioSeen = {};
    G.trail = [];
    G.parts = [];
    G.stormKm = 0;
    G.shake = 0;
    G.freeze = 0;
    G.bcn = makeBeacons(G.seed);
    G.cans = makeFuelCans(G.seed);
    overlay(false);
    toast('点火。八个信标，油箱一百。');
  }

  function finishRun(home) {
    G.mode = 'win';
    var pts = G.score;
    if (home) {
      pts += SCORE.homeBonus;
      pts += Math.round(G.fuel * SCORE.spareFuel);
      pts += Math.round(G.dmg * SCORE.spareHull);
    }
    pts += Math.round((G.odo / 1000) * SCORE.odoPts * 100);
    G.score = pts;
    SAVE.best = Math.max(SAVE.best, pts);
    pushRun(pts, G.lit, G.odo, G.dmg);
    writeSave();
    sfx('win');
    showWin(home);
  }

  function failRun(why) {
    G.mode = 'over';
    pushRun(G.score, G.lit, G.odo, G.dmg);
    writeSave();
    sfx('fail');
    showOver(why);
  }
