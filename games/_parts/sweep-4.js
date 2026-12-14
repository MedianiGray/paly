  /* ================= 状态 ================= */
  var G = {
    mode: 'ready', ch: 0, li: 0, lv: null, seed: 1,
    p: { x: 0, y: 0, a: 0, hp: 100, mag: MAG, reloadT: 0, fireT: 0, bobT: 0, hurtT: 0 },
    bullets: [], parts: [], tracers: [],
    score: 0, kills: 0, shots: 0, hits: 0, dmgTaken: 0,
    t: 0, shake: 0, riteT: 0, muzzle: 0,
    levelShots: 0, levelHits: 0, levelKills: 0, levelDmg: 0, levelT: 0,
    combo: 0, bestCombo: 0, chDmg: 0, streak: 0,
    bot: 0, acc: 0, lastKillT: 0
  };

  var keys = { fwd: 0, back: 0, left: 0, right: 0, turnL: 0, turnR: 0, fire: 0 };
  var stickV = { x: 0, y: 0, on: 0 };

  function startRun() {
    G.score = 0; G.kills = 0; G.shots = 0; G.hits = 0; G.dmgTaken = 0;
    G.combo = 0; G.bestCombo = 0; G.streak = 0; G.chDmg = 0;
    SAVE.plays = (SAVE.plays || 0) + 1;
    G.seed = 1 + ((SAVE.plays * 37) % 90000);
    beginLevel(0, 0);
    saveSave();
  }

  function beginLevel(ch, li) {
    G.ch = clamp(ch, 0, CH_N - 1);
    G.li = clamp(li, 0, LV_PER_CH - 1);
    G.lv = genLevel(G.seed || 1, G.ch, G.li);
    var p = G.p;
    p.x = G.lv.start.x; p.y = G.lv.start.y; p.a = G.lv.start.a;
    p.hp = 100; p.mag = MAG; p.reloadT = 0; p.fireT = 0; p.hurtT = 0; p.bobT = 0;
    G.bullets.length = 0; G.parts.length = 0; G.tracers.length = 0;
    G.levelShots = 0; G.levelHits = 0; G.levelKills = 0; G.levelDmg = 0; G.levelT = 0;
    G.chDmg = (li === 0) ? 0 : G.chDmg;
    G.shake = 0; G.muzzle = 0; G.mode = 'run'; G.riteT = 1.0;
    G.lastKillT = 0;
    // 图鉴：进层就把这一层会遇到的记上
    unlockCodex('t_wall'); unlockCodex('t_exit');
    for (var i = 0; i < G.lv.foes.length; i++) unlockCodex('f_' + G.lv.foes[i].type);
    if (G.li === 0 || G.lv.isBoss) rite();
    hideOverlay();
    paintHud();
  }

  function rite() { G.riteT = 0.8; sfx('start'); }

  /* ================= 输入 → 动作 ================= */
  function fire() {
    var p = G.p;
    if (G.mode !== 'run' || G.riteT > 0) return;
    if (p.reloadT > 0 || p.fireT > 0) return;
    if (p.mag <= 0) { reload(); return; }
    p.mag--; p.fireT = FIRE_COOL; G.muzzle = 0.07;
    G.shots++; G.levelShots++;
    G.shake = Math.max(G.shake, 0.85);
    sfx('shot');

    var a = p.a, dx = Math.cos(a), dy = Math.sin(a);
    // 打到墙的距离
    var wallHit = traceWall(G.lv, p.x, p.y, dx, dy, MAXD);
    var wallD = dist(p.x, p.y, wallHit.x, wallHit.y);
    // 锥形命中：取射线垂距最小且在墙前的那个
    var best = null, bestT = 1e9;
    for (var i = 0; i < G.lv.foes.length; i++) {
      var f = G.lv.foes[i];
      if (f.dead) continue;
      var vx = f.x - p.x, vy = f.y - p.y;
      var fd = Math.sqrt(vx * vx + vy * vy);
      if (fd < 0.12) continue;
      var proj = vx * dx + vy * dy;
      if (proj <= 0) continue;
      var perp = Math.abs(vx * dy - vy * dx);
      if (perp > f.r * 0.92) continue;
      if (proj > wallD + 0.1) continue;
      if (!lineOfSight(G.lv, p.x, p.y, f.x, f.y)) continue;
      if (proj < bestT) { bestT = proj; best = f; }
    }

    var endX = best ? best.x : wallHit.x;
    var endY = best ? best.y : wallHit.y;
    G.tracers.push({ x0: p.x, y0: p.y, x1: endX, y1: endY, t: 0.09 });

    if (best) {
      best.hp -= 1; best.hitT = 0.14; best.alert = 1;
      G.hits++; G.levelHits++; G.streak++;
      G.combo++; if (G.combo > G.bestCombo) G.bestCombo = G.combo;
      spawnParts(best.x, best.y, 0.55, '#ff9b6b', 5);
      sfx('hit');
      if (G.streak >= 5) unlockAch('one');
      unlockAch('first');
      if (best.hp <= 0) killFoe(best);
    } else {
      G.streak = 0; G.combo = 0;
      spawnParts(endX, endY, 0.3, '#8fa4c0', 3);
      sfx('miss');
    }
    paintHud();
  }

  function reload() {
    var p = G.p;
    if (p.reloadT > 0 || p.mag === MAG) return;
    p.reloadT = RELOAD_T;
    sfx('reload');
    paintHud();
  }

  function killFoe(f) {
    f.dead = 1; f.deadT = 0;
    G.kills++; G.levelKills++;
    SAVE.kills = (SAVE.kills || 0) + 1;
    G.score += KILL_PTS * f.pts;
    G.shake = Math.max(G.shake, f.type === 'boss' ? 1.8 : 1.1);
    spawnParts(f.x, f.y, f.type === 'boss' ? 1.5 : 0.9, f.type === 'boss' ? '#ffd166' : '#ff6b81', f.type === 'boss' ? 22 : 10);
    sfx(f.type === 'boss' ? 'bossdown' : 'down');
    if (SAVE.kills >= 100) unlockAch('kill100');
    G.lastKillT = G.t;
    paintHud();
    if (aliveCount() === 0) levelClear();
  }

  function aliveCount() {
    var n = 0;
    for (var i = 0; i < G.lv.foes.length; i++) if (!G.lv.foes[i].dead) n++;
    return n;
  }

  function hurtPlayer(n) {
    if (G.mode !== 'run' || G.riteT > 0) return;
    var p = G.p;
    p.hp = Math.max(0, p.hp - n);
    p.hurtT = 0.22;
    G.dmgTaken += n; G.levelDmg += n; G.chDmg += n;
    G.shake = Math.max(G.shake, 1.4);
    sfx('hurt');
    spawnParts(p.x, p.y, 0.5, '#ff6b81', 6);
    paintHud();
    if (p.hp <= 0) gameOver();
  }

  /* ================= 每帧 ================= */
  function update(dt) {
    G.t += dt;
    if (G.freeze) return;
    if (G.mode !== 'run') { updateParts(dt); return; }
    if (G.riteT > 0) { G.riteT -= dt; if (G.riteT < 0) G.riteT = 0; updateParts(dt); return; }

    var p = G.p;
    G.levelT += dt;
    if (p.fireT > 0) p.fireT -= dt;
    if (p.muzzle > 0) p.muzzle -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.4);

    // 换弹
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { p.reloadT = 0; p.mag = MAG; sfx('loaded'); paintHud(); }
    }

    // 转向
    var turn = 0;
    if (keys.turnL) turn -= 1;
    if (keys.turnR) turn += 1;
    if (G.bot) turn += botTurn();
    p.a = normAng(p.a + turn * TURN * dt);

    // 移动
    var mf = (keys.fwd ? 1 : 0) - (keys.back ? 1 : 0);
    var ms = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (G.bot) { var bm = botMove(); mf += bm.f; ms += bm.s; }
    if (stickV.on) { mf += -stickV.y; ms += stickV.x; }
    mf = clamp(mf, -1, 1); ms = clamp(ms, -1, 1);
    var spd = mf >= 0 ? SPD : SPD_BACK;
    var vx = (Math.cos(p.a) * mf * spd - Math.sin(p.a) * ms * SPD * 0.82) * dt;
    var vy = (Math.sin(p.a) * mf * spd + Math.cos(p.a) * ms * SPD * 0.82) * dt;
    moveBody(G.lv, p, vx, vy);
    p.bobT += dt * (Math.abs(mf) + Math.abs(ms)) * BOB;

    // 开枪（按住连点 / 托管自己打）
    if (G.bot) { if (botFire()) fire(); }
    else if (keys.fire) fire();

    updateFoes(dt);
    updateBullets(dt);
    updateParts(dt);

    // 走到出口
    var ed = dist(p.x, p.y, G.lv.exit.x, G.lv.exit.y);
    if (aliveCount() === 0) {
      unlockCodex('t_exit');
      if (ed < 0.62) winLevel();
    }
    paintHud();
  }

  function updateFoes(dt) {
    var p = G.p, lv = G.lv;
    for (var i = 0; i < lv.foes.length; i++) {
      var f = lv.foes[i];
      if (f.dead) { f.deadT = (f.deadT || 0) + dt; continue; }
      f.t += dt;
      if (f.hitT > 0) f.hitT -= dt;
      if (f.cool > 0) f.cool -= dt;
      var d = dist(f.x, f.y, p.x, p.y);
      var los = d < 15 && lineOfSight(lv, f.x, f.y, p.x, p.y);
      if (los) f.alert = 1;
      if (!f.alert) {
        // 未察觉：原地小幅摆
        f.dir += dt * 0.4;
        continue;
      }
      var toward = Math.atan2(p.y - f.y, p.x - f.x);
      var spec = FOES[f.type];
      if (spec.melee) {
        if (d > f.r + PR + 0.12) {
          var mv = f.spd * dt;
          moveBody(lv, f, Math.cos(toward) * mv, Math.sin(toward) * mv);
        } else if (f.cool <= 0) {
          f.cool = spec.cd;
          hurtPlayer(spec.dmg);
        }
      } else {
        // 远程：保持 3~8 格，太近就退
        var want = f.type === 'boss' ? 5.2 : 5.8;
        var mv2 = f.spd * dt;
        if (d > want + 0.7) moveBody(lv, f, Math.cos(toward) * mv2, Math.sin(toward) * mv2);
        else if (d < want - 0.9) moveBody(lv, f, -Math.cos(toward) * mv2, -Math.sin(toward) * mv2);
        else {
          // 侧移，别站着挨打
          var side = toward + Math.PI / 2;
          moveBody(lv, f, Math.cos(side) * mv2 * 0.6, Math.sin(side) * mv2 * 0.6);
        }
        if (los && d < 13 && f.cool <= 0) {
          f.cool = spec.cd;
          var shots = f.type === 'boss' ? 3 : 1;
          for (var k = 0; k < shots; k++) {
            var aa = toward + (k - (shots - 1) / 2) * 0.10;
            G.bullets.push({
              x: f.x + Math.cos(aa) * 0.35, y: f.y + Math.sin(aa) * 0.35,
              dx: Math.cos(aa), dy: Math.sin(aa), t: 0, life: 3.2,
              dmg: spec.dmg * 0.8, from: 'foe'
            });
          }
          sfx('spit');
        }
      }
    }
  }

  function updateBullets(dt) {
    var p = G.p;
    for (var i = G.bullets.length - 1; i >= 0; i--) {
      var b = G.bullets[i];
      b.t += dt;
      var mx = b.dx * 6.2 * dt, my = b.dy * 6.2 * dt;
      b.x += mx; b.y += my;
      if (b.t > b.life) { G.bullets.splice(i, 1); continue; }
      if (solidAt(G.lv, b.x | 0, b.y | 0)) {
        spawnParts(b.x, b.y, 0.28, '#ff9b6b', 3);
        G.bullets.splice(i, 1); continue;
      }
      if (dist2(b.x, b.y, p.x, p.y) < (PR + 0.14) * (PR + 0.14)) {
        hurtPlayer(b.dmg);
        G.bullets.splice(i, 1); continue;
      }
    }
  }

  function spawnParts(x, y, s, col, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, sp = (0.6 + Math.random() * 1.8) * s;
      G.parts.push({
        x: x, y: y, dx: Math.cos(a) * sp, dy: Math.sin(a) * sp,
        t: 0, life: 0.32 + Math.random() * 0.36, col: col, s: 0.05 + Math.random() * 0.07
      });
    }
  }

  function updateParts(dt) {
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var q = G.parts[i];
      q.t += dt; q.x += q.dx * dt; q.y += q.dy * dt;
      q.dx *= 0.9; q.dy *= 0.9;
      if (q.t >= q.life) G.parts.splice(i, 1);
    }
    for (var j = G.tracers.length - 1; j >= 0; j--) {
      G.tracers[j].t -= dt;
      if (G.tracers[j].t <= 0) G.tracers.splice(j, 1);
    }
  }

  /* ================= 结算 ================= */
  function lapScore() {
    var s = 0;
    for (var i = 0; i < G.lv.foes.length; i++) s += KILL_PTS * G.lv.foes[i].pts;
    var acc = G.levelShots ? G.levelHits / G.levelShots : 0;
    if (acc >= 0.78) s += ACC_BONUS;
    if (G.levelT <= 55) s += Math.round(TIME_BONUS * (1 - Math.max(0, G.levelT - 12) / 43));
    if (G.levelDmg === 0) s += CLEAN_BONUS;
    return s;
  }

  function levelClear() {
    if (G.mode !== 'run') return;
    var pts = lapScore();
    G.score += pts;
    var id = G.ch * LV_PER_CH + G.li;
    if (!SAVE.clears[id] || pts > SAVE.clears[id]) SAVE.clears[id] = pts;
    if (G.levelDmg === 0) unlockAch('clean');
    if (G.levelShots === G.levelHits && G.levelShots >= 6) unlockAch('half');
    if (G.levelT <= 30) unlockAch('fast');
    if (G.levelKills > 0) {
      var used = G.levelShots;
      if (used <= MAG) unlockAch('noreload');
    }
    saveSave();
    showWin(pts);
  }

  function gameOver() {
    if (G.mode !== 'run') return;
    G.mode = 'over';
    SAVE.falls = (SAVE.falls || 0) + 1;
    saveSave();
    pushRun(G.score);
    sfx('over');
    showGameOver();
  }

  function nextLevel() {
    if (G.ch === CH_N - 1 && G.li === LV_PER_CH - 1) { startRun(); return; }
    if (G.li === LV_PER_CH - 1) {
      if (G.chDmg === 0) unlockAch('fearless');
      if (G.ch === 0) unlockAch('ch1');
      beginLevel(G.ch + 1, 0);
    } else {
      beginLevel(G.ch, G.li + 1);
    }
    saveSave();
  }
