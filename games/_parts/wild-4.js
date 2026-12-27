/* ===== 原野 · 状态与玩家 =================================================== */

const G = {
  mode: 'boot',            // boot / ready / play / pause / over / clear
  t: 0,
  chapter: 0,              // 0..2
  inDungeon: false,
  dungeon: null,
  room: null,              // 当前房间（地下城内）
  player: null,
  foes: [],
  projs: [],
  drops: [],
  fx: [],
  nums: [],
  cam: { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0 },
  score: 0,
  kills: 0,
  runTime: 0,
  hitsTaken: 0,
  dodgeUsed: 0,
  spellsUsed: {},
  best: null,
  paused: false,
  toastT: 0,
  gateHint: null,
  banner: null,            // {text, sub, t}
  seenCodex: {},
  ach: {},
  chStats: null,
  seedBase: SEED,
  frameNo: 0,
  lastFps: 60
};

function newPlayer(x, y) {
  return {
    x: x, y: y, vx: 0, vy: 0, r: P.r,
    face: 0, aimX: x + 1, aimY: y,
    hp: P.hp, maxHp: P.hp,
    mp: P.mp, maxMp: P.mp,
    lv: 1, xp: 0, xpNext: P.xpBase,
    atkCd: 0, atkAnim: 0, swing: 0, swingDir: 0,
    charging: false, charge: 0,
    dodgeT: 0, dodgeCd: 0, dodgeDir: 1,
    iframe: 0, hurtT: 0,
    spellCd: { fire: 0, ice: 0, bolt: 0 },
    slowT: 0, slowAmt: 1,
    kills: 0, combo: 0, comboT: 0,
    gear: { weapon: null, armor: null, relic: null },
    invulnFlash: 0,
    lastHitT: -9
  };
}

function resetRun() {
  G.t = 0; G.chapter = 0; G.inDungeon = false; G.dungeon = null; G.room = null;
  G.foes = []; G.projs = []; G.drops = []; G.fx = []; G.nums = [];
  G.score = 0; G.kills = 0; G.runTime = 0; G.hitsTaken = 0; G.dodgeUsed = 0;
  G.spellsUsed = {}; G.gateDone = {}; G.roomClear = false; G.roomIdx = 0;
  G.player = newPlayer(CAMP.x + 40, CAMP.y + 40);
  G.cam.x = G.player.x; G.cam.y = G.player.y; G.cam.zoom = 1;
  G.banner = null; G.gateHint = null; G.paused = false;
  G.mode = 'play';
  K.Attrib.reset();
  K.Tel.reset();
  K.Fx.reset();
  FSM.go('play');
  spawnChapter(0);
  showBanner('第一章 · 林地', '一只獠牙就够教你后摇', 2.6);
}

function showBanner(text, sub, sec) {
  G.banner = { text, sub, t: sec || 2.4, max: sec || 2.4 };
}

/* ---------------- 章节区域 ---------------- */
function chapterSector(i) {
  // 与 biomeWeights 的扇区一致：0 / 1/3 / 2/3，半宽 0.20
  const center = i / 3;
  return center;
}
function inSector(ang, c, half) {
  let d = Math.abs(((ang - c + 1.5) % 1) - 0.5);
  return d < half;
}

function spawnChapter(ci) {
  G.chapter = ci;
  const ch = CHAPTERS[ci];
  G.foes = G.foes.filter(f => f.boss);   // 清掉野外小怪
  const r = rngOf(SEED + ci * 733 + 91);
  const c = chapterSector(ci);
  let placed = 0, guard = 0;
  while (placed < ch.count && guard++ < 900) {
    const ang = c + (r() - 0.5) * 0.34;
    const rad = CAMP_R + 240 + r() * 1900;
    const x = Math.cos(ang * TAU) * rad;
    const y = Math.sin(ang * TAU) * rad;
    if (Math.abs(x) > HALF - 120 || Math.abs(y) > HALF - 120) continue;
    if (dist(x, y, CAMP.x, CAMP.y) < CAMP_R + 160) continue;
    const kind = pickWeighted(ch.foes, r());
    spawnFoe(kind, x, y, ci);
    placed++;
  }
  G.chStats = { dealt: 0, taken: 0, kills: 0, t: 0 };
}

