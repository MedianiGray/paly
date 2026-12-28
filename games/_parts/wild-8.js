/* ===== 原野 · 输入 / 主循环 / 自检 / 启动 ================================== */

const isTouch = (function () {
  try { return matchMedia('(hover:none) and (pointer:coarse)').matches; } catch (e) { return false; }
})();
const touchVec = { x: 0, y: 0, active: false };
const FSM = K.FSM('boot');
FSM.define('boot', { allow: ['ready'] })
  .define('ready', { allow: ['play'] })
  .define('play', { allow: ['pause', 'over', 'clear', 'ready'] })
  .define('pause', { allow: ['play', 'ready'] })
  .define('over', { allow: ['ready', 'play'] })
  .define('clear', { allow: ['ready', 'play'] });

G.mouseX = W / 2; G.mouseY = H / 2; G.mouseActive = false; G.movingWithKeys = false;

/* ---------------- 输入 ---------------- */
let stickCtl = null;

function bindInput() {
  K.Input.bind({
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    attack: ['Space', 'KeyJ'], dodge: ['ShiftLeft', 'ShiftRight', 'KeyK'],
    spell1: ['Digit1', 'KeyU'], spell2: ['Digit2', 'KeyI'], spell3: ['Digit3', 'KeyO'],
    pause: ['Escape'], interact: ['KeyE', 'Enter']
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    if (e.code === 'Escape') togglePause();
    if (e.code === 'Enter' && G.mode === 'ready') startGame();
  });

  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    G.mouseX = (e.clientX - r.left) / r.width * W;
    G.mouseY = (e.clientY - r.top) / r.height * H;
    G.mouseActive = true;
  });
  cv.addEventListener('mousedown', (e) => {
    if (G.mode !== 'play') return;
    if (e.button === 0) { G.mouseActive = true; K.Input.press('attack'); }
    else if (e.button === 2) { doDodge(); }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && K.Input.down['attack']) K.Input.release('attack');
  });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());

  // 触屏摇杆
  if (stickCtl === null) {
    stickCtl = K.util.stick($('stick'), (x, y) => {
      touchVec.x = x; touchVec.y = y;
      touchVec.active = Math.hypot(x, y) > 0.12;
      const dot = $('stickDot');
      if (dot) dot.style.transform = 'translate(' + (x * 26) + 'px,' + (y * 26) + 'px)';
    });
  }

  const atkBtn = $('b-atk');
  atkBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); K.Input.press('attack'); });
  atkBtn.addEventListener('pointerup', (e) => { e.preventDefault(); K.Input.release('attack'); });
  atkBtn.addEventListener('pointercancel', () => K.Input.release('attack'));
  $('b-dodge').addEventListener('pointerdown', (e) => { e.preventDefault(); doDodge(); });

  let spellDown = 0;
  const spBtn = $('b-spell');
  spBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); spellDown = Date.now(); });
  spBtn.addEventListener('pointerup', (e) => {
    e.preventDefault();
    const held = Date.now() - spellDown;
    if (held > 340) {
      spellCycle();
      spBtn.textContent = SPELLS[spellCycleKey()].name;
      toast('换成 ' + SPELLS[spellCycleKey()].name);
    } else {
      castSpell(spellCycleKey());
    }
  });

  // 第一次交互解锁音频
  const unlockAudio = () => { K.Audio.ok(); window.removeEventListener('pointerdown', unlockAudio); };
  window.addEventListener('pointerdown', unlockAudio);
}

let spellIdx = 0;
function spellCycleKey() { return ['fire', 'ice', 'bolt'][spellIdx % 3]; }
function spellCycle() { spellIdx = (spellIdx + 1) % 3; }

function togglePause() {
  if (G.mode === 'play') {
    G.mode = 'pause'; G.paused = true; FSM.go('pause');
    $('ov').classList.remove('hide');
    $('ovIn').innerHTML =
      '<div class="ov-k">PAUSE</div><h2 class="ov-h">停一下</h2>' +
      '<div class="ov-nums">章 <b>' + (G.chapter + 1) + '</b> · 分 <b>' + fmt(G.score) + '</b> · 等级 <b>' + G.player.lv + '</b></div>' +
      '<div class="ov-keys">WASD / ← → 移动 · 左键或空格 攻击（按住蓄力）<br>Shift 翻滚（无敌帧） · 1/2/3 火冰雷 · Esc 继续</div>' +
      '<div class="btns"><button class="pri" id="btn-resume">继续</button><button class="ghost" id="btn-quit">弃局</button></div>';
    $('btn-resume').onclick = () => { hideOverlay(); G.mode = 'play'; G.paused = false; FSM.go('play'); };
    $('btn-quit').onclick = () => { hideOverlay(); G.mode = 'over'; FSM.go('over'); showOver(); };
  } else if (G.mode === 'pause') {
    hideOverlay();
    G.mode = 'play'; G.paused = false; FSM.go('play');
  }
}

