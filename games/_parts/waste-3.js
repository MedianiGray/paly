  /* =========================================================
     地形：两路噪声定群系，一格一格算，不存整张图
     ========================================================= */

  var BIOME_CACHE = Object.create(null);
  var CACHE_N = 0;

  function biomeIdxAt(wx, wy, seed) {
    // 两路低频噪声：m 湿度、r 粗糙度
    var m = fbm(wx * 0.00135, wy * 0.00135, seed + 11, 3);
    var r = fbm(wx * 0.0029, wy * 0.0029, seed + 29, 3);

    // 粗糙的先分两头
    if (r > 0.615) return 4;                 // 残城
    if (r < 0.355) return 3;                 // 裂谷
    if (m > 0.645) return 5;                 // 绿洲
    if (m > 0.505) return 2;                 // 枯林
    if (m < 0.305) return 1;                 // 盐碱
    return 0;                                // 砾漠
  }

  /* 连续权重版：同一套噪声，但边界做 soft 过渡，交给渲染层混色，
     这样地面是"长出来的地貌"而不是"贴上去的方格" */
  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function biomeWeights(wx, wy, seed, out) {
    var o = out || [0, 0, 0, 0, 0, 0];
    var m = fbm(wx * 0.00135, wy * 0.00135, seed + 11, 3);
    var r = fbm(wx * 0.0029, wy * 0.0029, seed + 29, 3);

    var wRuin = smoothstep(0.600, 0.672, r);
    var wRift = 1 - smoothstep(0.312, 0.396, r);
    var mid = Math.max(0, 1 - wRuin - wRift);

    var wOasis = smoothstep(0.612, 0.700, m) * mid;
    var rest = Math.max(0, mid - wOasis);
    var wDead = smoothstep(0.462, 0.556, m) * rest;
    var left = Math.max(0, rest - wDead);
    var wSalt = (1 - smoothstep(0.272, 0.372, m)) * left;
    var wGravel = Math.max(0, left - wSalt);

    var sum = wGravel + wSalt + wDead + wRift + wRuin + wOasis;
    if (sum <= 0.0001) { o[0] = 1; o[1] = o[2] = o[3] = o[4] = o[5] = 0; return o; }
    var inv = 1 / sum;
    o[0] = wGravel * inv;
    o[1] = wSalt * inv;
    o[2] = wDead * inv;
    o[3] = wRift * inv;
    o[4] = wRuin * inv;
    o[5] = wOasis * inv;
    return o;
  }

  function cellBiome(cx, cy, seed) {    var k = cx + ',' + cy;
    var v = BIOME_CACHE[k];
    if (v === undefined) {
      v = biomeIdxAt(cx * CELL, cy * CELL, seed);
      BIOME_CACHE[k] = v;
      CACHE_N++;
      if (CACHE_N > 90000) { BIOME_CACHE = Object.create(null); CACHE_N = 0; }
    }
    return v;
  }

  function biomeAt(wx, wy, seed) {
    return cellBiome(Math.floor(wx / CELL), Math.floor(wy / CELL), seed);
  }

  /* 一格内的地形细节：不存，全部由 hash 派生 */
  function cellDetail(cx, cy, seed) {
    var h = hash2(cx, cy, seed + 501);
    var h2 = hash2(cx + 31, cy - 17, seed + 733);
    return {
      rot: h * Math.PI * 2,
      n: 2 + Math.floor(h2 * 4),          // 装饰数量 2..5
      tone: h2,                            // 明暗偏移
      tilt: (h - 0.5) * 0.12
    };
  }

  /* ---------- 信标 ---------- */
  function makeBeacons(seed) {
    var rnd = mulberry32(seed ^ 0x9e3779b9);
    var out = [];
    var base = rnd() * Math.PI * 2;
    for (var i = 0; i < WORLD.beaconR; i++) {
      var ang = base + (i / WORLD.beaconR) * Math.PI * 2 + (rnd() - 0.5) * 0.34;
      var rad = lerp(WORLD.beaconRing[0], WORLD.beaconRing[1], (i + rnd() * 0.7) / WORLD.beaconR);
      out.push({
        i: i,
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad,
        r: 34,
        lit: false,
        name: ['一号', '二号', '三号', '四号', '五号', '六号', '七号', '八号'][i] + '信标'
      });
    }
    return out;
  }

  /* ---------- 油桶 ---------- */
  function makeFuelCans(seed) {
    var rnd = mulberry32(seed ^ 0x51ed270b);
    var out = [];
    var guard = 0;
    while (out.length < WORLD.fuelCanN && guard < 4000) {
      guard++;
      var ang = rnd() * Math.PI * 2;
      var rad = 220 + rnd() * (WORLD.radius - 320);
      var x = Math.cos(ang) * rad, y = Math.sin(ang) * rad;
      var bi = biomeIdxAt(x, y, seed);
      if (bi === 5 && rnd() > 0.3) continue;     // 绿洲里少放
      out.push({ x: x, y: y, r: 22, got: false, amt: 16 + Math.floor(rnd() * 20) });
    }
    return out;
  }

  /* ---------- 软墙 ---------- */
  function outOfWorld(x, y) {
    return Math.sqrt(x * x + y * y) > WORLD.radius;
  }

  /* ---------- 出生点：车库在原点，给一小片砾漠 ---------- */
  function garageClear(seed) {
    // 原点周围 3 格强制定成砾漠，免得一开局就陷在绿洲泥里
    for (var dy = -3; dy <= 3; dy++) {
      for (var dx = -3; dx <= 3; dx++) {
        BIOME_CACHE[dx + ',' + dy] = 0;
      }
    }
  }