function foeStats(kind, ci) {
  const ch = CHAPTERS[ci] || CHAPTERS[0];
  if (BOSSES[kind]) {
    const b = BOSSES[kind];
    return { def: b, hp: Math.round(b.hp * (1 + ci * 0.12)), dmg: b.dmg * ch.dmgMul };
  }
  const f = FOES[kind];
  return { def: f, hp: Math.round(f.hp * ch.hpMul), dmg: f.dmg * ch.dmgMul };
}

function spawnFoe(kind, x, y, ci) {
  const st = foeStats(kind, ci || G.chapter);
  const d = st.def;
  const f = {
    kind, name: d.name, x, y, vx: 0, vy: 0, r: d.r,
    hp: st.hp, maxHp: st.hp, dmg: st.dmg,
    spd: d.spd, state: 'idle', stT: 0,
    face: Math.random() * TAU, sense: d.sense,
    windup: d.windup, strike: d.strike, recover: d.recover, cd: d.cd, cdT: 0,
    hitT: 0, knockX: 0, knockY: 0, dead: false, boss: !!BOSSES[kind],
    phase: 0, color: d.color, xp: d.xp, score: d.score,
    move: null, moveT: 0, aiT: 0, wanderX: x, wanderY: y,
    slowT: 0, slowAmt: 1, hitCount: 0, spawnT: 0.35, split: d.split || 0
  };
  if (f.boss) { f.spawnT = 1.0; f.maxPhase = (d.phaseHp || []).length; }
  G.foes.push(f);
  return f;
}

/* ---------------- 玩家更新 ---------------- */
function updatePlayer(dt) {
  const p = G.player;
  if (!p) return;
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  p.iframe = Math.max(0, p.iframe - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.atkAnim = Math.max(0, p.atkAnim - dt);
  p.swing = Math.max(0, p.swing - dt * 4.4);
  for (const k in p.spellCd) p.spellCd[k] = Math.max(0, p.spellCd[k] - dt);

  // 回蓝：站着回得快
  const moving = Math.abs(p.vx) + Math.abs(p.vy) > 20;
  p.mp = Math.min(p.maxMp, p.mp + P.mpRegen * dt * (moving ? 0.55 : 1.15));

  // 蓄力
  if (p.charging) {
    p.charge = Math.min(P.chargeT, p.charge + dt);
    if (!K.Input.held('attack')) releaseAttack();
  }

  // 朝向：桌面跟鼠标/摇杆，触屏跟移动方向

  // 移动
  let mx = 0, my = 0;
  if (G.mode === 'play' && !G.paused) {
    mx = (K.Input.held('right') ? 1 : 0) - (K.Input.held('left') ? 1 : 0);
    my = (K.Input.held('down') ? 1 : 0) - (K.Input.held('up') ? 1 : 0);
  }
  if (touchVec.active) { mx = touchVec.x; my = touchVec.y; }
  const mlen = Math.hypot(mx, my);
  if (mlen > 1) { mx /= mlen; my /= mlen; }

  const bi = biomeIdxAt(p.x, p.y);
  const grip = BIOMES[bi].grip;
  let mul = 1;
  if (p.slowT > 0) { mul *= p.slowAmt; p.slowT -= dt; }

  if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    p.iframe = Math.max(p.iframe, 0.02);
  } else {
    const targetSpd = P.spd * mul;
    const ax0 = mx * targetSpd, ay0 = my * targetSpd;
    p.vx = K.math.approach(p.vx, ax0, P.accel * dt / Math.max(0.35, grip));
    p.vy = K.math.approach(p.vy, ay0, P.accel * dt / Math.max(0.35, grip));
    // 摩擦
    const fr = 1 - Math.min(0.9, P.fric * dt);
    if (Math.abs(mx) < 0.05) p.vx *= fr;
    if (Math.abs(my) < 0.05) p.vy *= fr;
  }

  const px0 = p.x, py0 = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // 世界边界
  const lim = HALF - 60;
  if (p.x < -lim) { p.x = -lim; p.vx = 0; }
  if (p.x > lim) { p.x = lim; p.vx = 0; }
  if (p.y < -lim) { p.y = -lim; p.vy = 0; }
  if (p.y > lim) { p.y = lim; p.vy = 0; }

  resolveProps(p);

  // 夹缝脱困：单步位移可能不为零（挤进去一点又被推回），所以看 0.35 秒净位移
  if (p._sx === undefined) { p._sx = p.x; p._sy = p.y; p._st = K.Clock.elapsed; }
  else if (K.Clock.elapsed - p._st >= 0.35) {
    const netM = Math.hypot(p.x - p._sx, p.y - p._sy);
    const intent = Math.hypot(p.vx, p.vy) * 0.35;
    if (intent > 30 && netM < intent * 0.15) {
      p.blocked = (p.blocked || 0) + 1;
      if (p.blocked >= 2) unstick(p, p._sx, p._sy);
    } else {
      p.blocked = 0;
    }
    p._sx = p.x; p._sy = p.y; p._st = K.Clock.elapsed;
  }

  if (mlen > 0.1) p.face = Math.atan2(my, mx);
  // 瞄准点（鼠标优先）
  if (G.mouseActive && !isTouch) {
    const m = screenToWorld(G.mouseX, G.mouseY);
    p.aimX = m.x; p.aimY = m.y;
    if (!G.movingWithKeys) p.face = Math.atan2(p.aimY - p.y, p.aimX - p.x);
  } else {
    p.aimX = p.x + Math.cos(p.face) * 120;
    p.aimY = p.y + Math.sin(p.face) * 120;
  }

  // 连击衰减
  if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.combo = 0; }

  // 等级
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.lv++;
    p.xpNext = Math.round(P.xpBase * Math.pow(P.xpGrow, p.lv - 1));
    p.maxHp += P.lvHp; p.hp = Math.min(p.maxHp, p.hp + P.lvHp);
    p.maxMp += 6; p.mp = Math.min(p.maxMp, p.mp + 6);
    showBanner('等级 ' + p.lv, '生命 +' + P.lvHp + ' · 法力 +6', 1.8);
    K.Audio.chord([392, 523, 659], 0.5, 0.1);
    K.Tel.event(1);
    if (p.lv >= 10) unlock('lv10');
  }

  // 掉进营火范围：缓慢回血
  if (dist(p.x, p.y, CAMP.fire.x, CAMP.fire.y) < 180 && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + 2.5 * dt);
  }
}

