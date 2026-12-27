/* ===== 原野 · 地下城 / HUD / 结算 / 存档 ================================== */

const save = K.Store.open('wild.v1', {
  version: 2,
  default: { ach: {}, codex: {}, best: 0, clears: 0, gateDone: {}, runs: [], sound: true },
  migrate: {
    1: (d) => { d.ach = d.ach || {}; d.codex = d.codex || {}; d.runs = d.runs || []; return d; }
  }
});

G.gateDone = {};   // 本局三座门的状态，跨局不继承
G.ach = save.data.ach || {};
G.seenCodex = save.data.codex || {};

/* ---------------- 成就 / 图鉴 ---------------- */
function unlock(id) {
  if (G.ach[id]) return;
  G.ach[id] = 1;
  save.data.ach = G.ach;
  save.save();
  const a = ACMS.find(x => x.id === id);
  toast('成就 · ' + (a ? a.name : id));
  K.Audio.chord([523, 659, 784, 1046], 0.4, 0.07);
  K.Tel.event(1);
  renderAchs();
}
function addCodex(id) {
  if (G.seenCodex[id]) return;
  G.seenCodex[id] = 1;
  save.data.codex = G.seenCodex;
  save.save();
  const c = CODEX.find(x => x.id === id);
  if (c) toast('图鉴 · ' + c.name);
  renderAchs();
}

/* ---------------- 地下城 ---------------- */
const ROOM = { w: 820, h: 440 };

function enterGate(gate, silent) {
  const ci = gate.ch - 1;
  if (!silent) {
    G.dungeon = genDungeon(ci);
    G.inDungeon = true;
    G.roomIdx = 0;
    G.chapter = ci;
    G.player.x = -ROOM.w / 2 + 80;
    G.player.y = 0;
    G.player.vx = G.player.vy = 0;
    G.foes = [];
    G.projs = [];
    enterRoom(0);
    showBanner(GATES[ci].name, '第 ' + (G.roomIdx + 1) + ' / ' + G.dungeon.total + ' 间', 2);
    K.Audio.tone(180, 0.6, { type: 'sine', to: 90, vol: 0.18 });
  }
}

function enterRoom(i) {
  G.roomIdx = i;
  G.roomClear = false;
  G.projs = [];
  const d = G.dungeon;
  const isBoss = (i === d.total - 1);
  const n = isBoss ? 0 : 2 + Math.floor(i / 2) + (Math.random() < 0.4 ? 1 : 0);
  const ch = CHAPTERS[G.chapter];
  const r = rngOf(d.seed + i * 97);
  for (let k = 0; k < n; k++) {
    const kind = pickWeighted(ch.foes, r());
    const a = r() * TAU;
    const rr = 90 + r() * 160;
    const f = spawnFoe(kind, Math.cos(a) * rr, Math.sin(a) * rr, G.chapter);
    f.spawnT = 0.45;
    f.state = 'chase';
  }
  if (isBoss) {
    const b = spawnFoe(ch.boss, 120, 0, G.chapter);
    b.spawnT = 1.0;
    addCodex(ch.boss);
    showBanner(BOSSES[ch.boss].name, '守关', 2.2);
    K.Audio.tone(96, 1.1, { type: 'sawtooth', to: 48, vol: 0.3 });
  }
}

function updateDungeon(dt) {
  if (!G.inDungeon) return;
  const p = G.player;
  // 房间墙碰撞
  const hw = ROOM.w / 2 - 20, hh = ROOM.h / 2 - 20;
  if (p.x < -hw) { p.x = -hw; p.vx = 0; }
  if (p.x > hw) { p.x = hw; p.vx = 0; }
  if (p.y < -hh) { p.y = -hh; p.vy = 0; }
  if (p.y > hh) { p.y = hh; p.vy = 0; }

  const alive = G.foes.filter(f => !f.dead);
  if (alive.length === 0 && !G.roomClear) {
    G.roomClear = true;
    G.roomT = 0;
    K.Audio.chord([392, 523], 0.3, 0.08);
  }
  if (G.roomClear) {
    G.roomT += dt;
    if (G.roomT > 0.9) {
      if (G.roomIdx >= G.dungeon.total - 1) {
        // 清完 Boss 房
        G.inDungeon = false;
        G.gateDone[G.chapter + 1] = 1;
        save.data.gateDone = G.gateDone;
        save.save();
        G.player.x = GATES[G.chapter].x;
        G.player.y = GATES[G.chapter].y + 120;
        G.foes = [];
        addCodex('ground');
        if (G.chapter === 0) unlock('dungeon_1');
        G.banner = { text: '通道清空', sub: '回到地面', t: 2.4, max: 2.4 };
        K.Fx.flashScreen(0.4, '158,227,125');
        if (Object.keys(G.gateDone).length >= 3) winRun();
      } else {
        enterRoom(G.roomIdx + 1);
        G.banner = { text: '第 ' + (G.roomIdx + 1) + ' 间', sub: '门在身后合上', t: 1.8, max: 1.8 };
      }
    }
  }
}