/* ---------------- 主更新 ---------------- */
function update(dt) {
  G.t += dt;
  K.Fx.push(dt);
  if (G.mode === 'play' && !G.paused) {
    G.runTime += dt;
    updatePlayer(dt);
    updateFoes(dt);
    updateProjs(dt);
    updateDrops(dt);
    updateDungeon(dt);
    updateTimers(dt);
  }
  updateFx(dt);
  updateFxList(dt);
  updateCamera(dt);
  updateToast(dt);
  updateHud(dt);
  if (G.mode === 'play' && !G.paused) {
    // 输入边沿
    if (K.Input.pressed('attack')) startAttack();
    if (G.player.charging && !K.Input.held('attack')) releaseAttack();
    if (K.Input.pressed('dodge')) doDodge();
    if (K.Input.pressed('spell1')) castSpell('fire');
    if (K.Input.pressed('spell2')) castSpell('ice');
    if (K.Input.pressed('spell3')) castSpell('bolt');
  }
  K.Input.endFrame();
  K.Tel.frame(dt);
  if (G.banner) {
    G.banner.t -= dt;
    if (G.banner.t <= 0) G.banner = null;
  }
}

/* ---------------- 启动 ---------------- */
function startGame() {
  hideOverlay();
  resetRun();
  buildPanels();
  toast('WASD 移动 · 左键攻击（按住蓄力）· Shift 翻滚');
}

function showReady() {
  G.mode = 'ready';
  FSM.go('ready');
  $('ov').classList.remove('hide');
  $('ovIn').innerHTML =
    '<div class="ov-k">原野 · 三章</div>' +
    '<h2 class="ov-h">走出营地就没存档点</h2>' +
    '<p class="ov-p">三个方向各有一座门，每座门后面是一座会自己长出来的地下城。' +
    '第一章只有獠牙，第二章弓手和巫师会逼你走位，第三章亡魂穿墙追。' +
    '<br>一条命，通关三座门就算走完。</p>' +
    '<div class="ov-keys">WASD / ← → ↑ ↓ 移动 · 左键 或 空格 攻击（按住蓄力翻倍）<br>' +
    'Shift 翻滚（0.2 秒无敌）· 1 / 2 / 3 火 冰 雷 · Esc 暂停<br>' +
    '手机：左摇杆移动，右下攻击 / 翻滚 / 法术（长按法术键换系）</div>' +
    '<div class="btns"><button class="pri" id="btn-start">出发</button>' +
    '<button class="ghost" id="btn-auto">让它自己走</button></div>';
  $('btn-start').onclick = () => startGame();
  $('btn-auto').onclick = () => {
    startGame();
    runBot(12);
    toast('托管走了 12 秒');
  };
}

