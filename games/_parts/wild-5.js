/* ===== 原野 · 敌人 AI / 弹道 / 法术 / 特效 ================================ */

/* ---------------- 特效池 ---------------- */
const poolParts = K.Pool(420);
const poolSlash = K.Pool(24);

function burst(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    const p = poolParts.take();
    const a = Math.random() * TAU;
    const sp = 40 + Math.random() * 190;
    p.x = x; p.y = y;
    p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
    p.life = p.maxLife = 0.28 + Math.random() * 0.42;
    p.color = color; p.size = 1.4 + Math.random() * 2.4;
  }
}
function addNum(x, y, text, color) {
  G.nums.push({ x, y, text, color, t: 0, life: 0.95, vy: -42 });
  if (G.nums.length > 60) G.nums.shift();
}
function spawnSlash(x, y, ang, arc, reach, heavy) {
  const s = poolSlash.take();
  s.x = x; s.y = y; s.ang = ang; s.arc = arc; s.reach = reach; s.t = 0; s.life = 0.18; s.heavy = heavy;
}
function updateFx(dt) {
  poolParts.each((p) => {
    p.life -= dt;
    if (p.life <= 0) { p.on = false; return; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
  });
  poolSlash.each((s) => {
    s.t += dt;
    if (s.t >= s.life) s.on = false;
  });
  for (const n of G.nums) { n.t += dt; n.y += n.vy * dt; n.vy *= 0.94; }
  G.nums = G.nums.filter(n => n.t < n.life);
}

/* ---------------- 敌人 ---------------- */
function updateFoes(dt) {
  const p = G.player;
  if (!p) return;
  for (const f of G.foes) {
    if (f.dead) { f.deadT += dt; continue; }
    f.stT += dt;
    f.cdT = Math.max(0, f.cdT - dt);
    f.hitT = Math.max(0, f.hitT - dt);
    if (f.slowT > 0) { f.slowT -= dt; }

    // 击退
    f.x += f.knockX * dt; f.y += f.knockY * dt;
    f.knockX *= 0.86; f.knockY *= 0.86;

    if (f.spawnT > 0) { f.spawnT -= dt; continue; }

    if (f.boss) { updateBoss(f, dt); continue; }

    const d = dist(f.x, f.y, p.x, p.y);
    const toP = Math.atan2(p.y - f.y, p.x - f.x);
    const speedMul = f.slowT > 0 ? 0.55 : 1;

    switch (f.state) {
      case 'idle':
        if (d < f.sense) { f.state = 'chase'; f.stT = 0; }
        else if (f.stT > 1.2) { f.state = 'patrol'; f.stT = 0; f.wanderX = f.x + (Math.random() - 0.5) * 260; f.wanderY = f.y + (Math.random() - 0.5) * 260; }
        break;
      case 'patrol': {
        const a = Math.atan2(f.wanderY - f.y, f.wanderX - f.x);
        f.x += Math.cos(a) * f.spd * 0.42 * speedMul * dt;
        f.y += Math.sin(a) * f.spd * 0.42 * speedMul * dt;
        f.face = a;
        if (d < f.sense * 0.9) { f.state = 'chase'; f.stT = 0; }
        if (f.stT > 2.6) { f.state = 'idle'; f.stT = 0; }
        break;
      }
      case 'chase': {
        f.face = toP;
        const reach = (f.kind === 'ranged' || f.kind === 'cast') ? 210 : 34;
        if (d > reach) {
          const sp = f.spd * speedMul * (f.kind === 'dash' ? 1.15 : 1);
          f.x += Math.cos(toP) * sp * dt;
          f.y += Math.sin(toP) * sp * dt;
        } else if (f.cdT <= 0) {
          f.state = 'windup'; f.stT = 0;
        } else if (f.kind === 'ranged' || f.kind === 'cast') {
          // 远程保持距离
          if (d < 140) { f.x -= Math.cos(toP) * f.spd * 0.7 * dt; f.y -= Math.sin(toP) * f.spd * 0.7 * dt; }
        }
        if (d > f.sense * 1.7) { f.state = 'idle'; f.stT = 0; }
        break;
      }
      case 'windup':
        // 前摇：远程会拉弓/抬手，近战会低头
        if (f.stT >= f.windup) { f.state = 'strike'; f.stT = 0; doStrike(f, toP, d); }
        break;
      case 'strike':
        if (f.stT >= f.strike) { f.state = 'recover'; f.stT = 0; }
        break;
      case 'recover':
        if (f.stT >= f.recover) {
          f.state = 'chase'; f.stT = 0; f.cdT = f.cd;
        }
        break;
    }
    // 亡魂穿墙：不做物件碰撞
    if (!FOES[f.kind].ghost) resolveProps(f);
    f.x = clamp(f.x, -HALF + 40, HALF - 40);
    f.y = clamp(f.y, -HALF + 40, HALF - 40);
  }
  G.foes = G.foes.filter(f => !(f.dead && f.deadT > 0.9));
}

function doStrike(f, toP, d) {
  const p = G.player;
  if (f.kind === 'boar' || f.kind === 'slime') {
    // 近战：判定在出招瞬间，没躲开就吃
    if (d < f.r + p.r + 16) hurtPlayer(f.dmg, f.x, f.y);
    // 冲一下
    f.knockX += Math.cos(toP) * 140;
    f.knockY += Math.sin(toP) * 140;
  } else if (f.kind === 'archer') {
    fireProj(f.x, f.y, toP, FOES.archer.projSpd, f.dmg, 'foe', '#d8e6ff');
    K.Audio.tone(780, 0.07, { type: 'triangle', vol: 0.1 });
  } else if (f.kind === 'shaman') {
    fireProj(f.x, f.y, toP, FOES.shaman.projSpd, f.dmg, 'foe', '#c79bff');
    K.Audio.tone(300, 0.22, { type: 'sine', to: 460, vol: 0.1 });
  } else if (f.kind === 'wraith') {
    f.knockX += Math.cos(toP) * 460;
    f.knockY += Math.sin(toP) * 460;
    K.Audio.noise(0.1, { cutoff: 1600, vol: 0.08 });
  }
}

/* ---------------- Boss ---------------- */
function updateBoss(f, dt) {
  const p = G.player;
  const frac = f.hp / f.maxHp;
  const phases = BOSSES[f.kind].phaseHp || [];
  let ph = 0;
  for (let i = 0; i < phases.length; i++) if (frac <= phases[i]) ph = i + 1;
  if (ph !== f.phase) {
    f.phase = ph;
    K.Fx.shake(0.7);
    K.Fx.flashScreen(0.3, '255,180,120');
    K.Audio.tone(110, 0.7, { type: 'sawtooth', to: 55, vol: 0.3 });
    addNum(f.x, f.y - 46, '第 ' + (ph + 1) + ' 段', '#ffcf6e');
    K.Tel.event(2);
    showBanner(BOSSES[f.kind].name + ' · 第' + (ph + 1) + '段', '招式变了', 1.6);
  }
  const toP = Math.atan2(p.y - f.y, p.x - f.x);
  const d = dist(f.x, f.y, p.x, p.y);
  f.face = toP;

  if (f.state === 'idle' || f.state === 'chase') {
    if (f.moveT > 0) {
      f.moveT -= dt;
      f.x += Math.cos(f.face) * f.spd * 0.55 * dt;
      f.y += Math.sin(f.face) * f.spd * 0.55 * dt;
    } else if (f.cdT <= 0 && d < 620) {
      const moves = BOSSES[f.kind].moves;
      const mv = moves[Math.floor(Math.random() * moves.length)];
      f.move = mv; f.state = 'windup'; f.stT = 0;
      f.windup = mv === 'volley' || mv === 'rain' ? 0.85 : 0.6;
    } else {
      const sp = f.spd * 0.7;
      if (d > 90) { f.x += Math.cos(toP) * sp * dt; f.y += Math.sin(toP) * sp * dt; }
    }
    if (f.state === 'windup') { /* 已切 */ }
  } else if (f.state === 'windup') {
    if (f.stT >= f.windup) { bossMove(f, d, toP); f.state = 'strike'; f.stT = 0; }
  } else if (f.state === 'strike') {
    if (f.stT >= 0.2) { f.state = 'recover'; f.stT = 0; }
  } else if (f.state === 'recover') {
    if (f.stT >= 0.65) { f.state = 'chase'; f.stT = 0; f.cdT = 1.15; }
  }
  resolveProps(f);
}

function bossMove(f, d, toP) {
  const p = G.player;
  const mv = f.move;
  K.Tel.event(1);
  if (mv === 'slam') {
    const r = 96;
    K.Fx.shake(0.55);
    K.Audio.noise(0.2, { cutoff: 380, vol: 0.3, seed: 41 });
    if (dist(f.x, f.y, p.x, p.y) < r + p.r) hurtPlayer(f.dmg * 1.2, f.x, f.y);
    burst(f.x, f.y, 22, '#d8c39a');
  } else if (mv === 'sweep') {
    K.Fx.shake(0.4);
    K.Audio.noise(0.14, { cutoff: 900, vol: 0.22 });
    for (let i = -1; i <= 1; i++) {
      const a = f.face + i * 0.55;
      if (dist(f.x + Math.cos(a) * 60, f.y + Math.sin(a) * 60, p.x, p.y) < 74 + p.r) hurtPlayer(f.dmg, f.x, f.y);
      spawnSlash(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 20, a, 1.2, 110, true);
    }
  } else if (mv === 'summon') {
    for (let i = 0; i < 2 + f.phase; i++) {
      const a = Math.random() * TAU;
      const s = spawnFoe(f.kind === 'warden' ? 'boar' : (f.kind === 'marrow' ? 'slime' : 'wraith'),
        f.x + Math.cos(a) * 90, f.y + Math.sin(a) * 90, G.chapter);
      s.state = 'chase';
    }
    K.Audio.chord([220, 277, 330], 0.5, 0.12);
  } else if (mv === 'volley') {
    const n = 3 + f.phase * 2;
    for (let i = 0; i < n; i++) {
      const a = toP + (i - (n - 1) / 2) * 0.22;
      fireProj(f.x, f.y, a, 260, f.dmg * 0.7, 'foe', f.color);
    }
    K.Audio.tone(420, 0.16, { type: 'sawtooth', vol: 0.16 });
  } else if (mv === 'dash') {
    f.knockX += Math.cos(toP) * 900;
    f.knockY += Math.sin(toP) * 900;
    f.moveT = 0.35;
    K.Audio.noise(0.12, { cutoff: 1400, vol: 0.18 });
    if (d < 90) hurtPlayer(f.dmg, f.x, f.y);
  } else if (mv === 'rain') {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * TAU, rr = 60 + Math.random() * 320;
      G.projs.push({
        x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr,
        vx: 0, vy: 0, r: 26, dmg: f.dmg * 0.8, owner: 'foe', life: 0.9, delay: 0.55,
        color: '#ff8a4a', kind: 'rain', dead: false
      });
    }
    K.Audio.tone(180, 0.8, { type: 'sine', to: 60, vol: 0.2 });
  }
  f.move = null;
}