function onBossDown(idx) {
  setTimeoutLike(1.2, () => {
    if (G.inDungeon) G.roomClear = false;
  });
}
const _timers = [];
function setTimeoutLike(sec, fn) { _timers.push({ t: sec, fn }); }
function updateTimers(dt) {
  for (let i = _timers.length - 1; i >= 0; i--) {
    _timers[i].t -= dt;
    if (_timers[i].t <= 0) { const f = _timers[i].fn; _timers.splice(i, 1); f(); }
  }
}

function drawDungeon(ctx) {
  const hw = ROOM.w / 2, hh = ROOM.h / 2;
  // 地板
  ctx.fillStyle = '#12160f';
  ctx.fillRect(-hw - 40, -hh - 40, ROOM.w + 80, ROOM.h + 80);
  ctx.fillStyle = '#1a2018';
  ctx.fillRect(-hw, -hh, ROOM.w, ROOM.h);
  // 砖缝
  ctx.strokeStyle = 'rgba(0,0,0,.28)';
  ctx.lineWidth = 1;
  for (let x = -hw; x < hw; x += 56) {
    ctx.beginPath(); ctx.moveTo(x, -hh); ctx.lineTo(x, hh); ctx.stroke();
  }
  for (let y = -hh; y < hh; y += 56) {
    ctx.beginPath(); ctx.moveTo(-hw, y); ctx.lineTo(hw, y); ctx.stroke();
  }
  // 墙
  ctx.fillStyle = '#0a0d09';
  ctx.fillRect(-hw - 40, -hh - 40, ROOM.w + 80, 40);
  ctx.fillRect(-hw - 40, hh, ROOM.w + 80, 40);
  ctx.fillRect(-hw - 40, -hh - 40, 40, ROOM.h + 80);
  ctx.fillRect(hw, -hh - 40, 40, ROOM.h + 80);
  // 火把
  for (let i = 0; i < 4; i++) {
    const tx = -hw + 120 + i * (ROOM.w - 240) / 3;
    const fl = 0.7 + Math.sin(G.t * 7 + i) * 0.3;
    const g = ctx.createRadialGradient(tx, -hh + 14, 2, tx, -hh + 14, 90 * fl);
    g.addColorStop(0, 'rgba(255,170,80,.22)');
    g.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(tx, -hh + 14, 90 * fl, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(tx, -hh + 14, 3.2, 0, TAU); ctx.fill();
  }
  // 出门提示
  if (G.roomClear) {
    ctx.fillStyle = 'rgba(158,227,125,' + (0.35 + Math.sin(G.t * 6) * 0.2) + ')';
    ctx.font = '13px ui-monospace,Menlo,monospace';
    ctx.textAlign = 'center';
    ctx.fillText('门开了', 0, -hh + 66);
    ctx.textAlign = 'left';
  }
  drawFoes(ctx);
  drawProjs(ctx);
  drawPlayer(ctx);
  drawFx(ctx);
  drawDrops(ctx);
  drawNums(ctx);
  const vg = ctx.createRadialGradient(0, 0, ROOM.h * 0.3, 0, 0, ROOM.h * 0.82);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(-W, -H, W * 2, H * 2);
}

/* ---------------- HUD ---------------- */
let hudAcc = 0;
function updateHud(dt) {
  const p = G.player;
  if (!p) return;
  hudAcc += dt;
  if (hudAcc < 0.08) return;
  hudAcc = 0;
  $('s-hp').textContent = Math.ceil(p.hp) + '/' + Math.round(p.maxHp);
  $('s-mp').textContent = Math.floor(p.mp) + '/' + Math.round(p.maxMp);
  $('s-lv').textContent = p.lv;
  $('s-ch').textContent = (G.chapter + 1) + (G.inDungeon ? '·井' : '');
  $('s-kill').textContent = G.kills;
  $('s-score').textContent = fmt(G.score);
  $('t-hp').style.width = clamp01(p.hp / p.maxHp) * 100 + '%';
  $('t-mp').style.width = clamp01(p.mp / p.maxMp) * 100 + '%';
  $('t-xp').style.width = clamp01(p.xp / p.xpNext) * 100 + '%';
  $('f-zone').textContent = G.inDungeon
    ? GATES[G.chapter].name + ' · 第' + (G.roomIdx + 1) + '/' + G.dungeon.total + ' 间'
    : (dist(p.x, p.y, CAMP.x, CAMP.y) < CAMP_R ? '营地' : BIOMES[biomeIdxAt(p.x, p.y)].name);
  const st = K.Tel.stats();
  $('f-fps').textContent = st.fps + ' fps · p95 ' + st.p95 + 'ms';
  $('f-tel').textContent = '延迟 ' + (st.latencyN ? st.latencyAvg.toFixed(0) + 'ms' : '—') + ' · 事件 ' + st.density + '/10s';
}

let toastT = 0;
function toast(msg, sec) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  toastT = sec || 2.2;
}
function updateToast(dt) {
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) $('toast').classList.remove('on');
  }
}