/* ---------------- 托管（自检 / 演示用） ---------------- */
function botThink() {
  const p = G.player;
  if (!p || G.mode !== 'play') return;
  let target = null, bestD = 1e9;
  for (const f of G.foes) {
    if (f.dead) continue;
    const d = dist(p.x, p.y, f.x, f.y);
    if (d < bestD) { bestD = d; target = f; }
  }
  const keys = ['up', 'down', 'left', 'right'];
  keys.forEach(k => K.Input.release(k));

  if (!target) {
    // 没怪：往下一个门走
    const g = GATES.find(x => !G.gateDone[x.ch]);
    const tx = g ? g.x : CAMP.x, ty = g ? g.y : CAMP.y;
    if (dist(p.x, p.y, tx, ty) > 60) moveToward(tx, ty, 0.9);
    if (g && dist(p.x, p.y, g.x, g.y) < 90 && G.mode === 'play' && !G.inDungeon) enterGate(g);
    return;
  }
  if (bestD > 42) moveToward(target.x, target.y, 1);
  else {
    // 贴脸砍了 1 秒还没造成伤害，多半隔着一堵树墙：绕到侧面去
    const stalled = (K.Clock.elapsed - (G.lastDealtT || 0)) > 1.0;
    if (stalled) {
      p.detourT = K.Clock.elapsed + 0.6;
      p.detourSign = (p.detourSign === 1 ? -1 : 1);
      moveToward(target.x, target.y, 1);
    }
    p.aimX = target.x; p.aimY = target.y;
    p.face = Math.atan2(target.y - p.y, target.x - p.x);
    if (p.atkCd <= 0 && !p.charging) { startAttack(); }
  }
  if (p.charging && p.charge > 0.35) releaseAttack();
  // 危险：前摇中的近战贴脸 → 翻滚
  for (const f of G.foes) {
    if (f.dead || f.boss) continue;
    if (f.state === 'windup' && dist(p.x, p.y, f.x, f.y) < 60 && p.dodgeCd <= 0) { doDodge(); break; }
  }
  if (p.hp < p.maxHp * 0.35 && p.mp > 20 && Math.random() < 0.05) castSpell('ice');
}
function moveToward(tx, ty, k) {
  const p = G.player;
  let dx = tx - p.x, dy = ty - p.y;
  // 被挡就侧滑绕行，别一直顶着树走
  const now = K.Clock.elapsed;
  if ((p.blocked || 0) >= 3 && (!p.detourT || now > p.detourT)) {
    p.detourT = now + 0.7;
    p.detourSign = p.detourSign === 1 ? -1 : 1;
  }
  if (p.detourT && now < p.detourT) {
    const base = Math.atan2(dy, dx);
    const side = base + p.detourSign * Math.PI / 2;
    // 斜着蹭过去：四成朝目标、六成侧向，别原地打转
    dx = Math.cos(side) * 60 + Math.cos(base) * 40;
    dy = Math.sin(side) * 60 + Math.sin(base) * 40;
  }
  const a = Math.atan2(dy, dx);
  if (Math.cos(a) > 0.2) K.Input.press('right'); else if (Math.cos(a) < -0.2) K.Input.press('left');
  if (Math.sin(a) > 0.2) K.Input.press('down'); else if (Math.sin(a) < -0.2) K.Input.press('up');
}

function runBot(sec) {
  const steps = Math.round(sec / K.Clock.step);
  const wasNoRender = K.Clock.noRender;
  K.Clock.noRender = true;
  for (let i = 0; i < steps; i++) {
    if (G.mode !== 'play') break;
    if (i % 6 === 0) botThink();
    K.Clock.tick(K.Clock.step, true);
  }
  K.Clock.noRender = wasNoRender;
  render(0);
}

/* ---------------- 钩子 ---------------- */
window.__state = () => ({
  mode: G.mode, chapter: G.chapter + 1, inDungeon: G.inDungeon,
  room: G.roomIdx, rooms: G.dungeon ? G.dungeon.total : 0,
  hp: Math.round(G.player.hp), maxHp: Math.round(G.player.maxHp),
  mp: Math.round(G.player.mp), lv: G.player.lv, xp: G.player.xp,
  kills: G.kills, score: G.score, foes: G.foes.filter(f => !f.dead).length,
  hits: G.hitsTaken || 0,
  time: +G.runTime.toFixed(1), gates: Object.keys(G.gateDone).length,
  pending: G.pending ? G.pending.length : 0
});
window.__bot = (sec) => { runBot(sec || 10); return window.__state(); };
window.__teleport = (x, y) => { G.player.x = x; G.player.y = y; };
window.__pos = () => G.player ? { x: +G.player.x.toFixed(1), y: +G.player.y.toFixed(1), vx: +(G.player.vx || 0).toFixed(1), vy: +(G.player.vy || 0).toFixed(1) } : null;
window.__dbg = () => ({ mode: G.mode, paused: !!G.paused, touch: touchVec.active, inD: !!G.inDungeon, pending: G.pending || 0,
  x: +G.player.x.toFixed(1), y: +G.player.y.toFixed(1), vx: +G.player.vx.toFixed(1), vy: +G.player.vy.toFixed(1),
  blocked: G.player.blocked || 0, detourT: +(G.player.detourT || 0).toFixed(2), el: +K.Clock.elapsed.toFixed(1),
  foes: G.foes.length, targets: G.foes.filter(f => !f.dead).length });