/* ---------------- 弹道 ---------------- */
function fireProj(x, y, ang, spd, dmg, owner, color, extra) {
  const pr = {
    x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
    r: 6, dmg, owner, color: color || '#ffd9b0',
    life: 1.6, dead: false
  };
  if (extra) Object.assign(pr, extra);
  G.projs.push(pr);
  return pr;
}

function updateProjs(dt) {
  const p = G.player;
  for (const pr of G.projs) {
    if (pr.dead) continue;
    pr.life -= dt;
    if (pr.delay !== undefined) {
      pr.delay -= dt;
      if (pr.delay > 0) continue;
      // 落雷/火雨：延迟到点才炸
      pr.dead = true;
      explode(pr, pr.x, pr.y);
      continue;
    }
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.life <= 0) { pr.dead = true; continue; }

    if (pr.owner === 'player') {
      for (const f of G.foes) {
        if (f.dead) continue;
        if (dist(pr.x, pr.y, f.x, f.y) < f.r + pr.r) {
          pr.dead = true;
          explode(pr, pr.x, pr.y);
          break;
        }
      }
    } else {
      if (dist(pr.x, pr.y, p.x, p.y) < p.r + pr.r) {
        pr.dead = true;
        hurtPlayer(pr.dmg, pr.x, pr.y);
        burst(pr.x, pr.y, 8, pr.color);
      }
    }
    // 撞树
    const near = propsNear(pr.x, pr.y, 20);
    for (const ob of near) if (ob.solid && dist(pr.x, pr.y, ob.x, ob.y) < ob.r) {
      pr.dead = true;
      if (pr.owner === 'player') explode(pr, pr.x, pr.y);
      break;
    }
  }
  G.projs = G.projs.filter(pr => !pr.dead);
}