/* ---------------- 面板 ---------------- */
function buildPanels() {
  const chs = $('chs');
  chs.innerHTML = '';
  CHAPTERS.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = 'chc';
    const done = G.gateDone[i + 1] ? '已清' : '未清';
    d.innerHTML = '<b style="color:' + c.color + '">' + c.name + '</b>' +
      '<span>' + c.count + ' 只 · 守关 ' + BOSSES[c.boss].name + ' · ' + done + '</span>' +
      '<i>' + c.sub + '</i>';
    chs.appendChild(d);
  });
  renderAchs();
  renderMeta();
  renderBoard();
}

function renderAchs() {
  const box = $('achs');
  box.innerHTML = '';
  let on = 0;
  ACMS.forEach((a) => {
    const got = !!G.ach[a.id];
    if (got) on++;
    const d = document.createElement('div');
    d.className = 'ach' + (got ? ' on' : '');
    d.innerHTML = '<u>' + (got ? '✓' : '·') + '</u><span>' + a.name + '<br><span style="font-size:10px;opacity:.7">' + a.note + '</span></span>';
    box.appendChild(d);
  });
  $('ach-note').textContent = on + ' / ' + ACMS.length;
}

function renderMeta() {
  const p = G.player;
  if (!p) return;
  const gear = [
    p.gear.weapon ? p.gear.weapon.name : '无刀',
    p.gear.armor ? p.gear.armor.name : '无甲',
    p.gear.relic ? p.gear.relic.name : '无遗物'
  ].join(' · ');
  $('meta-note').textContent = p.lv + ' 级';
  $('meta').innerHTML = '装备：' + gear +
    '<br>攻击 ' + Math.round(P.atkDmg + p.lv * P.lvDmg) + ' · 生命 ' + Math.round(p.maxHp) +
    ' · 法力 ' + Math.round(p.maxMp) +
    '<br>档案：击杀 ' + G.kills + ' · 挨打 ' + G.hitsTaken + ' 次 · 翻滚 ' + G.dodgeUsed + ' 次';
}

function renderBoard() {
  const runs = (save.data.runs || []).slice(0, 5);
  const box = $('board');
  if (!runs.length) { box.innerHTML = '还没有记录。第一局会写在这里。'; return; }
  box.innerHTML = runs.map((r, i) =>
    '<div style="display:flex;justify-content:space-between;gap:8px">' +
    '<span>' + (i + 1) + '. ' + (r.rank || 'F') + ' · ' + fmt(r.score) + '</span>' +
    '<span style="opacity:.6">' + (r.date || '') + ' · ' + (r.time || '') + '</span></div>'
  ).join('');
}

/* ---------------- 结算 ---------------- */
function rankCalc(score) { return rankOf(score); }

function pushRun(rec) {
  const runs = (save.data.runs || []);
  runs.push(rec);
  runs.sort((a, b) => b.score - a.score);
  save.data.runs = runs.slice(0, 5);
  if (rec.score > (save.data.best || 0)) save.data.best = rec.score;
  save.save();
  renderBoard();
}