/* ---------------- 攻击 ---------------- */
function startAttack() {
  const p = G.player;
  if (p.atkCd > 0 || p.dodgeT > 0) return;
  p.charging = true;
  p.charge = 0;
  p.atkCd = P.atkCd;
  p.swing = 1;
  p.swingDir = p.face;
  K.Tel.markInput('attack');
  K.Audio.noise(0.13, { cutoff: 900, vol: 0.10, seed: 11 });
}

function releaseAttack() {
  const p = G.player;
  if (!p.charging) return;
  p.charging = false;
  const heavy = p.charge >= P.chargeT * 0.92;
  const reach = P.atkRange + (heavy ? 16 : 0);
  const arc = P.atkArc * (heavy ? 1.15 : 1);
  const base = (P.atkDmg + p.lv * P.lvDmg) * (1 + (heavy ? P.chargeMul - 1 : p.charge / P.chargeT * 0.8));
  const wmul = p.gear.weapon ? p.gear.weapon.mult : 1;
  const dmg = Math.round(base * wmul);

  let hits = 0;
  for (const f of G.foes) {
    if (f.dead) continue;
    const d = dist(p.x, p.y, f.x, f.y);
    if (d > reach + f.r) continue;
    const a = Math.atan2(f.y - p.y, f.x - p.x);
    if (Math.abs(angDiff(p.face, a)) > arc / 2) continue;
    damageFoe(f, dmg, heavy ? 'heavy' : 'light', Math.atan2(f.y - p.y, f.x - p.x));
    hits++;
  }

  // 音效与反馈：只有命中才有顿帧，挥空只有风声
  if (hits > 0) {
    K.Fx.hitstop(heavy ? 0.075 : 0.045);
    K.Fx.shake(heavy ? 0.34 : 0.16);
    K.Audio.noise(0.09, { cutoff: heavy ? 700 : 1400, vol: heavy ? 0.32 : 0.2, seed: 3 + hits });
    K.Audio.tone(heavy ? 96 : 138, 0.10, { type: 'sawtooth', to: heavy ? 48 : 74, vol: 0.26 });
    p.combo++;
    p.comboT = 2.2;
    K.Tel.markFeedback('attack');
    K.Tel.event(1);
  } else {
    K.Audio.noise(0.08, { cutoff: 2400, vol: 0.07, seed: 7 });
  }
  spawnSlash(p.x, p.y, p.face, arc, reach, heavy);
}

