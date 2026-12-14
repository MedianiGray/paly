
  /* ------------------------------------------------------------------
     7. 关卡生成
     同样的种子永远长出同一座塔。生成时就保证"上一层一定够得着"，
     验收台再用 BFS 复核一遍，两边都不许放水。
     ------------------------------------------------------------------ */

  // 一跳到底能跨多少：垂直 3 格稳、4 格极限；水平 4 格稳、5 格极限
  var REACH_V = 3;
  var REACH_H = 4;

  function makePlat(x, y, w, kind, extra) {
    var p = { x: x, y: y, w: w, h: 12, kind: kind || 'solid',
      vx: 0, vy: 0, ox: x, oy: y, phase: 0, crumbleT: 0, gone: 0 };
    if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) p[k] = extra[k];
    return p;
  }

  function genLevel(seed, ch, li) {
    var cfg = CHAPTERS[ch];
    var isBoss = (li === BOSS_LV);
    var r = mkRand((seed >>> 0) ^ ((ch + 1) * 7919) ^ ((li + 1) * 131));

    var layers = irange(r, cfg.rows[0], cfg.rows[1]);
    var gap = 74;                                  // 层间距约 2.3 格
    var H = 200 + layers * gap + 120;               // 世界高
    var plats = [], hazs = [], foes = [], stars = [], gems = [];

    // ---- 起点：底层中间一块宽台阶 ----
    var baseY = H - 96;
    plats.push(makePlat(COLS * TILE / 2 - 80, baseY, 160, 'solid'));
    var startX = COLS * TILE / 2 - PW / 2;
    var startY = baseY - PH - 1;

    // ---- 逐层往上 ----
    var prevCx = COLS * TILE / 2;                    // 上一层平台中心 x
    var lastPlat = plats[0];
    var starEvery = 6;                               // 大约每 6 层一颗星
    var gemEvery = 9;

    for (var i = 1; i <= layers; i++) {
      var y = baseY - i * gap;
      // 难度随层数上升，越往上越难
      var hard = i / layers;

      // 水平偏移受可达性约束
      var span = Math.round(REACH_H * TILE * (0.55 + 0.45 * r()));
      var dir = r() < 0.5 ? -1 : 1;
      var cx = clamp(prevCx + dir * span, TILE * 2, WORLD_W - TILE * 2);

      var kind = pick(r, cfg.kinds);
      // 前 3 层强制实心，别一上来就整花活
      if (i <= 3) kind = 'solid';
      // 冰面只在第 3 章后出现，且不能连续两块
      if (kind === 'ice' && (ch < 2 || lastPlat.kind === 'ice')) kind = 'solid';
      // 碎砖不能连续超过 2 块，否则容易断档
      if (kind === 'crumble' && lastPlat.kind === 'crumble') kind = 'solid';
      // 弹板不给在顶层附近，会把玩家弹飞
      if (kind === 'bounce' && i > layers - 2) kind = 'solid';

      var w = irange(r, 62, 108);
      var px = clamp(cx - w / 2, 8, WORLD_W - w - 8);
      var extra = null;

      if (kind === 'move') {
        var axis = r() < 0.55 ? 'x' : 'y';
        var amp = irange(r, 2, 3) * TILE * 0.5;
        var spd = 0.6 + 0.5 * hard;
        extra = { moveAxis: axis, moveAmp: amp, moveSpd: spd, movePhase: r() * 6.283 };
      }

      var p = makePlat(px, y, w, kind, extra);
      plats.push(p);

      // 三分之一概率再来一块分叉，让路线有选择
      if (r() < 0.34 && i > 4) {
        var side = (px > WORLD_W / 2) ? -1 : 1;
        var w2 = irange(r, 56, 88);
        var px2 = clamp(px + side * irange(r, 3, 5) * TILE, 8, WORLD_W - w2 - 8);
        if (Math.abs(px2 - px) > w * 0.5 + w2 * 0.5) {
          plats.push(makePlat(px2, y - irange(r, 0, 18), w2, pick(r, ['solid', 'oneway', 'solid'])));
        }
      }

      // 危险：越往上越密
      if (r() < cfg.hazardRate * (0.6 + hard * 0.9) && i > 3) {
        var hk = r() < 0.55 ? 'spike' : (r() < 0.6 ? 'saw' : 'laser');
        if (hk === 'spike') {
          // 尖刺贴在平台边缘或悬空
          var sw = irange(r, 1, 3) * 16;
          var sx = r() < 0.5 ? px + irange(r, 0, Math.max(0, w - sw)) : clamp(px + w + irange(r, 20, 60), 8, WORLD_W - sw - 8);
          hazs.push({ kind: 'spike', x: sx, y: y - 14, w: sw, h: 14, dmg: 1 });
        } else if (hk === 'saw') {
          var rngX = irange(r, 2, 4) * TILE;
          var baseX = clamp(cx - rngX, 20, WORLD_W - 40);
          hazs.push({ kind: 'saw', x: baseX, y: y - irange(r, 30, 52), w: 26, h: 26,
            ox: baseX, oy: y - 40, rngX: rngX, rngY: irange(r, 0, 2) * TILE,
            spd: 0.5 + 0.6 * hard, phase: r() * 6.283, ang: 0 });
        } else {
          var lx = clamp(cx + irange(r, -40, 40), 24, WORLD_W - 24);
          hazs.push({ kind: 'laser', x: lx - 3, y: y - irange(r, 56, 90), w: 6, h: 40,
            period: 1.6 + r() * 1.2, duty: 0.42 + 0.18 * hard, phase: r() * 6.283 });
        }
      }

      // 敌人：站在平台上或飘在空中
      if (r() < cfg.enemyRate * (0.5 + hard)) {
        var ek = pick(r, cfg.enemies);
        if (ek === 'flyer') {
          foes.push({ type: 'flyer', x: px + w / 2, y: y - irange(r, 30, 70), w: 22, h: 18,
            ox: px + w / 2, oy: y - 50, amp: irange(r, 16, 40), spd: 1.1 + r() * 0.9,
            phase: r() * 6.283, vx: 0, alive: 1 });
        } else if (ek === 'chaser') {
          foes.push({ type: 'chaser', x: cx, y: y - 26, w: 22, h: 22, vx: 0, vy: 0, alive: 1, spd: 46 + 20 * hard });
        } else if (ek === 'shooter') {
          foes.push({ type: 'shooter', x: px + w / 2, y: y - 24, w: 22, h: 22, vx: 0,
            alive: 1, cd: 1.2 + r(), period: 1.8 + r() * 0.8 });
        } else if (ek === 'turret') {
          foes.push({ type: 'turret', x: px + w - 20, y: y - 22, w: 20, h: 20, vx: 0,
            alive: 1, cd: 0.8 + r(), period: 1.5 + r() * 0.7 });
        } else {
          foes.push({ type: 'walker', x: px + 8, y: y - 20, w: 22, h: 20, vx: 42 + 26 * hard,
            alive: 1, plank: p, dir: r() < 0.5 ? -1 : 1 });
        }
      }

      // 星：夹在层间上方
      if (i % starEvery === 3 && stars.length < 3) {
        stars.push({ x: cx + irange(r, -20, 20), y: y - 34, got: 0, ph: r() * 6.283 });
      }
      // 宝石：更难拿的位置，偏离主线
      if (i % gemEvery === 5 && gems.length < 2) {
        var gx = clamp(cx + (r() < 0.5 ? -1 : 1) * irange(r, 3, 4) * TILE, 24, WORLD_W - 24);
        gems.push({ x: gx, y: y - irange(r, 40, 70), got: 0, ph: r() * 6.283 });
      }

      prevCx = cx;
      lastPlat = p;
    }

    // ---- 顶层：终点门 或 Boss 场地 ----
    var topY = baseY - (layers + 1) * gap;
    var goal = null, boss = null;

    if (isBoss) {
      // Boss 场地：一块大平台 + 两侧小平台
      var bx = WORLD_W / 2;
      plats.push(makePlat(bx - 150, topY, 300, 'solid'));
      plats.push(makePlat(60, topY - 90, 90, 'solid'));
      plats.push(makePlat(WORLD_W - 150, topY - 90, 90, 'solid'));
      boss = { type: 'boss', key: cfg.boss, x: bx, y: topY - 90, w: 60, h: 60,
        hp: 3, maxHp: 3, phase: 0, t: 0, alive: 1, vx: 0, vy: 0, hurtT: 0 };
      goal = { x: bx, y: topY - 70, r: 26 };
    } else {
      plats.push(makePlat(cxSafe(prevCx) - 60, topY, 120, 'solid'));
      goal = { x: cxSafe(prevCx), y: topY - 52, r: 24 };
    }

    function cxSafe(c) { return clamp(c, 90, WORLD_W - 90); }

    return {
      seed: seed, ch: ch, li: li, isBoss: isBoss,
      H: H, layers: layers, baseY: baseY, topY: topY,
      plats: plats, hazs: hazs, foes: foes, stars: stars, gems: gems,
      goal: goal, boss: boss,
      startX: startX, startY: startY,
      timeLimit: 26 + layers * 2.4 + (isBoss ? 26 : 0),
      parallaxSeed: (seed >>> 0) % 9973
    };
  }

  // 平台当前实际位置（移动台按时间算）
  function platPos(p, t) {
    if (p.kind !== 'move') return { x: p.x, y: p.y };
    var off = Math.sin(t * p.moveSpd + p.movePhase) * p.moveAmp;
    if (p.moveAxis === 'y') return { x: p.ox, y: p.oy + off };
    return { x: p.ox + off, y: p.oy };
  }

  /* ------------------------------------------------------------------
     8. 可达性复核（验收台用）
     把平台当节点，判断"从起点能不能一路够到终点"。
     这不是模拟物理，是一个保守的包络判定：够不到的，一定够不到。
     ------------------------------------------------------------------ */
  function reachGraph(lv, useAbil) {
    var ab = useAbil || { double: 1, wall: 1, dash: 1 };
    var vReach = REACH_V + (ab.double ? 1 : 0);           // 二段跳多 1 格
    var hReach = REACH_H + (ab.dash ? 1 : 0);             // 冲刺多 1 格
    var nodes = lv.plats.slice();
    var n = nodes.length;
    var seen = new Array(n), i;
    for (i = 0; i < n; i++) seen[i] = 0;

    // 起点是 0 号平台
    var queue = [0];
    seen[0] = 1;
    var order = [0];

    function canHop(a, b) {
      var pa = nodes[a], pb = nodes[b];
      var dy = pa.y - pb.y;                     // 正数 = b 在上面
      if (dy < -4) return false;                // 只能往上（允许 4px 误差）
      if (dy > vReach * TILE + 26) return false;
      // 水平缝隙：两段最接近的边之间
      var ax2 = pa.x + pa.w, bx2 = pb.x + pb.w;
      var gapX = 0;
      if (bx2 < pa.x) gapX = pa.x - bx2;
      else if (ax2 < pb.x) gapX = pb.x - ax2;
      if (gapX > hReach * TILE) return false;
      return true;
    }

    for (var qi = 0; qi < queue.length; qi++) {
      var from = queue[qi];
      for (var j = 0; j < n; j++) {
        if (seen[j]) continue;
        if (canHop(from, j)) { seen[j] = 1; queue.push(j); order.push(j); }
      }
    }
    // 终点必须落在某个可达平台的上方
    var gx = lv.goal.x, gy = lv.goal.y;
    var goalOk = false;
    for (i = 0; i < n; i++) {
      if (!seen[i]) continue;
      var p = nodes[i];
      if (gx >= p.x - 20 && gx <= p.x + p.w + 20 && Math.abs(gy - (p.y - 30)) < 90) { goalOk = true; break; }
    }
    return { reached: order.length, total: n, goalOk: goalOk, seen: seen };
  }

  /* ------------------------------------------------------------------
     9. 物理
     固定步长，分轴解算。所有参数都在 P 里，改手感只改那一处。
     ------------------------------------------------------------------ */
  function newBody(x, y) {
    return {
      x: x, y: y, vx: 0, vy: 0,
      onGround: 0, onWall: 0, wallDir: 0,
      coyote: 0, buffer: 0, jumpHeld: 0,
      jumps: 0, maxJumps: 1,
      dashT: 0, dashCool: 0, dashDir: 1, dashUsed: 0,
      invul: 0, hurt: 0, dead: 0,
      face: 1, anim: 0, land: 0, squash: 0,
      ridePlat: null, rideDx: 0, rideDy: 0,
      trail: []
    };
  }

  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function physStep(st, inp, lv, dt, t) {
    // 时间类计时器
    if (st.invul > 0) st.invul -= dt;
    if (st.hurt > 0) st.hurt -= dt;
    if (st.land > 0) st.land -= dt;
    if (st.squash > 0) st.squash -= dt * 5;
    if (st.dashCool > 0) st.dashCool -= dt;
    if (st.coyote > 0) st.coyote -= dt;
    if (st.buffer > 0) st.buffer -= dt;

    var left = inp.left, right = inp.right, jump = inp.jump, dash = inp.dash;

    // ---- 冲刺 ----
    if (dash && st.dashT <= 0 && st.dashCool <= 0 && !st.dashUsed && SAVE.abil.dash) {
      st.dashT = P.dashTime;
      st.dashUsed = 1;
      st.dashCool = P.dashTime + P.dashCool;
      st.dashDir = (right && !left) ? 1 : ((left && !right) ? -1 : st.face);
      if (!SAVE.abilSeen.dash) { SAVE.abilSeen.dash = 1; saveSave(); unlockAch('dashFirst'); }
      return;
    }
    if (st.dashT > 0) {
      st.dashT -= dt;
      st.vx = st.dashDir * P.dashSpeed;
      st.vy = 0;
      if (st.dashT <= 0) { st.vx *= 0.42; st.vy = 120; }
      moveX(st, lv, dt, t);
      moveY(st, lv, dt, t);
      return;
    }

    // ---- 水平 ----
    var ice = st.onGround && st.onIce;
    var acc, dec;
    if (st.onGround) { acc = ice ? P.accel * 0.16 : P.accel; dec = ice ? P.decel * 0.08 : P.decel; }
    else { acc = P.airAccel; dec = P.airDecel; }

    var want = 0;
    if (left && !right) want = -1;
    else if (right && !left) want = 1;

    if (want !== 0) {
      st.face = want;
      st.vx += want * acc * dt;
      var lim = P.runSpeed * (ice ? 1.06 : 1);
      st.vx = clamp(st.vx, -lim, lim);
    } else {
      if (st.vx > 0) st.vx = Math.max(0, st.vx - dec * dt);
      else if (st.vx < 0) st.vx = Math.min(0, st.vx + dec * dt);
    }

    // ---- 重力 ----
    st.vy += P.gravity * dt;
    if (st.vy > P.terminalVy) st.vy = P.terminalVy;

    // ---- 起跳 ----
    if (jump && !st.jumpHeld) {
      st.buffer = P.buffer;                 // 按下瞬间记缓冲
    }
    st.jumpHeld = jump;

    var canGround = st.onGround || st.coyote > 0;
    if (st.buffer > 0) {
      if (canGround) {
        st.vy = P.jumpV;
        st.onGround = 0; st.coyote = 0; st.buffer = 0; st.jumps = 1;
        st.squash = 1;
      } else if (st.onWall && SAVE.abil.wall && st.wallStick <= 0) {
        // 墙蹬
        st.vy = P.wallVy;
        st.vx = -st.wallDir * P.wallVx;
        st.face = -st.wallDir;
        st.onWall = 0; st.buffer = 0; st.jumps = 1;
        st.wallStick = P.wallStick;
        if (!SAVE.abilSeen.wall) { SAVE.abilSeen.wall = 1; saveSave(); unlockAch('wallFirst'); }
      } else if (SAVE.abil.double && st.jumps < 2) {
        st.vy = P.doubleV;
        st.jumps = 2; st.buffer = 0;
        st.anim = 1;
        if (!SAVE.abilSeen.double) { SAVE.abilSeen.double = 1; saveSave(); unlockAch('doubleFirst'); }
      }
    }
    if (st.wallStick > 0) st.wallStick -= dt;

    // 松手截断（只截上升段）
    if (!jump && st.vy < P.jumpCut) st.vy = P.jumpCut;

    // ---- 位移 ----
    moveX(st, lv, dt, t);
    moveY(st, lv, dt, t);

    // 站上台面：每步用脚底探一下
    var wasGround = st.onGround;
    st.onGround = 0;
    st.onIce = 0;
    var footY = st.y + PH;
    for (var i = 0; i < lv.plats.length; i++) {
      var p = lv.plats[i];
      if (p.gone) continue;
      var pp = platPos(p, t);
      if (st.x + PW > pp.x + 1 && st.x < pp.x + p.w - 1 &&
          footY >= pp.y - 3 && footY <= pp.y + 8 && st.vy >= 0) {
        st.onGround = 1;
        st.y = pp.y - PH;
        st.vy = 0;
        st.ridePlat = p;
        if (p.kind === 'ice') st.onIce = 1;
        if (p.kind === 'bounce') {
          st.vy = P.bounceV;
          st.onGround = 0;
        }
        break;
      }
    }
    // 落到新地面
    if (st.onGround && !wasGround) {
      st.jumps = 0;
      st.dashUsed = 0;
      st.land = 0.16;
      st.squash = 1;
      if (!st.onIce) st.ridePlat = st.ridePlat;
    }
    if (st.onGround) { st.coyote = P.coyote; st.jumps = 0; }
    st.wallStick = Math.max(0, st.wallStick || 0);
  }

  // 水平位移 + 侧墙碰撞
  function moveX(st, lv, dt, t) {
    st.x += st.vx * dt;
    if (st.x < 0) { st.x = 0; st.vx = 0; }
    if (st.x + PW > WORLD_W) { st.x = WORLD_W - PW; st.vx = 0; }

    st.onWall = 0;
    for (var i = 0; i < lv.plats.length; i++) {
      var p = lv.plats[i];
      if (p.gone || p.kind === 'oneway') continue;
      var pp = platPos(p, t);
      if (st.x + PW > pp.x && st.x < pp.x + p.w &&
          st.y + PH > pp.y + 2 && st.y < pp.y + p.h) {
        if (st.vx > 0) { st.x = pp.x - PW; st.onWall = 1; st.wallDir = 1; }
        else if (st.vx < 0) { st.x = pp.x + p.w; st.onWall = 1; st.wallDir = -1; }
        else {
          // 卡住不动时判个方向出来，别让人贴在墙里
          st.onWall = 1; st.wallDir = (st.x + PW / 2 < pp.x + p.w / 2) ? 1 : -1;
        }
        st.vx = 0;
      }
    }
  }

  // 垂直位移 + 落地/顶头
  function moveY(st, lv, dt, t) {
    st.y += st.vy * dt;
    for (var i = 0; i < lv.plats.length; i++) {
      var p = lv.plats[i];
      if (p.gone) continue;
      var pp = platPos(p, t);
      if (st.x + PW <= pp.x + 1 || st.x >= pp.x + p.w - 1) continue;

      // 顶头：只对实心
      if (st.vy < 0 && p.kind !== 'oneway') {
        if (st.y < pp.y + p.h && st.y + PH > pp.y) {
          st.y = pp.y + p.h; st.vy = 0;
        }
      }
      // 单向台：只在下落且脚在台面之上时挡
      if (p.kind === 'oneway') {
        if (st.vy > 0 && st.y + PH > pp.y && st.y + PH - st.vy * dt <= pp.y + 2) {
          st.y = pp.y - PH; st.vy = 0;
        }
      }
    }
  }