function showOver() {
  const p = G.player;
  const r = rankCalc(G.score);
  const attr = K.Attrib.sentence();
  const code = K.RunCode.encode({ id: 'WLD', score: G.score, rank: RANKS.indexOf(r) + 1, date: new Date() });
  const dateStr = new Date().toISOString().slice(0, 10);
  pushRun({ score: G.score, rank: r.name, date: dateStr, time: K.util.time(G.runTime) });
  $('ov').classList.remove('hide');
  $('ovIn').innerHTML =
    '<div class="ov-k">GAME OVER</div>' +
    '<h2 class="ov-h">倒在第 ' + (G.chapter + 1) + ' 章</h2>' +
    '<div class="ov-rank">' + r.text + '</div>' +
    '<div class="ov-nums">分数 <b>' + fmt(G.score) + '</b> · 击杀 <b>' + G.kills + '</b> · 用时 <b>' + K.util.time(G.runTime) + '</b><br>' +
    '等级 <b>' + p.lv + '</b> · 挨打 <b>' + G.hitsTaken + '</b> 次</div>' +
    '<div class="ov-p" style="text-align:left;background:#0b140d;border:1px solid #1b2a1f;border-radius:9px;padding:9px 11px">' +
    '<b style="color:#ffcf6e">最后一次：</b>' + (attr || '不知怎么就没了') + '</div>' +
    '<div class="ov-code">' + code + '</div>' +
    '<div class="btns">' +
    '<button class="pri" id="btn-again">再来一局</button>' +
    '<button class="ghost" id="btn-copy">复制战绩</button>' +
    '<button class="ghost" id="btn-check">核对战绩</button>' +
    '</div>';
  $('btn-again').onclick = () => { hideOverlay(); resetRun(); };
  $('btn-copy').onclick = () => { copyText(code, '战绩已复制，粘给别人就能对上'); };
  $('btn-check').onclick = () => checkCodeUI();
}

function winRun() {
  if (G.mode === 'clear') return;
  G.mode = 'clear';
  FSM.go('clear');
  const bonus = SCORE.clear + (G.hitsTaken === 0 ? SCORE.noHit : 0);
  G.score += bonus;
  save.data.clears = (save.data.clears || 0) + 1;
  save.save();
  unlock('clear');
  if (G.hitsTaken === 0) unlock('no_hit_ch1');
  const r = rankCalc(G.score);
  const code = K.RunCode.encode({ id: 'WLD', score: G.score, rank: RANKS.indexOf(r) + 1, date: new Date() });
  pushRun({ score: G.score, rank: r.name, date: new Date().toISOString().slice(0, 10), time: K.util.time(G.runTime) });
  $('ov').classList.remove('hide');
  $('ovIn').innerHTML =
    '<div class="ov-k">CLEAR</div>' +
    '<h2 class="ov-h">三座门都清了</h2>' +
    '<div class="ov-rank">' + r.text + '</div>' +
    '<div class="ov-nums">总分 <b>' + fmt(G.score) + '</b>（含通关 ' + bonus + '）<br>' +
    '击杀 <b>' + G.kills + '</b> · 用时 <b>' + K.util.time(G.runTime) + '</b> · 等级 <b>' + G.player.lv + '</b> · 挨打 <b>' + G.hitsTaken + '</b> 次</div>' +
    '<div class="ov-p">这一局可以带走了。战绩串贴在下面，谁都能核对。</div>' +
    '<div class="ov-code">' + code + '</div>' +
    '<div class="btns">' +
    '<button class="pri" id="btn-again">再走一趟</button>' +
    '<button class="ghost" id="btn-card">保存战绩卡</button>' +
    '<button class="ghost" id="btn-check">核对战绩</button>' +
    '</div>';
  $('btn-again').onclick = () => { hideOverlay(); resetRun(); };
  $('btn-check').onclick = () => checkCodeUI();
  $('btn-card').onclick = () => {
    const url = K.RunCode.svg({
      id: 'WLD', title: '原野 · 三章', sub: '三座门全清 · ' + K.util.time(G.runTime),
      rank: RANKS.indexOf(r) + 1, rankText: r.text, score: G.score, time: K.util.time(G.runTime), code
    });
    const a = document.createElement('a');
    a.href = url; a.download = 'paly-wild-' + G.score + '.svg';
    a.click();
  };
}

function hideOverlay() { $('ov').classList.add('hide'); }

function copyText(t, msg) {
  try {
    navigator.clipboard.writeText(t);
    toast(msg || '已复制');
  } catch (e) {
    toast('复制失败，手动选一下');
  }
}

function checkCodeUI() {
  const box = $('ovIn');
  const old = box.querySelector('.code-check');
  if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.className = 'code-check';
  wrap.style.marginTop = '12px';
  wrap.innerHTML = '<input class="code" id="ck-input" placeholder="贴一段战绩串，回车核对">';
  box.appendChild(wrap);
  const inp = $('ck-input');
  inp.focus();
  const run = () => {
    const d = K.RunCode.decode(inp.value);
    if (!d) { toast('这段串不成立'); return; }
    if (d.error) { toast(d.error); return; }
    const mine = (save.data.runs || [])[0];
    toast('对方 ' + fmt(d.score) + ' 分 · R' + d.rank + (mine ? ' · 你最好 ' + fmt(mine.score) : ''));
    K.Audio.tone(660, 0.14, { type: 'sine', vol: 0.14 });
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
}