function damageFoe(f, dmg, kind, ang) {
  G.lastDealtT = K.Clock.elapsed;   // 供 bot 判「打了半天没打中」
  if (f.dead) return;
  f.hp -= dmg;
  f.hitT = 0.14;
  f.hitCount++;
  G.chStats.dealt += dmg;
  const kb = (kind === 'heavy' ? 210 : 90) / Math.max(0.5, f.r / 12);
  f.knockX += Math.cos(ang) * kb;
  f.knockY += Math.sin(ang) * kb;
  addNum(f.x, f.y - f.r - 6, '-' + dmg, kind === 'heavy' ? '#ffcf6e' : '#ffffff');
  burst(f.x, f.y, kind === 'heavy' ? 12 : 6, kind === 'heavy' ? '#ffcf6e' : '#ffd9b0');
  if (f.hp <= 0) killFoe(f);
  else if (f.state === 'idle' || f.state === 'patrol') {
    f.state = 'chase'; f.stT = 0;
  }
}

function killFoe(f) {
  f.dead = true; f.deadT = 0;
  G.kills++;
  G.player.kills++;
  G.score += f.score * (f.boss ? SCORE.boss : SCORE.kill);
  G.player.xp += f.xp;
  G.chStats.kills++;
  addNum(f.x, f.y - f.r - 18, '+' + f.score, '#9ee37d');
  burst(f.x, f.y, f.boss ? 46 : 14, f.color);
  K.Fx.shake(f.boss ? 0.9 : 0.22);
  K.Audio.tone(f.boss ? 70 : 220, f.boss ? 0.9 : 0.18, { type: 'sawtooth', to: f.boss ? 34 : 110, vol: f.boss ? 0.34 : 0.16 });
  if (G.kills === 1) unlock('first_blood');
  if (f.kind === 'slime') {
    // 分裂次数以「这一只」自己为准；分裂体 split=0，避免无限分裂撑爆数组
    const splitN = f.split !== undefined ? f.split : (FOES.slime.split || 0);
    for (let i = 0; i < splitN; i++) {
      const a = Math.random() * TAU;
      const s = spawnFoe('slime', f.x + Math.cos(a) * 22, f.y + Math.sin(a) * 22, G.chapter);
      s.maxHp = Math.max(8, Math.round(f.maxHp * 0.42));
      s.hp = s.maxHp;
      s.r = 8;
      s.xp = Math.round(s.xp * 0.5);
      s.score = Math.round(s.score * 0.5);
      s.split = 0;
    }
  }
  if (shouldDrop(f)) dropLoot(f);
  if (f.boss) {
    const idx = ['warden', 'marrow', 'ash'].indexOf(f.kind);
    unlock('boss_' + (idx + 1));
    addCodex(f.kind);
    K.Fx.flashScreen(0.5, '255,220,150');
    G.banner = { text: '守关倒下', sub: CHAPTERS[G.chapter].name.replace(/第.章 · /, '') + '的门开了', t: 3.2, max: 3.2 };
    onBossDown(idx);
  }
}

function shouldDrop(f) {
  if (f.boss) return true;
  const r = Math.random();
  return r < 0.34;
}

function dropLoot(f) {
  const r = Math.random();
  let kind = 'hp';
  if (r < 0.36) kind = 'hp';
  else if (r < 0.62) kind = 'mp';
  else if (r < 0.94) kind = 'gear';
  else kind = 'relic';
  const d = { x: f.x + (Math.random() - 0.5) * 18, y: f.y + (Math.random() - 0.5) * 18, kind, t: 0, alive: true };
  if (kind === 'gear' || kind === 'relic') {
    const rar = kind === 'relic' ? 3 : (Math.random() < 0.12 ? 2 : (Math.random() < 0.4 ? 1 : 0));
    const slot = Math.random() < 0.5 ? 'weapon' : 'armor';
    const base = slot === 'weapon' ? 1.0 : 1.0;
    d.slot = kind === 'relic' ? 'relic' : slot;
    d.rarity = rar;
    d.mult = (1 + RARITY[rar].mult * 0.35) * base;
    d.name = (kind === 'relic' ? '遗物' : (slot === 'weapon' ? '刀' : '甲')) + '·' + RARITY[rar].name;
  }
  G.drops.push(d);
}