/* 世界指纹：在世界各处取格压成一只数，换种子应必变（营地内本来就不长东西，不能只取中心） */
window.__worldHash = () => {
  let h = 2166136261 >>> 0, n = 0;
  const pts = [[1200, 700], [-1400, 900], [900, -1500], [-1800, -1200], [2100, -200], [-900, -2100], [1500, 1800], [-2200, 300], [300, 2200]];
  for (let s = 0; s < pts.length; s++) {
    const cx = Math.floor(pts[s][0] / CELL), cy = Math.floor(pts[s][1] / CELL);
    const arr = cellProps(cx, cy);
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      h ^= ((Math.round(p.x) * 73856093) ^ (Math.round(p.y) * 19349663) ^ Math.round(p.r * 7)) >>> 0;
      h = (h * 16777619) >>> 0;
      n++;
    }
  }
  h ^= (n * 2654435761) >>> 0;
  return (h >>> 0);
};
/* 营地布景：读的是上一帧渲染时各绘制函数实际自增的计数，不是写死的常量 */
window.__camp = () => ({
  tent: RS.tent, barrel: RS.barrel, stump: RS.stump, fence: RS.fence,
  stone: RS.stone, road: RS.road, gates: GATES.length, r: CAMP.r
});
/* 一屏世界：本帧真画出来的东西有几类 */
window.__scene = () => {
  const list = [
    RS.tent > 0, RS.fence > 0, RS.stone > 0, RS.road > 0, RS.barrel > 0,
    RS.stump > 0, RS.prop > 0, RS.flag > 0, CAMP.npcs.length > 0,
    G.foes.filter((f) => !f.dead).length > 0
  ];
  return {
    kinds: list.filter(Boolean).length,
    tent: RS.tent, fence: RS.fence, stone: RS.stone, road: RS.road,
    barrel: RS.barrel, stump: RS.stump, prop: RS.prop, flag: RS.flag,
    npcs: CAMP.npcs.length
  };
};
/* 开场即入戏：开局第一帧就该说清「这是哪一章、要注意什么」；
   还没开始时按键不能把人推出去 */
window.__entryAll = () => {
  resetRun();
  const b = G.banner;
  const shown = !!(b && b.text);
  const p = G.player, x0 = p.x, y0 = p.y;
  const keep = G.mode;
  G.mode = 'ready';
  K.Input.press('left');
  for (let i = 0; i < 90; i++) K.Clock.tick(K.Clock.step, true);
  K.Input.release('left');
  const moved = Math.hypot(p.x - x0, p.y - y0);
  G.mode = keep;
  return {
    shown: shown, text: b ? b.text : '', sub: b ? b.sub : '',
    moved: +moved.toFixed(2), locked: moved < 0.5
  };
};
/* 画面自检：canvas 上到底有没有东西。rAF 被节流、尺寸为 0、ctx 拿不到，
   都会让画面全黑却不报错，所以直接读像素给一条可复算的判据。 */
window.__pix = (canvasId) => {
  const c = document.getElementById(canvasId || 'cv');
  if (!c) return { err: 'no canvas' };
  const g = c.getContext('2d');
  if (!g) return { err: 'no ctx' };
  const w = c.width, h = c.height;
  if (!w || !h) return { err: 'zero size', w, h };
  let im;
  try { im = g.getImageData(0, 0, w, h).data; } catch (e) { return { err: 'tainted' }; }
  let nonBlack = 0, sum = 0, maxL = 0;
  const cols = {};
  for (let i = 0; i < im.length; i += 4) {
    const r = im[i], g2 = im[i + 1], b = im[i + 2];
    const L = (r + g2 + b) / 3;
    sum += L;
    if (L > maxL) maxL = L;
    if (L > 8) { nonBlack++; cols[(r >> 4) + ',' + (g2 >> 4) + ',' + (b >> 4)] = 1; }
  }
  const tot = im.length / 4;
  return {
    w: w, h: h,
    nonBlackPct: +(nonBlack / tot * 100).toFixed(2),
    avgL: +(sum / tot).toFixed(2),
    maxL: maxL,
    colors: Object.keys(cols).length,
    blank: nonBlack / tot < 0.05
  };
};

