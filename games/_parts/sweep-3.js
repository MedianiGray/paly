  /* ================= 地图生成 ================= */
  function idx(x, y) { return (y | 0) * GW + (x | 0); }
  function inMap(x, y) { return x >= 0 && y >= 0 && x < GW && y < GH; }
  function cellAt(lv, x, y) {
    if (!inMap(x, y)) return 1;
    return lv.grid[idx(x, y)];
  }
  function solidAt(lv, x, y) { return cellAt(lv, x, y) !== 0; }

  function genLevel(seed, ch, li) {
    var rnd = mkRand(hash(seed * 7919 + ch * 131 + li * 17 + 3));
    var lv = {
      seed: seed, ch: ch, li: li, H: 1,
      grid: new Array(GW * GH), rooms: [], foes: [],
      exit: { x: 0, y: 0 }, start: { x: 0, y: 0, a: 0 },
      isBoss: (li === LV_PER_CH - 1), timeLimit: 0
    };
    var tries = 0, ok = false;
    while (!ok && tries < 9) {
      tries++;
      for (var i = 0; i < GW * GH; i++) lv.grid[i] = 1;
      lv.rooms = [];
      var want = 7 + ch + ((rnd() * 3) | 0);
      for (var t = 0; t < 90 && lv.rooms.length < want; t++) {
        var rw = irange(rnd, 4, 7), rh = irange(rnd, 4, 6);
        var rx = irange(rnd, 1, GW - rw - 2), ry = irange(rnd, 1, GH - rh - 2);
        var clash = false;
        for (var q = 0; q < lv.rooms.length; q++) {
          var o = lv.rooms[q];
          if (rx - 1 < o.x + o.w + 1 && rx + rw + 1 > o.x - 1 &&
              ry - 1 < o.y + o.h + 1 && ry + rh + 1 > o.y - 1) { clash = true; break; }
        }
        if (clash) continue;
        lv.rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: (rx + rw / 2) | 0, cy: (ry + rh / 2) | 0 });
        for (var yy = ry; yy < ry + rh; yy++)
          for (var xx = rx; xx < rx + rw; xx++) lv.grid[idx(xx, yy)] = 0;
      }
      if (lv.rooms.length < 5) continue;
      // 走廊：相邻房间 L 型打通，宽 1（偶尔宽 2）
      for (var r = 1; r < lv.rooms.length; r++) {
        var a = lv.rooms[r - 1], b = lv.rooms[r];
        var wide = rnd() < 0.28 ? 1 : 0;
        carveH(lv, a.cx, b.cx, a.cy, wide);
        carveV(lv, a.cy, b.cy, b.cx, wide);
      }
      // 再补两条随机捷径，避免一条直线走到底
      for (var k = 0; k < 2; k++) {
        var ra = lv.rooms[(rnd() * lv.rooms.length) | 0];
        var rb = lv.rooms[(rnd() * lv.rooms.length) | 0];
        if (ra === rb) continue;
        carveH(lv, ra.cx, rb.cx, ra.cy, 0);
        carveV(lv, ra.cy, rb.cy, rb.cx, 0);
      }
      // 起点 / 出口：挑相距最远的两个房间
      var s0 = lv.rooms[0], far = s0, bd = -1;
      for (var f = 1; f < lv.rooms.length; f++) {
        var d = dist(s0.cx, s0.cy, lv.rooms[f].cx, lv.rooms[f].cy);
        if (d > bd) { bd = d; far = lv.rooms[f]; }
      }
      lv.start.x = s0.cx + 0.5; lv.start.y = s0.cy + 0.5;
      lv.exit.x = far.cx + 0.5; lv.exit.y = far.cy + 0.5;
      // 朝向：四个方向各探一次，选看得最远的那个，别一睁眼就贴脸墙
      var bestA = 0, bestD = -1;
      var DIRS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
      for (var di2 = 0; di2 < 4; di2++) {
        var aa2 = DIRS[di2], dd2 = 0, dx2 = Math.cos(aa2), dy2 = Math.sin(aa2);
        while (dd2 < 22) {
          dd2 += 0.35;
          if (cellAt(lv, Math.floor(lv.start.x + dx2 * dd2), Math.floor(lv.start.y + dy2 * dd2)) !== 0) break;
        }
        if (dd2 > bestD) { bestD = dd2; bestA = aa2; }
      }
      lv.start.a = bestA;
      var live = bfsReach(lv, lv.start.x, lv.start.y);
      if (!live[idx(lv.exit.x, lv.exit.y)]) continue;
      // 敌人：只放在可达空地上；首关放近一点，让开局就有东西可打
      var minD = (ch === 0 && li === 0) ? 2.2 : 5.5;
      var pool = [];
      for (var gy = 1; gy < GH - 1; gy++) {
        for (var gx = 1; gx < GW - 1; gx++) {
          if (lv.grid[idx(gx, gy)] !== 0) continue;
          if (!live[idx(gx, gy)]) continue;
          if (dist(gx + 0.5, gy + 0.5, lv.start.x, lv.start.y) < minD) continue;
          pool.push({ x: gx + 0.5, y: gy + 0.5 });
        }
      }
      if (pool.length < 6) continue;
      shuffle(rnd, pool);
      var n = 4 + li + ch * 2;
      if (lv.isBoss) n += 1;
      var used = [];
      for (var e = 0; e < n && e < pool.length; e++) {
        var p = pool[e];
        var tooClose = false;
        for (var u = 0; u < used.length; u++) if (dist2(p.x, p.y, used[u].x, used[u].y) < 4) { tooClose = true; break; }
        if (tooClose) continue;
        var type = 'grunt';
        if (lv.isBoss && e === 0) type = 'boss';
        else if (ch >= 1 && e % 4 === 3) type = 'spitter';
        else if (ch >= 2 && e % 5 === 4) type = 'brute';
        p.type = type;
        used.push(p);
        lv.foes.push(newFoe(type, p.x, p.y, rnd));
      }
      if (lv.foes.length < 3) { lv.foes = []; continue; }
      ok = true;
    }
    lv.timeLimit = 0;
    return lv;
  }

  function carveH(lv, x0, x1, y, wide) {
    var a = Math.min(x0, x1), b = Math.max(x0, x1);
    for (var x = a; x <= b; x++) {
      if (!inMap(x, y)) continue;
      lv.grid[idx(x, y)] = 0;
      if (wide && inMap(x, y + 1)) lv.grid[idx(x, y + 1)] = 0;
    }
  }
  function carveV(lv, y0, y1, x, wide) {
    var a = Math.min(y0, y1), b = Math.max(y0, y1);
    for (var y = a; y <= b; y++) {
      if (!inMap(x, y)) continue;
      lv.grid[idx(x, y)] = 0;
      if (wide && inMap(x + 1, y)) lv.grid[idx(x + 1, y)] = 0;
    }
  }
  function shuffle(rnd, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = (rnd() * (i + 1)) | 0;
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* 连通性：从一点 BFS 出可达掩码 */
  function bfsReach(lv, sx, sy) {
    var seen = new Uint8Array(GW * GH);
    var qx = new Int16Array(GW * GH), qy = new Int16Array(GW * GH);
    var head = 0, tail = 0;
    var x0 = sx | 0, y0 = sy | 0;
    if (solidAt(lv, x0, y0)) return seen;
    qx[tail] = x0; qy[tail] = y0; tail++;
    seen[idx(x0, y0)] = 1;
    while (head < tail) {
      var cx = qx[head], cy = qy[head]; head++;
      for (var d = 0; d < 4; d++) {
        var nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0);
        var ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (!inMap(nx, ny)) continue;
        if (seen[idx(nx, ny)]) continue;
        if (lv.grid[idx(nx, ny)] !== 0) continue;
        seen[idx(nx, ny)] = 1;
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
    return seen;
  }

  function newFoe(type, x, y, rnd) {
    var d = FOES[type];
    return {
      type: type, x: x, y: y, hp: d.hp, maxHp: d.hp,
      r: d.r, h: d.h, spd: d.spd, dmg: d.dmg, cd: d.cd, pts: d.pts,
      t: 0, cool: 0.4 + (rnd ? rnd() * 0.6 : 0.3), hitT: 0, dead: 0,
      sx: 1, sy: 1, dir: rnd ? rnd() * 6.28 : 0, wob: rnd ? rnd() * 6.28 : 0,
      seen: 0, alert: 0
    };
  }

  /* ================= 碰撞 ================= */
  function hitBox(lv, x, y, r) {
    var x0 = Math.floor(x - r), x1 = Math.floor(x + r);
    var y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    for (var gy = y0; gy <= y1; gy++) {
      for (var gx = x0; gx <= x1; gx++) {
        if (!solidAt(lv, gx, gy)) continue;
        var nx = clamp(x, gx, gx + 1), ny = clamp(y, gy, gy + 1);
        if (dist2(x, y, nx, ny) < r * r) return true;
      }
    }
    return false;
  }

  function moveBody(lv, b, dx, dy) {
    if (dx) {
      var nx = b.x + dx;
      if (!hitBox(lv, nx, b.y, b.r)) b.x = nx;
      else {
        var step = dx * 0.35;
        if (!hitBox(lv, b.x + step, b.y, b.r)) b.x += step;
      }
    }
    if (dy) {
      var ny = b.y + dy;
      if (!hitBox(lv, b.x, ny, b.r)) b.y = ny;
      else {
        var step2 = dy * 0.35;
        if (!hitBox(lv, b.x, b.y + step2, b.r)) b.y += step2;
      }
    }
  }

  /* 视线：DDA 步进，穿不过实体格 */
  function lineOfSight(lv, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var dd = Math.sqrt(dx * dx + dy * dy);
    if (dd < 0.001) return true;
    var steps = Math.ceil(dd / 0.18);
    var sx = dx / steps, sy = dy / steps;
    var px = ax, py = ay;
    for (var i = 0; i < steps; i++) {
      px += sx; py += sy;
      if (solidAt(lv, px | 0, py | 0)) return false;
    }
    return true;
  }

  /* 子弹与墙的最近命中点（简化：按步进找第一面墙） */
  function traceWall(lv, x, y, dx, dy, maxT) {
    var steps = Math.ceil(maxT / 0.08);
    var sx = dx * 0.08, sy = dy * 0.08;
    for (var i = 0; i < steps; i++) {
      x += sx; y += sy;
      if (solidAt(lv, x | 0, y | 0)) return { x: x, y: y, hit: 1 };
    }
    return { x: x, y: y, hit: 0 };
  }