function explode(pr, x, y) {
  const rad = pr.radius || 34;
  if (pr.owner === 'player') {
    for (const f of G.foes) {
      if (f.dead) continue;
      if (dist(x, y, f.x, f.y) < rad + f.r) {
        damageFoe(f, pr.dmg, 'spell', Math.atan2(f.y - y, f.x - x));
      }
    }
    burst(x, y, 18, pr.color || '#ff8a4a');
    K.Fx.shake(0.18);
    K.Audio.noise(0.16, { cutoff: 800, vol: 0.2, seed: 33 });
  } else {
    const p = G.player;
    if (dist(x, y, p.x, p.y) < rad + p.r) hurtPlayer(pr.dmg, x, y);
    burst(x, y, 14, pr.color || '#ff8a4a');
    K.Audio.noise(0.2, { cutoff: 600, vol: 0.24, seed: 37 });
  }
  K.Tel.event(1);
}

/* ---------------- 法术 ---------------- */
function castSpell(key) {
  const p = G.player;
  const s = SPELLS[key];
  if (!p || p.spellCd[key] > 0 || p.mp < s.cost || G.mode !== 'play' || G.paused) return false;
  p.mp -= s.cost;
  p.spellCd[key] = s.cd;
  G.spellsUsed[key] = (G.spellsUsed[key] || 0) + 1;
  const keysUsed = Object.keys(G.spellsUsed).length;
  if (keysUsed >= 3) unlock('spell_trio');
  K.Tel.markInput('spell');
  const ang = Math.atan2(p.aimY - p.y, p.aimX - p.x);
  p.swing = 0.8; p.swingDir = ang;

  if (key === 'fire') {
    fireProj(p.x + Math.cos(ang) * 18, p.y + Math.sin(ang) * 18, ang, s.spd, s.dmg, 'player', s.color,
      { radius: s.radius, r: 8, life: 1.1, kind: 'fireball' });
    K.Audio.tone(300, 0.18, { type: 'sawtooth', to: 620, vol: 0.16 });
  } else if (key === 'ice') {
    for (const f of G.foes) {
      if (f.dead) continue;
      if (dist(p.x, p.y, f.x, f.y) < s.radius) {
        damageFoe(f, s.dmg, 'spell', Math.atan2(f.y - p.y, f.x - p.x));
        f.slowT = s.slowT; f.slowAmt = s.slow;
      }
    }
    K.Fx.shake(0.24);
    K.Audio.tone(880, 0.4, { type: 'sine', to: 440, vol: 0.14 });
    burst(p.x, p.y, 26, s.color);
    G.fx.push({ kind: 'ring', x: p.x, y: p.y, r: 0, max: s.radius, t: 0, life: 0.4, color: s.color });
  } else if (key === 'bolt') {
    const tx = p.aimX, ty = p.aimY;
    G.projs.push({
      x: tx, y: ty, vx: 0, vy: 0, r: 8, dmg: s.dmg, owner: 'player',
      life: 0.6, delay: 0.42, radius: s.radius, color: s.color, kind: 'bolt', dead: false
    });
    G.fx.push({ kind: 'mark', x: tx, y: ty, r: s.radius, t: 0, life: 0.42, color: s.color });
    K.Audio.tone(1200, 0.3, { type: 'square', to: 300, vol: 0.12 });
  }
  K.Fx.hitstop(0.02);
  return true;
}

