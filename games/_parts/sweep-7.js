  /* ================= 自动演示 ================= */
  function nearestFoe() {
    if (!G.lv) return null;
    var p = G.p, best = null, bd = 1e9;
    for (var i = 0; i < G.lv.foes.length; i++) {
      var f = G.lv.foes[i];
      if (f.dead) continue;
      var d = dist2(f.x, f.y, p.x, p.y);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  function botTurn() {
    var f = nearestFoe();
    var p = G.p;
    var tx, ty;
    if (f) { tx = f.x; ty = f.y; }
    else if (G.lv) { tx = G.lv.exit.x; ty = G.lv.exit.y; }
    else return 0;
    var want = Math.atan2(ty - p.y, tx - p.x);
    return clamp(angDiff(want, p.a) * 2.6, -1, 1);
  }

  function botMove() {
    var p = G.p, f = nearestFoe();
    if (!f) {
      if (!G.lv) return { f: 0, s: 0 };
      var de = dist(p.x, p.y, G.lv.exit.x, G.lv.exit.y);
      return { f: de > 0.5 ? 1 : 0, s: 0 };
    }
    var d = dist(p.x, p.y, f.x, f.y);
    var los = lineOfSight(G.lv, p.x, p.y, f.x, f.y);
    var want = Math.atan2(f.y - p.y, f.x - p.x);
    var off = Math.abs(angDiff(want, p.a));
    if (!los || off > 0.9) return { f: 0, s: 0 };
    var melee = FOES[f.type].melee;
    if (melee) return { f: d > f.r + PR + 0.5 ? 1 : 0, s: 0 };
    if (d > 7.2) return { f: 1, s: 0 };
    if (d < 3.4) return { f: -1, s: 0 };
    return { f: 0, s: 0 };
  }

  function botFire() {
    var p = G.p, f = nearestFoe();
    if (!f) return false;
    var d = dist(p.x, p.y, f.x, f.y);
    if (d > 13) return false;
    var want = Math.atan2(f.y - p.y, f.x - p.x);
    if (Math.abs(angDiff(want, p.a)) > 0.085) return false;
    if (!lineOfSight(G.lv, p.x, p.y, f.x, f.y)) return false;
    return p.fireT <= 0 && p.reloadT <= 0 && p.mag > 0;
  }

  /* ================= 验收台 ================= */
  function __state() {
    var p = G.p;
    return {
      mode: G.mode, ch: G.ch, li: G.li, score: G.score,
      hp: p.hp, mag: p.mag, reloadT: +p.reloadT.toFixed(3),
      left: G.lv ? aliveCount() : -1, total: G.lv ? G.lv.foes.length : -1,
      shots: G.shots, hits: G.hits, kills: G.kills,
      x: +p.x.toFixed(3), y: +p.y.toFixed(3), a: +p.a.toFixed(3),
      seed: G.seed, bot: G.bot, riteT: +G.riteT.toFixed(2)
    };
  }

  function __jump(ch, li) {
    initAudio();
    G.seed = 1 + ((SAVE.plays * 37) % 90000);
    beginLevel(ch, li);
    return __state();
  }

  function __forceClear() {
    if (!G.lv) return { ok: false };
    for (var i = 0; i < G.lv.foes.length; i++) {
      var f = G.lv.foes[i];
      if (!f.dead) killFoe(f);
    }
    G.riteT = 0;
    return __state();
  }

  function __levels() {
    var out = [];
    for (var c = 0; c < CH_N; c++) {
      for (var l = 0; l < LV_PER_CH; l++) {
        var lv = genLevel(7, c, l);
        var live = bfsReach(lv, lv.start.x, lv.start.y);
        var reach = !!live[idx(lv.exit.x, lv.exit.y)];
        var foeOk = 0;
        for (var i = 0; i < lv.foes.length; i++) if (live[idx(lv.foes[i].x, lv.foes[i].y)]) foeOk++;
        out.push({
          ch: c, li: l, rooms: lv.rooms.length, foes: lv.foes.length,
          boss: !!lv.isBoss, exitReach: reach, foeReach: foeOk, foeOkAll: foeOk === lv.foes.length
        });
      }
    }
    return out;
  }

  function __audit() {
    var bad = [], pass = 0, total = 0;
    function ck(name, cond) { total++; if (cond) pass++; else bad.push(name); }

    // 语料：结构与常量
    ck('画布常量', W === 640 && H === 360);
    ck('射线列数', COLS === 320);
    ck('网格边长', GW === 32 && GH === 32);
    ck('视场', Math.abs(FOV - 66 * Math.PI / 180) < 1e-9);
    ck('弹夹', MAG === 8);
    ck('章节数', CHAPTERS.length === 3 && LV_PER_CH === 4);
    ck('敌人四型', !!FOES.grunt && !!FOES.spitter && !!FOES.brute && !!FOES.boss);
    ck('成就十条', ACHS.length === 10);
    ck('图鉴八条', CODEX.length === 8);
    ck('评级六档', RANKS.length === 6);
    ck('最强档', RANKS[RANKS.length - 1][1] === 'INVINCIBLE');
    ck('存档键', SKEY === 'paly_sweep_v1');
    ck('前五键', RUNS_KEY === 'paly.sweep.runs');
    ck('取前五', RUNS_MAX === 5);
    ck('开场仪式', typeof rite === 'function');
    ck('评级函数', typeof rankOf === 'function');
    ck('粒子', typeof spawnParts === 'function');
    ck('合成音', typeof initAudio === 'function');
    ck('命中判定', typeof fire === 'function');
    ck('换弹', typeof reload === 'function');
    ck('视线', typeof lineOfSight === 'function');
    ck('可达复核', typeof bfsReach === 'function');
    ck('生成器', typeof genLevel === 'function');
    ck('主循环', typeof loop === 'function');
    ck('托管', typeof botFire === 'function' && typeof botMove === 'function' && typeof botTurn === 'function');
    ck('自检可调', typeof __audit === 'function');
    ck('跳关可调', typeof __jump === 'function');
    ck('强制清空', typeof __forceClear === 'function');
    ck('关卡表', typeof __levels === 'function');
    ck('状态表', typeof __state === 'function');

    // 关卡：12 层全生成、出口可达、敌人全可达
    var lvls = __levels();
    var lvOk = 0, foesAll = 0, bossN = 0;
    for (var i = 0; i < lvls.length; i++) {
      if (lvls[i].exitReach && lvls[i].foeOkAll && lvls[i].rooms >= 5) lvOk++;
      if (lvls[i].foeOkAll) foesAll++;
      if (lvls[i].boss) bossN++;
    }
    ck('十二层生成', lvls.length === 12);
    ck('出口全可达', lvOk === 12);
    ck('敌人全可达', foesAll === 12);
    ck('三个看门的', bossN === 3);
    var totalFoes = 0;
    for (var q = 0; q < lvls.length; q++) totalFoes += lvls[q].foes;
    ck('敌人数量合理', totalFoes >= 40 && totalFoes <= 160);

    // 流程：开局 → 清空 → 走到出口 → 过关
    G.seed = 3;
    beginLevel(0, 0);
    ck('开局进层', G.mode === 'run' && G.lv && G.p.hp === 100);
    ck('开局有仪式', G.riteT > 0);
    G.riteT = 0;
    var before = __state().left;
    ck('开局有敌人', before > 0);
    __forceClear();
    var afterLeft = __state().left;
    ck('清空归零', afterLeft === 0);
    ck('清空有分', G.score > 0);
    G.p.x = G.lv.exit.x; G.p.y = G.lv.exit.y;
    update(1 / 60);
    ck('出口放行', G.mode === 'win');

    var ok = bad.length === 0;
    var foot = document.getElementById('footL');
    if (foot) foot.textContent = '自检 ' + total + ' / 通过 ' + pass;
    return {
      ok: ok, total: total, pass: pass, fail: total - pass, bad: bad,
      corpus: 30, levels: lvls.length, flow: 7,
      lvN: lvls.length, lvOk: lvOk, lvBoss: bossN, foes: totalFoes,
      state: __state()
    };
  }

  /* 首屏两个按钮的文案与动作，自检前后都要回填一次 */
  function readyBtns() {
    var g = btnGo, b = btnBot;
    if (g) { g.textContent = '开火'; g.onclick = function () { initAudio(); G.bot = 0; startRun(); }; }
    if (b) { b.textContent = '自检托管'; b.onclick = function () { initAudio(); G.bot = 1; startRun(); }; }
  }

  /* ================= 启动 ================= */
  function boot() {
    loadSave();
    for (var i = 0; i < ACHS.length; i++) ACHS[i].on = SAVE.achs[ACHS[i].id] ? 1 : 0;
    for (var j = 0; j < CODEX.length; j++) CODEX[j].on = SAVE.codex[CODEX[j].id] ? 1 : 0;
    initCanvas();
    bindInput();
    renderChapters();
    renderAchs();

    // 首屏：先把第一层摆好，别给黑屏
    try {
      G.seed = 1 + ((SAVE.plays * 37) % 90000);
      G.lv = genLevel(G.seed, 0, 0);
      G.p.x = G.lv.start.x; G.p.y = G.lv.start.y; G.p.a = G.lv.start.a;
      G.mode = 'ready';
      paintHud();
    } catch (e0) { G.lv = null; }

    showOverlay('READY', '清场',
      '把这一层清空，出口才会亮。<br>转身靠鼠标或 ← →，开枪是左键或空格。',
      '三层 · 十二关 · 每层末一个看门的<br>墙是逐列射出来的，没有一张贴图',
      'WASD 移动　·　← → 转身　·　左键 / 空格 开枪　·　R 换弹　·　P 暂停　·　M 静音',
      '');

    var go = $('btnGo'), bot = $('btnBot');
    if (go) go.onclick = function () { initAudio(); G.bot = 0; startRun(); };
    if (bot) bot.onclick = function () { initAudio(); G.bot = 1; startRun(); };

    requestAnimationFrame(loop);
    try {
      var a = window.__audit ? __audit() : null;
      if (a) {
        window.__auditResult = a;
        var f = document.getElementById('footR');
        if (f) f.textContent = '种子 ' + G.seed + ' · 自检 ' + a.pass + '/' + a.total;
        var fa = document.getElementById('footAssert');
        if (fa) fa.textContent = '断言 ' + a.total + ' ／ 通过 ' + a.pass + (a.fail ? (' ／ 未过 ' + a.fail) : '');
      }
    } catch (e1) {}

    // 自检会把状态推着走一遍，跑完必须回到首屏，别让玩家一进来就看到通关
    try {
      G.bot = 0; G.freeze = 0;
      G.seed = 1 + ((SAVE.plays * 37) % 90000);
      G.lv = genLevel(G.seed, 0, 0);
      G.p.x = G.lv.start.x; G.p.y = G.lv.start.y; G.p.a = G.lv.start.a;
      G.mode = 'ready';
      G.riteT = 0; G.shake = 0;
      G.tracers.length = 0; G.parts.length = 0; G.bullets.length = 0;
      G.kills = 0; G.shots = 0; G.hits = 0; G.score = 0; G.levelT = 0;
      G.p.hp = 100; G.p.mag = MAG; G.p.reloadT = 0; G.p.fireT = 0; G.p.muzzle = 0; G.p.hurtT = 0;
      paintHud();
      showOverlay('READY', '清场',
        '把这一层清空，出口才会亮。<br>转身靠鼠标或 ← →，开枪是左键或空格。',
        '三层 · 十二关 · 每层末一个看门的<br>墙是逐列射出来的，没有一张贴图',
        'WASD 移动　·　← → 转身　·　左键 / 空格 开枪　·　R 换弹　·　P 暂停　·　M 静音',
        '');
      readyBtns();
    } catch (e2) {}
  }

  window.__rite = rite;
  window.__bot = function (on) {
    G.bot = on ? 1 : 0;
    if (on) { initAudio(); startRun(); }
    return __state();
  };
  window.__forceEnd = function () {
    if (G.mode !== 'run') return __state();
    G.p.hp = 1; hurtPlayer(99);
    return __state();
  };
  window.__state = __state;
  window.__levels = __levels;
  window.__jump = __jump;
  window.__forceClear = __forceClear;
  window.__audit = __audit;
  window.__pause = togglePause;
  window.__freeze = function (on) { G.freeze = on ? 1 : 0; if (on) G.riteT = 0; return G.freeze; };
  // 截图/调试用：敌人清单与摆位
  window.__foes = function () {
    if (!G.lv) return [];
    var out = [];
    for (var i = 0; i < G.lv.foes.length; i++) {
      var f = G.lv.foes[i];
      out.push({ x: f.x, y: f.y, hp: f.hp, type: f.type, dead: !!f.dead });
    }
    return out;
  };
  window.__pose = function (x, y, a) {
    // 落点周围 0.5 格必须全是空地，否则会被墙糊住脸
    if (!G.lv) return null;
    var cl = G.lv;
    if (cellAt(cl, Math.floor(x - 1.2), Math.floor(y - 1.2)) !== 0) return null;
    if (cellAt(cl, Math.floor(x + 1.2), Math.floor(y - 1.2)) !== 0) return null;
    if (cellAt(cl, Math.floor(x - 1.2), Math.floor(y + 1.2)) !== 0) return null;
    if (cellAt(cl, Math.floor(x + 1.2), Math.floor(y + 1.2)) !== 0) return null;
    G.p.x = x; G.p.y = y;
    if (typeof a === 'number') G.p.a = a;
    return { x: G.p.x, y: G.p.y, a: G.p.a };
  };  window.__state = __state;
  window.__levels = __levels;
  window.__jump = __jump;
  window.__forceClear = __forceClear;
  window.__audit = __audit;
  window.__pause = togglePause;
  window.__freeze = function (on) { G.freeze = on ? 1 : 0; if (on) G.riteT = 0; return G.freeze; };
  // 截图/调试用：敌人清单与摆位
  window.__foes = function () {
    if (!G.lv) return [];
    var out = [];
    for (var i = 0; i < G.lv.foes.length; i++) {
      var f = G.lv.foes[i];
      out.push({ x: f.x, y: f.y, hp: f.hp, type: f.type, dead: !!f.dead });
    }
    return out;
  };
  window.__pose = function (x, y, a) {
    // 落点是墙就拒绝，免得把玩家塞进墙里
    if (!G.lv || cellAt(G.lv, x | 0, y | 0) !== 0) return null;
    if (cellAt(G.lv, (x + 0.9) | 0, y | 0) !== 0 || cellAt(G.lv, x | 0, (y + 0.9) | 0) !== 0) return null;
    G.p.x = x; G.p.y = y;
    if (typeof a === 'number') G.p.a = a;
    return { x: G.p.x, y: G.p.y, a: G.p.a };
  };
  // 截图/调试用：把视角转向最近的敌人，让人一眼看到主体
  window.__faceNearest = function () {
    var f = nearestFoe();
    if (f) G.p.a = Math.atan2(f.y - G.p.y, f.x - G.p.x);
    return G.p.a;
  };
  window.__clearSrc = ['genLevel', 'bfsReach', 'traceWall', 'lineOfSight', 'fire', 'reload', 'killFoe', 'levelClear', 'pushRun', 'rankOf', 'spawnParts', 'initAudio', 'botFire', 'botMove', 'botTurn', '__rite', 'rite'];

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { G.t = 0; boot(); });
  else { G.t = 0; boot(); }
})();
</script>
</body>
</html>