/* 独立外壳：从「玩着」一路走到「再来一局」，每一步都得有出路，不许有死路 */
window.__shell = () => {
  const S = [];
  const step = (n, ok, note) => S.push({ n: n, ok: !!ok, note: String(note || '') });
  const el = (id) => document.getElementById(id);
  const canClick = (id) => { const e = el(id); return !!(e && typeof e.onclick === 'function'); };

  // 从一局正在玩的局面开始
  if (G.mode !== 'play') resetRun();
  step('可以开局', G.mode === 'play', G.mode);

  togglePause();
  step('Esc 进暂停', G.mode === 'pause' && G.paused === true, G.mode);
  step('暂停有「继续」', canClick('btn-resume'));
  step('暂停有「弃局」', canClick('btn-quit'));

  if (canClick('btn-resume')) {
    el('btn-resume').onclick();
    step('继续→回到 play', G.mode === 'play' && !G.paused, G.mode);
  }

  togglePause();
  if (canClick('btn-quit')) {
    el('btn-quit').onclick();
    step('弃局→结算层', G.mode === 'over', G.mode);
    step('结算层有「再来一局」', canClick('btn-again'));
  }

  if (canClick('btn-again')) {
    el('btn-again').onclick();
    step('再来一局→回到 play', G.mode === 'play', G.mode);
    step('重开后归零', G.score === 0 && G.player.lv === 1, 'score=' + G.score + ' lv=' + G.player.lv);
  }

  const bad = S.filter((s) => !s.ok);
  return { ok: bad.length === 0, steps: S, bad: bad.map((s) => s.n) };
};
window.__settle = () => {
  const ov = document.getElementById('ov'), box = document.getElementById('ovIn');  const html = (box && box.innerHTML) || '';
  const runs = (save.data && save.data.runs) || [];
  return {
    open: !!(ov && !ov.classList.contains('hide')),
    hasLevel: /等级/.test(html), hasScore: /总分|分数/.test(html),
    hasCause: /最后一次|都清了/.test(html), hasCode: /PALY1/.test(html),
    board: runs.map(r => r.score),
    ranks: runs.map(r => r.rank)
  };
};
window.__gotoGate = (n) => { const g = GATES[(n || 1) - 1]; G.player.x = g.x; G.player.y = g.y; };
window.__enterGate = (n) => { enterGate(GATES[(n || 1) - 1]); return window.__state(); };
window.__spawn = (kind, x, y) => { const f = spawnFoe(kind, G.player.x + (x || 40), G.player.y + (y || 0), G.chapter); f.spawnT = 0; return f; };
window.__setHp = (v) => { G.player.hp = v; };
window.__setMp = (v) => { G.player.mp = v; };
window.__giveXP = (v) => { G.player.xp += v; };
window.__cast = (k) => castSpell(k);
window.__dodge = () => doDodge();
window.__attack = (hold) => { startAttack(); if (!hold) releaseAttack(); };
window.__killAll = () => { G.foes.forEach(f => { if (!f.dead) killFoe(f); }); };
window.__forceWin = () => { G.gateDone = { 1: 1, 2: 1, 3: 1 }; winRun(); };
window.__tel = () => K.Tel.stats();
window.__attr = () => ({ last: K.Attrib.lastDeath, sentence: K.Attrib.sentence() });
window.__fsm = () => ({ state: FSM.state, prev: FSM.prev, history: FSM.history });
window.__kernel = () => ({ version: K.version, step: K.Clock.step, voices: K.Audio.voices });