function updateFxList(dt) {
  for (const f of G.fx) { f.t += dt; if (f.kind === 'ring') f.r = f.max * (f.t / f.life); }
  G.fx = G.fx.filter(f => f.t < f.life);
}

/* ---------------- 翻滚 ---------------- */
function doDodge() {
  const p = G.player;
  if (!p || p.dodgeCd > 0 || p.dodgeT > 0 || G.mode !== 'play' || G.paused) return;
  let mx = (K.Input.held('right') ? 1 : 0) - (K.Input.held('left') ? 1 : 0);
  let my = (K.Input.held('down') ? 1 : 0) - (K.Input.held('up') ? 1 : 0);
  if (touchVec.active) { mx = touchVec.x; my = touchVec.y; }
  const m = Math.hypot(mx, my);
  const a = m > 0.15 ? Math.atan2(my, mx) : p.face;
  p.dodgeT = P.dodgeT;
  p.dodgeCd = P.dodgeCd;
  p.iframe = P.iframe;
  p.vx = Math.cos(a) * P.dodgeSpd;
  p.vy = Math.sin(a) * P.dodgeSpd;
  G.dodgeUsed++;
  K.Tel.markInput('dodge');
  K.Audio.noise(0.14, { cutoff: 1800, vol: 0.1, seed: 5 });
  burst(p.x, p.y, 6, '#cfe8c0');
  K.Tel.markFeedback('dodge');
}