/* ---------------- 拾取 ---------------- */
function updateDrops(dt) {
  const p = G.player;
  for (const d of G.drops) {
    if (!d.alive) continue;
    d.t += dt;
    const dd = dist(p.x, p.y, d.x, d.y);
    if (dd < 120) {
      // 吸附
      const k = (1 - dd / 120) * 420 * dt;
      d.x += (p.x - d.x) / (dd || 1) * k;
      d.y += (p.y - d.y) / (dd || 1) * k;
    }
    if (dd < p.r + 12) {
      d.alive = false;
      pickup(d);
    }
  }
  G.drops = G.drops.filter(d => d.alive);
}

function pickup(d) {
  const p = G.player;
  if (d.kind === 'hp') {
    p.hp = Math.min(p.maxHp, p.hp + 22);
    addNum(p.x, p.y - 24, '+22 生命', '#7ce8c4');
    K.Audio.tone(660, 0.12, { type: 'sine', to: 880, vol: 0.16 });
  } else if (d.kind === 'mp') {
    p.mp = Math.min(p.maxMp, p.mp + 20);
    addNum(p.x, p.y - 24, '+20 法力', '#8fd6ff');
    K.Audio.tone(520, 0.12, { type: 'sine', to: 780, vol: 0.16 });
  } else {
    const cur = p.gear[d.slot];
    const better = !cur || d.mult > cur.mult;
    if (better) {
      p.gear[d.slot] = { name: d.name, mult: d.mult, rarity: d.rarity };
      if (d.slot === 'armor') {
        p.maxHp = Math.round(P.hp + p.lv * P.lvHp + (d.mult - 1) * 40);
        p.hp = Math.min(p.maxHp, p.hp + 10);
      }
      addNum(p.x, p.y - 24, d.name, RARITY[d.rarity].color);
      K.Audio.chord([523, 659, 784], 0.36, 0.09);
      if (d.rarity === 3) unlock('relic');
    } else {
      G.score += 12;
      addNum(p.x, p.y - 24, '+12', '#9fb09a');
    }
  }
  K.Tel.event(1);
}

/* ---------------- 受击与死亡 ---------------- */
function hurtPlayer(dmg, fromX, fromY) {
  const p = G.player;
  if (!p || p.iframe > 0 || G.mode !== 'play') return;
  const armor = p.gear.armor ? p.gear.armor.mult : 1;
  const real = Math.max(1, Math.round(dmg / armor));
  p.hp -= real;
  p.iframe = P.hurtIframe;
  p.hurtT = 0.4;
  G.hitsTaken++;
  G.chStats.taken += real;
  const a = Math.atan2(p.y - fromY, p.x - fromX);
  p.vx += Math.cos(a) * P.knock;
  p.vy += Math.sin(a) * P.knock;
  K.Fx.shake(0.45);
  K.Fx.hitstop(0.055);
  K.Fx.flashScreen(0.28, '255,80,90');
  K.Audio.noise(0.16, { cutoff: 520, vol: 0.3, seed: 21 });
  K.Audio.tone(150, 0.2, { type: 'square', to: 70, vol: 0.2 });
  addNum(p.x, p.y - 26, '-' + real, '#ff8f8f');
  burst(p.x, p.y, 10, '#ff8f8f');
  K.Tel.event(1);
  if (p.hp <= 0) {
    p.hp = 0;
    die('hp0', '生命归零', '下一次：血过半就先退，别用蓄力换血');
  }
}

function die(reason, detail, fix) {
  if (G.mode !== 'play') return;
  G.mode = 'over';
  K.Attrib.die(reason, detail, fix);
  K.Fx.flashScreen(0.7, '120,20,20');
  K.Audio.tone(220, 1.2, { type: 'sawtooth', to: 55, vol: 0.3 });
  G.player.vx = G.player.vy = 0;
  FSM.go('over');
  showOver();
}