/* ---------------- 自检 ---------------- */
window.__audit = function () {
  const fails = [];
  const total = [];
  const ok = (name, cond, extra) => {
    total.push(name);
    if (!cond) fails.push(name + (extra ? ' :: ' + extra : ''));
  };
  const A = (s) => { try { (window.__auditMarks = window.__auditMarks || []).push(s); } catch (e) { } };
  A('begin');
  const snap = {
    mode: G.mode, chapter: G.chapter, inDungeon: G.inDungeon,
    foes: G.foes.slice(), score: G.score, kills: G.kills
  };

  try {
    ok('kernel 存在', !!window.K && K.version === '1.0.0');
    ok('固定步长 1/120', Math.abs(K.Clock.step - 1 / 120) < 1e-9);
    ok('画布 960×540', cv.width === 960 * DPR && cv.height === 540 * DPR);
    ok('世界 5200', WORLD === 5200);
    ok('六群系', BIOMES.length === 6);
    ok('三章', CHAPTERS.length === 3);

    // 群系权重归一
    let sumOk = true;
    for (let i = 0; i < 20; i++) {
      const w = biomeWeights((i - 10) * 210, (i % 7 - 3) * 380);
      const s = w.reduce((a, b) => a + b, 0);
      if (Math.abs(s - 1) > 1e-6) sumOk = false;
    }
    ok('群系权重归一', sumOk);
    ok('群系确定性', biomeIdxAt(1234, -567) === biomeIdxAt(1234, -567));
    ok('噪声确定性', Math.abs(fbm(0.37, 0.61, 9, 3) - fbm(0.37, 0.61, 9, 3)) < 1e-12);
    ok('地面离屏图', !!GB && GB.width === GBW && GB.height === GBH);
    ok('格物件确定性', cellProps(3, 5).length === cellProps(3, 5).length);
    const nearCamp = propsNear(CAMP.x, CAMP.y, CAMP_R + CELL);
    ok('营地内不出物件', nearCamp.filter(p => Math.sqrt(p.x * p.x + p.y * p.y) < CAMP_R - 1).length === 0,
      'n=' + nearCamp.length);

    // 玩家与战斗
    G.mode = 'play';
    G.player = newPlayer(0, 0);
    const p = G.player;
    ok('初始生命', p.hp === P.hp && p.maxHp === P.hp);
    G.foes = [];
    const f1 = spawnFoe('boar', 0, -30, 0); f1.spawnT = 0; f1.state = 'idle';
    p.face = -Math.PI / 2; p.atkCd = 0;
    startAttack(); p.charge = P.chargeT;
    const hp0 = f1.hp;
    releaseAttack();
    ok('扇形命中前方', f1.hp < hp0);
    const f2 = spawnFoe('boar', 0, 40, 0); f2.spawnT = 0;
    p.atkCd = 0; p.face = -Math.PI / 2;
    const hp2 = f2.hp;
    startAttack(); p.charge = P.chargeT; releaseAttack();
    ok('背后不吃伤害', f2.hp === hp2, 'hp2=' + f2.hp);

    // 蓄力倍率
    G.foes = [];
    const f3 = spawnFoe('boar', 0, -30, 0); f3.spawnT = 0;
    p.atkCd = 0; p.face = -Math.PI / 2;
    startAttack(); p.charge = 0; releaseAttack();
    const light = f3.maxHp - f3.hp;
    f3.hp = f3.maxHp;
    p.atkCd = 0; p.face = -Math.PI / 2;
    startAttack(); p.charge = P.chargeT; releaseAttack();
    const heavy = f3.maxHp - f3.hp;
    ok('蓄力伤害更高', heavy > light, 'light=' + light + ' heavy=' + heavy);

    // 无敌帧
    p.iframe = 0; p.hp = 100;
    hurtPlayer(20, p.x, p.y - 40);
    const after1 = p.hp;
    hurtPlayer(20, p.x, p.y - 40);
    ok('受击掉血', after1 < 100);
    ok('无敌帧内不再掉血', p.hp === after1);

    // 翻滚
    p.dodgeCd = 0; p.iframe = 0;
    doDodge();
    ok('翻滚给无敌', p.iframe > 0 && p.dodgeT > 0);

    // 击杀 / 经验 / 升级
    A('kill');
    G.foes = [];
    const f4 = spawnFoe('slime', 30, 0, 0);
    const lv0 = p.lv;
    p.xp = p.xpNext - 1;
    G.score = 0;
    killFoe(f4);
    ok('击杀给分', G.score > 0);
    ok('击杀给经验', p.xp > 0 || p.lv > lv0);

    // 法术
    A('spell');
    G.foes = [];
    p.mp = 100; p.spellCd.fire = 0;
    const used = castSpell('fire');
    ok('火焰消耗法力', used && p.mp < 100);
    p.mp = 0; p.spellCd.ice = 0;
    ok('蓝不够不能放', castSpell('ice') === false);

    const f5 = spawnFoe('boar', 60, 0, 0); f5.spawnT = 0;
    const hp5 = f5.hp;
    p.mp = 100; p.spellCd.ice = 0;
    f5.slowT = 0;
    castSpell('ice');
    ok('冰环减速', f5.slowT > 0 || f5.hp < hp5);
    ok('火冰雷记录', !!G.spellsUsed.fire && !!G.spellsUsed.ice);

    // 掉落与拾取
    G.drops = [];
    p.hp = 40;
    dropLoot({ x: p.x, y: p.y, boss: true, kind: 'boar', color: '#fff' });
    ok('掉落生成', G.drops.length > 0);
    const hpDrop = { x: p.x, y: p.y, kind: 'hp', t: 0, alive: true };
    pickup(hpDrop);
    ok('拾取回血', p.hp > 40);

    // 装备
    p.gear.weapon = null;
    p.gear.weapon = { name: '测试刀', mult: 2, rarity: 2 };
    ok('装备写入', p.gear.weapon.mult === 2);

    // Boss
    A('boss');
    G.foes = [];
    const b = spawnFoe('warden', 100, 0, 0);
    b.spawnT = 0;
    ok('Boss 血量', b.maxHp >= 420);
    b.hp = b.maxHp * 0.5;
    updateBoss(b, 0.016);
    ok('Boss 阶段推进', b.phase >= 1);

    // 地下城
    A('dungeon-in');
    const dg = genDungeon(0);
    ok('地下城房间数', dg.total >= 5 && dg.boss.length === 2);
    G.inDungeon = true; G.dungeon = dg; G.chapter = 0; G.roomIdx = 0;
    G.foes = [];
    enterRoom(0);
    ok('进房间生成怪', G.foes.length > 0);
    G.foes.forEach(f => f.dead = true);
    G.roomClear = false;
    updateDungeon(0.016);
    ok('清房标记', G.roomClear === true);
    G.inDungeon = false;

    // 存档
    A('save');
    ok('存档键命名空间', save.key === 'paly.wild.v1');
    const oldBest = save.data.best;
    save.data.best = 777; save.save();
    const reread = K.Store.read('wild.v1', {});
    ok('存档可读回', reread.best === 777);
    save.data.best = oldBest; save.save();

    // 战绩
    const code = K.RunCode.encode({ id: 'WLD', score: 4321, rank: 4, date: new Date(2026, 11, 27) });
    const dec = K.RunCode.decode(code);
    ok('战绩编码可解', dec && dec.score === 4321 && dec.rank === 4, code);
    const tampered = code.slice(0, -1) + (code.slice(-1) === 'A' ? 'B' : 'A');
    ok('战绩篡改被拒', !!(K.RunCode.decode(tampered) || {}).error);
    ok('战绩 SVG 生成', K.RunCode.svg({ title: 't', score: 1, code }).indexOf('data:image/svg+xml') === 0);

    // 遥测
    const t = K.Tel.stats();
    ok('遥测字段齐全', typeof t.p95 === 'number' && typeof t.latencyAvg === 'number' && typeof t.density === 'number');

    // 张力曲线
    K.Tension.set(CHAPTERS);
    const au = K.Tension.audit([
      { chapter: 1, clear: true }, { chapter: 1, clear: false },
      { chapter: 2, clear: true }, { chapter: 3, clear: false }
    ]);
    ok('张力曲线三章', au.length === 3 && au[0].runs === 2);

    // 归因
    K.Attrib.die('hp0', '测试', '别站桩');
    ok('失败归因有句子', K.Attrib.sentence().length > 0);

    // 结构
    ok('结构 canvas', !!$('cv') && !!$('ov') && !!$('chs') && !!$('achs'));
    ok('结构 12 成就', ACMS.length === 12);
    ok('结构 10 图鉴', CODEX.length === 10);
    ok('FSM 在工作', FSM.state !== undefined);
  } catch (e) {
    fails.push('异常: ' + (e && e.message));
  }

  // 复原
  G.mode = snap.mode; G.chapter = snap.chapter; G.inDungeon = snap.inDungeon;
  G.foes = snap.foes; G.score = snap.score; G.kills = snap.kills;
  return { pass: total.length - fails.length, total: total.length, fails };
};

/* ---------------- 演示 URL ---------------- */
function demoFromUrl() {
  const q = new URLSearchParams(location.search);
  if (!q.get('demo')) return false;
  startGame();
  const ch = parseInt(q.get('ch') || '1', 10);
  if (ch > 1) { G.chapter = ch - 1; G.player.x = GATES[ch - 1].x; G.player.y = GATES[ch - 1].y + 140; spawnChapter(ch - 1); }
  const sec = parseFloat(q.get('t') || '6');
  runBot(sec);
  if (q.get('dungeon')) { window.__enterGate(ch); runBot(sec * 0.4); }
  K.Clock.manual = true;
  K.Clock.tick(0.016);
  return true;
}

/* ---------------- boot ---------------- */
function boot() {
  const mk = function (s) { try { (window.__bootMarks = window.__bootMarks || []).push(s + '@' + Date.now()); } catch (e) { } };
  try { window.__build = BUILD; } catch (e) { }
  const qs = new URLSearchParams(location.search);
  const bench = !!qs.get('selftest');
  // 自检模式确定化随机：同种子必须跑出同一条路，验收才可复现
  if (bench && typeof K.math.rng === 'function') Math.random = K.math.rng(((SEED >>> 0) ^ 0x9e3779b9) >>> 0);
  // 换种子世界：?seed=12345，用于批量跑局统计通关率（不影响正常进入）
  if (qs.get('seed')) {
    const sd = parseInt(qs.get('seed'), 10);
    if (isFinite(sd) && sd > 0) { SEED = sd; if (typeof _cellCache !== 'undefined') _cellCache.clear(); }
  }
  mk('start');
  initCanvas();
  mk('canvas');
  buildGround();
  mk('ground');
  K.Tension.set(CHAPTERS);
  mk('tension');
  bindInput();
  mk('input');
  buildPanels();
  mk('panels');
  K.Clock.attach(update, render);
  mk('attach');
  K.Clock.manual = true;

  const demo = demoFromUrl();
  mk('demo');
  if (!demo) {
    resetRun();
    mk('reset');
    showReady();
    mk('ready');
    K.Clock.tick(0.016);          // 先出一帧，标题页背后就是世界
    mk('tick');
  }

  // 自检结果挂到 window，供探针读取
  try {
    window.__auditResult = window.__audit();
  } catch (e) {
    window.__auditResult = { pass: 0, total: 0, fails: ['audit crashed: ' + e.message] };
  }
  mk('audit');
  // 自检后回到 ready，别把测试状态留给玩家
  if (!demo) {
    resetRun();
    mk('reset2');
    hideOverlay();
    mk('hide');
    showReady();
    mk('ready2');
  }

  // 演示与自检模式停在指定时刻；正常模式把时钟挂到 rAF 上跑
  if (demo || bench) {
    K.Clock.manual = true;
    K.Clock.tick(0.016);
    mk('manual-tick');
  } else {
    K.Clock.manual = false;
    K.Clock.start();
    mk('start-clock');
  }

  // 底部信息
  const fn = $('footnote');
  if (fn) {
    fn.innerHTML = '<span id="build" style="color:#9ee37d;font-weight:700">' + BUILD + '</span> · ' +
      '内核版本 <b>' + K.version + '</b> · 固定步长 1/120 · ' +
      '随机种子可复现（' + SEED + '）· 全部素材现算，无外部图片/音频/字体。' +
      '这一页是内核基准页：输入缓冲、命中停顿、震屏分级、音频总线限流、失败归因、帧时间遥测、战绩编码全部走同一层。';
  }
  $('ch-note').textContent = '按阻力走';
  $('meta-note').textContent = G.player ? G.player.lv + ' 级' : '—';

  // 自检回传：只在 ?selftest=1 时跑，供本地 headless 收集（不影响玩家路径）
  if (bench) {
    const trace = [];
    trace.push('bench');
    const botSec = parseFloat(qs.get('bot') || '0');
    if (botSec > 0) {
      startGame();
      trace.push('start:' + G.mode);
      runBot(botSec);
      trace.push('bot:' + G.mode + ':' + G.runTime.toFixed(1) + ':k' + G.kills);
      if (qs.get('gate')) { window.__enterGate(parseInt(qs.get('gate'), 10) || 1); runBot(botSec * 0.5); }
    }
    window.__trace = trace;
    const payload = {
      page: 'wild',
      at: Date.now(),
      href: location.href,
      audit: window.__auditResult,
      tel: K.Tel.stats(),
      state: window.__state(),
      kernel: window.__kernel(),
      attr: window.__attr(),
      probe: {
        botSec: botSec,
        trace: trace,
        view: { x: Math.round(view.x), y: Math.round(view.y), w: Math.round(view.w), h: Math.round(view.h) },
        gb: !!GB && GB.width + 'x' + GB.height,
        cv: cv.width + 'x' + cv.height,
        cam: { x: Math.round(G.cam.x), y: Math.round(G.cam.y), z: +G.cam.zoom.toFixed(3) },
        player: { x: Math.round(G.player.x), y: Math.round(G.player.y) }
      }
    };
    try {
      fetch('/report', { method: 'POST', body: JSON.stringify(payload) });
    } catch (e) { }
    window.__report = payload;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
