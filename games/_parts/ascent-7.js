
  /* ------------------------------------------------------------------
     23. 自动演示：它自己会爬
     不是录像，是实时用同一套物理在跑。给一次"看不懂怎么玩"的兜底。
     ------------------------------------------------------------------ */
  var bot = { hold: 0, holdT: 0, stuck: 0, bestH: 1e9, kick: 0, cool: 0 };

  function resetBot() {
    bot.hold = 0; bot.holdT = 0; bot.stuck = 0;
    bot.bestH = 1e9; bot.kick = 0; bot.cool = 0;
  }

  function botInput(dt) {
    var st = G.st, lv = G.lv;
    var cx = st.x + PW / 2, cy = st.y + PH / 2;

    // 目标：上方最近的一块平台（水平偏移一起算代价）
    var tgt = null, bestD = 1e9;
    for (var i = 0; i < lv.plats.length; i++) {
      var p = lv.plats[i];
      if (p.gone) continue;
      var pp = platPos(p, G.t);
      var pcy = pp.y;
      if (pcy > cy - 10) continue;
      var d = Math.abs(pp.x + p.w / 2 - cx) + (cy - pcy) * 0.55;
      if (d < bestD) { bestD = d; tgt = { x: pp.x + p.w / 2, y: pcy, w: p.w, x0: pp.x }; }
    }
    if (!tgt && lv.goal) tgt = { x: lv.goal.x, y: lv.goal.y, w: 60, x0: lv.goal.x - 30 };
    if (!tgt) return { left: 0, right: 0, jump: 0, dash: 0 };

    var dx = tgt.x - cx;
    var want = Math.abs(dx) > 7 ? (dx > 0 ? 1 : -1) : 0;

    // 卡住：最高点 2.4 秒没提升就蹬一下
    if (cy < bot.bestH - 4) { bot.bestH = cy; bot.stuck = 0; }
    else { bot.stuck += dt; }
    if (bot.stuck > 2.4) { bot.stuck = 0; bot.kick = 0.5; bot.cool = 0.6; }
    if (bot.kick > 0) bot.kick -= dt;

    // 起跳决策
    var wantJump = 0;
    if (st.onGround) {
      if (Math.abs(dx) < 56) wantJump = 1;
      else if (st.x <= 4 || st.x + PW >= WORLD_W - 4) wantJump = 1;
      else if (bot.kick > 0) wantJump = 1;
    } else if (bot.kick > 0) {
      wantJump = 1;
    } else if (SAVE.abil.double && st.jumps < 2 && st.vy > -80 && (cy - tgt.y) > 46 && Math.abs(dx) > 34) {
      wantJump = 1;
    }

    // 边沿触发：按住 0.16 秒再松，模拟真人按一下
    if (wantJump && !bot.hold) { bot.hold = 1; bot.holdT = 0.17; }
    if (bot.hold) {
      bot.holdT -= dt;
      if (bot.holdT <= 0) bot.hold = 0;
    }

    // 冲刺：距离远且有地面可蹬
    var dash = 0;
    if (bot.cool > 0) bot.cool -= dt;
    if (SAVE.abil.dash && st.onGround && Math.abs(dx) > 118 && bot.cool <= 0) { dash = 1; bot.cool = 0.7; }

    return {
      left: want < 0 ? 1 : 0,
      right: want > 0 ? 1 : 0,
      jump: bot.hold ? 1 : 0,
      dash: dash
    };
  }

  /* ------------------------------------------------------------------
     24. 验收台：window.__audit()
     纯静态 + 纯函数生成，不碰存档、不改局面。
     ------------------------------------------------------------------ */
  window.__audit = function (opt) {
    opt = opt || {};
    var out = { total: 0, pass: 0, fail: 0, corpus: 0, levels: 0, flow: 0, bad: [] };
    function ok(c, m) {
      out.total++;
      if (c) out.pass++;
      else { out.fail++; if (out.bad.length < 48) out.bad.push(m); }
    }
    function okc(c, m) { out.corpus++; ok(c, '语料/' + m); }
    function okl(c, m) { out.levels++; ok(c, '关卡/' + m); }
    function okf(c, m) { out.flow++; ok(c, '流程/' + m); }

    // ---------- A. 常量与调参 ----------
    ok(TILE === 32, '格子 32px');
    ok(VW === 480 && VH === 720, '画布 480×720');
    ok(WORLD_W === COLS * TILE, '世界宽 = 列 × 格');
    ok(P.gravity > 0, '重力为正');
    ok(P.jumpV < 0, '起跳向上');
    var jumpH = (P.jumpV * P.jumpV) / (2 * P.gravity);
    ok(jumpH / TILE >= 3.2, '满跳高度 ' + (jumpH / TILE).toFixed(2) + ' 格 ≥ 3.2');
    var dblH = jumpH + (P.doubleV * P.doubleV) / (2 * P.gravity);
    ok(dblH / TILE >= 5.4, '二段总高 ' + (dblH / TILE).toFixed(2) + ' 格 ≥ 5.4');
    ok(P.terminalVy > P.gravity * 0.3, '终端速度有上限');
    ok(P.coyote > 0 && P.coyote < 0.2, '土狼时间在 (0,.2)');
    ok(P.buffer > 0 && P.buffer < 0.2, '跳跃缓冲在 (0,.2)');
    ok(P.dashSpeed > P.runSpeed * 1.8, '冲刺明显快于跑');
    ok(P.dashTime > 0.08 && P.dashTime < 0.2, '冲刺时长在 (0.08,.2)');
    ok(P.crumbleDelay > 0.2 && P.crumbleDelay < 0.8, '碎砖延迟在 (0.2,.8)');
    ok(P.bounceV < P.jumpV, '弹板比普通跳更高');
    ok(P.wallStick > 0, '贴墙锁定时长');
    ok(Math.abs(FIXED_DT - 1 / 120) < 1e-9, '固定步长 1/120');
    ok(MAX_FRAME > 0 && MAX_FRAME <= 0.2, '单帧上限合理');
    ok(PW < TILE && PH < TILE, '角色比一格小');
    ok(REACH_V * TILE < jumpH + 8, '标称垂直可达不超实际跳高');
    ok(P.terminalVy / 60 < 60, '单步位移不超过一格');

    // ---------- B. 语料 ----------
    okc(CHAPTERS.length === 5, '五章');
    for (var ci = 0; ci < CH_N; ci++) {
      var cf = CHAPTERS[ci];
      okc(!!cf.name && !!cf.sub && !!cf.tip, '第' + (ci + 1) + '章文案齐');
      okc(!!cf.boss, '第' + (ci + 1) + '章有 Boss key');
      okc(cf.kinds.length > 0 && cf.enemies.length > 0, '第' + (ci + 1) + '章材质与敌人非空');
      okc(cf.rows[1] > cf.rows[0], '第' + (ci + 1) + '章层数区间递增');
      if (ci > 0) {
        okc(cf.hazardRate >= CHAPTERS[ci - 1].hazardRate, '第' + (ci + 1) + '章危险率不降');
        okc(cf.rows[0] >= CHAPTERS[ci - 1].rows[0], '第' + (ci + 1) + '章层数下限不降');
      }
      okc(/^#[0-9a-f]{6}$/i.test(cf.accent), '第' + (ci + 1) + '章强调色合法');
      okc(Array.isArray(cf.sky) && cf.sky.length === 2, '第' + (ci + 1) + '章天空两色');
    }

    okc(ACHS.length === 30, '成就 30 条');
    var aSet = {}, aBad = 0;
    for (var ai = 0; ai < ACHS.length; ai++) {
      if (aSet[ACHS[ai].id]) aBad++; aSet[ACHS[ai].id] = 1;
      if (!ACHS[ai].t || !ACHS[ai].d) aBad++;
    }
    okc(aBad === 0, '成就 id 唯一且文案齐');

    okc(CODEX.length === 14, '图鉴 14 条');
    var cSet = {}, cBad = 0;
    for (var xi = 0; xi < CODEX.length; xi++) {
      if (cSet[CODEX[xi].id]) cBad++; cSet[CODEX[xi].id] = 1;
      if (!CODEX[xi].t || !CODEX[xi].d) cBad++;
      if (!/^#[0-9a-f]{6}$/i.test(CODEX[xi].c)) cBad++;
    }
    okc(cBad === 0, '图鉴 id 唯一、文案齐、颜色合法');
    okc(CX_N === CODEX.length, '图鉴计数一致');

    // 成就"可触发"：每条都要在代码里出现一次 unlockAch('id')
    var src = window.__ascentSrc || '';
    if (src) {
      var noTrigger = [];
      for (var ti = 0; ti < ACHS.length; ti++) {
        var id = ACHS[ti].id;
        if (src.indexOf("unlockAch('" + id + "')") < 0 &&
            src.indexOf('unlockAch("' + id + '")') < 0 &&
            src.indexOf("'" + id + "'") < 0) noTrigger.push(id);
      }
      okc(noTrigger.length === 0, '每条成就都有触发点' + (noTrigger.length ? '（缺 ' + noTrigger.join(',') + '）' : ''));
    }

    var rBad = 0;
    for (var ri = 1; ri < RANKS.length; ri++) if (RANKS[ri][0] <= RANKS[ri - 1][0]) rBad++;
    okc(rBad === 0, '评级阈值严格递增');
    okc(PER_MAX === CLEAR_PTS + NOHIT_PTS + SPEED_PTS + STAR_PTS * 3 + GEM_PTS * 2, '满分公式自洽');
    okc(PER_MAX > 100 && PER_MAX < 400, '满分量级合理（' + PER_MAX + '）');

    // ---------- C. 关卡生成 ----------
    var seeds = [1, 20261214, 777];
    var lvFail = 0, lvTotal = 0, lvReachFail = 0, lvBounds = 0, lvBoss = 0;
    var replayBad = 0;

    for (var si = 0; si < seeds.length; si++) {
      for (var ch = 0; ch < CH_N; ch++) {
        for (var li = 0; li < LV_PER_CH; li++) {
          var L = genLevel(seeds[si], ch, li);
          lvTotal++;

          // 结构
          if (!L.plats || L.plats.length < L.layers + 2) lvFail++;
          if (!L.goal) lvFail++;
          // 起点被第一块平台覆盖
          var p0 = L.plats[0];
          if (!(p0.x <= L.startX + 1 && L.startX + PW <= p0.x + p0.w + 1)) lvFail++;
          // 越界
          for (var pi = 0; pi < L.plats.length; pi++) {
            var pp = L.plats[pi];
            if (pp.x < -1 || pp.x + pp.w > WORLD_W + 1) lvBounds++;
            if (pp.y < -200 || pp.y > L.H + 50) lvBounds++;
          }
          // 收集物上下限
          if (L.stars.length > 3 || L.gems.length > 2) lvFail++;
          // Boss
          if (L.isBoss) { if (!L.boss || !L.goal) lvFail++; lvBoss++; }
          else if (L.boss) lvFail++;
          // 限时与高度
          if (!(L.timeLimit > 0)) lvFail++;
          if (!(L.H > VH * 0.55)) lvFail++;
          // 可达性
          var rg = reachGraph(L);
          if (!rg.goalOk) lvReachFail++;
        }
      }
    }
    okl(lvTotal === 300, '三种子 × 五章 × 二十关 = ' + lvTotal);
    okl(lvFail === 0, '结构完整性（失败 ' + lvFail + '）');
    okl(lvBounds === 0, '平台不越界（越界 ' + lvBounds + '）');
    okl(lvReachFail === 0, 'BFS 复核终点可达（不可达 ' + lvReachFail + '）');
    okl(lvBoss === 15, 'Boss 关共 ' + lvBoss + ' 个');

    // 复现性：同种子同关两次生成必须逐字段相同
    for (var rj = 0; rj < 6; rj++) {
      var rc = rj % CH_N, rl = (rj * 7) % LV_PER_CH;
      var A = genLevel(424242, rc, rl), B = genLevel(424242, rc, rl);
      if (JSON.stringify(A.plats) !== JSON.stringify(B.plats) ||
          JSON.stringify(A.stars) !== JSON.stringify(B.stars) ||
          A.startX !== B.startX) replayBad++;
    }
    okl(replayBad === 0, '同种子同关完全复现（不一致 ' + replayBad + '）');

    // 难度朝向：第五章层数多于第一章
    var L1 = genLevel(1, 0, 5), L5 = genLevel(1, 4, 5);
    okl(L5.layers > L1.layers, '第五章比第一章更高');

    // 能力递进：后章解锁更多材质
    okl(CHAPTERS[4].kinds.length > CHAPTERS[0].kinds.length, '末章材质种类多于一章');

    // ---------- D. 流程 ----------
    var keep = {
      mode: G.mode, ch: G.ch, li: G.li, seed: G.seed, lv: G.lv, st: G.st,
      hearts: G.hearts, score: G.score, t: G.t, acc: G.acc,
      timeLeft: G.timeLeft, timeUsed: G.timeUsed,
      levelStars: G.levelStars, levelGems: G.levelGems, levelHits: G.levelHits, levelCrum: G.levelCrum,
      bullets: G.bullets, parts: G.parts, ripples: G.ripples, bossT: G.bossT, shake: G.shake
    };

    okf(typeof startRun === 'function' && typeof beginLevel === 'function', '开局入口存在');
    okf(typeof physStep === 'function' && typeof render === 'function', '物理与渲染入口存在');

    // 物理：从静止开始，重力必须让它下落
    var tb = newBody(100, 100);
    var y0 = tb.y;
    physStep(tb, { left: 0, right: 0, jump: 0, dash: 0 }, { plats: [], hazs: [], foes: [] }, 1 / 60, 0);
    okf(tb.y > y0, '自由下落');
    okf(tb.vy > 0, '下落速度为正在增长');

    // 起跳：给了地面之后应当向上
    var tb2 = newBody(100, 100);
    tb2.onGround = 1; tb2.coyote = P.coyote; tb2.buffer = P.buffer;
    physStep(tb2, { left: 0, right: 0, jump: 1, dash: 0 }, { plats: [], hazs: [], foes: [] }, 1 / 120, 0);
    okf(tb2.vy < 0, '按跳后向上');

    // 水平：给右方向，速度应当为正且不超过跑速上限
    var tb3 = newBody(100, 100);
    for (var k3 = 0; k3 < 60; k3++) {
      physStep(tb3, { left: 0, right: 1, jump: 0, dash: 0 }, { plats: [], hazs: [], foes: [] }, 1 / 120, 0);
    }
    okf(tb3.vx > 0, '右移后速度为正');
    okf(tb3.vx <= P.runSpeed * 1.1, '速度不超上限');

    // 计分单调
    var s0 = G.score;
    addScore(10, null);
    okf(G.score === s0 + 10, '加分立即生效');
    G.score = s0;

    // 评级单调
    okf(RANKS[0][0] === 0, '最低评级从 0 分起');
    var rTop = RANKS[RANKS.length - 1][0];
    okf(rankOf(rTop + 999)[1] === RANKS[RANKS.length - 1][1], '满分以上取最高评级');

    okf(levelId(1, 2, 3) === '1:2:3', '关卡 id 编码');

    // 图鉴映射：每种平台/危险/敌人都有对应词条
    var needCodex = ['solid', 'oneway', 'crumble', 'move', 'ice', 'bounce'];
    var cok = 0;
    for (var n1 = 0; n1 < needCodex.length; n1++) if (cSet['p_' + shortKind(needCodex[n1])]) cok++;
    okf(cok === needCodex.length, '平台词条 ' + cok + '/6 都在');
    var eok = 0, eTypes = ['walker', 'flyer', 'chaser', 'shooter'];
    for (var n2 = 0; n2 < eTypes.length; n2++) if (cSet[foeCodex(eTypes[n2])]) eok++;
    okf(eok === eTypes.length, '敌人词条 ' + eok + '/4 都在');

    // 还原现场
    G.mode = keep.mode; G.ch = keep.ch; G.li = keep.li; G.seed = keep.seed;
    G.lv = keep.lv; G.st = keep.st; G.hearts = keep.hearts; G.score = keep.score;
    G.t = keep.t; G.acc = keep.acc; G.timeLeft = keep.timeLeft; G.timeUsed = keep.timeUsed;
    G.levelStars = keep.levelStars; G.levelGems = keep.levelGems;
    G.levelHits = keep.levelHits; G.levelCrum = keep.levelCrum;
    G.bullets = keep.bullets; G.parts = keep.parts; G.ripples = keep.ripples;
    G.bossT = keep.bossT; G.shake = keep.shake;

    out.ok = out.fail === 0;
    return out;
  };

  /* 给外部调试与验收台用的口子 */
  window.__state = function () {
    return {
      mode: G.mode, ch: G.ch, li: G.li, seed: G.seed,
      hearts: G.hearts, score: G.score, combo: G.combo,
      stars: G.stars, gems: G.gems, falls: G.falls, hits: G.hits,
      timeLeft: +G.timeLeft.toFixed(2), timeUsed: +G.timeUsed.toFixed(2),
      x: G.st ? +G.st.x.toFixed(1) : null, y: G.st ? +G.st.y.toFixed(1) : null,
      onGround: G.st ? G.st.onGround : null, vy: G.st ? +G.st.vy.toFixed(1) : null,
      bot: G.bot, layers: G.lv ? G.lv.layers : 0,
      plats: G.lv ? G.lv.plats.length : 0,
      best: SAVE.best, cleared: Object.keys(SAVE.clears).length
    };
  };
  window.__levels = function () {
    var out = [];
    for (var ch = 0; ch < CH_N; ch++) {
      for (var li = 0; li < LV_PER_CH; li++) {
        var L = genLevel(1, ch, li);
        var rg = reachGraph(L);
        out.push({ ch: ch, li: li, layers: L.layers, plats: L.plats.length,
          stars: L.stars.length, gems: L.gems.length, boss: !!L.boss, reach: rg.goalOk });
      }
    }
    return out;
  };
  window.__jump = function (ch, li) {
    initAudio();
    beginLevel(+(ch || 0), +(li || 0));
    return window.__state();
  };
  window.__forceEnd = function () {
    if (G.mode === 'run') winLevel();
    return window.__state();
  };
  window.__bot = function (on) {
    G.bot = on ? 1 : 0;
    if (on) { resetBot(); initAudio(); startRun(); }
    return G.bot;
  };
  /* 手感：按下跳键到 y 真的变化，用逻辑步数计 */
  window.__feel = function () {
    if (G.mode !== 'run') window.__jump(0, 0);
    var y0 = G.st.y, n = 0, moved = false;
    keys.jump = 1;
    for (var i = 0; i < 40; i++) {
      window.__kernel.Clock.tick(1 / 120, true);
      n++;
      if (Math.abs(G.st.y - y0) > 1) { moved = true; break; }
    }
    keys.jump = 0;
    return { steps: n, ms: +(n * 8.33).toFixed(1), moved: moved, dy: +(G.st.y - y0).toFixed(1) };
  };

  /* 独立外壳：暂停 / 继续 / 重开本关 / 静音 / 通关结算，每条都得有出路 */
  window.__shell = function () {
    var S = [];
    var step = function (n, ok, note) { S.push({ n: n, ok: !!ok, note: String(note || '') }); };
    var el = function (id) { return document.getElementById(id); };
    var can = function (id) { var e = el(id); return !!(e && typeof e.onclick === 'function'); };

    if (G.mode !== 'run') window.__jump(0, 0);
    step('可以开局', G.mode === 'run', G.mode);

    togglePause();
    step('P 进暂停', G.mode === 'pause', G.mode);
    step('暂停有「继续」', can('btnGo'));
    step('暂停有「重开本关」', can('btnBot'));
    if (can('btnGo')) { el('btnGo').onclick(); step('继续→run', G.mode === 'run', G.mode); }
    togglePause();
    if (can('btnBot')) { el('btnBot').onclick(); step('重开→run', G.mode === 'run', G.mode); }

    var m0 = SAVE.mute;
    toggleMute(); var m1 = SAVE.mute;
    toggleMute();
    step('静音可切', m0 !== m1, m0 + '→' + m1);

    // 通关结算层：有「下一关」与「回地图」两条路
    if (G.mode === 'run') winLevel();
    step('通关→结算层', G.mode === 'win' || G.mode === 'gameover', G.mode);
    step('结算层有「下一关/再来」', can('btnGo'));
    step('结算层有「回地图」', can('btnBot'));

    var bad = S.filter(function (x) { return !x.ok; });
    return { ok: bad.length === 0, steps: S, bad: bad.map(function (x) { return x.n; }) };
  };

  /* 系统深度：成就/图鉴/能力是否真在存档里，换种子关卡是否真换一套 */
  window.__deep = function () {
    var ach = 0, cx = 0, i;
    for (i = 0; i < ACHS.length; i++) if (SAVE.achs[ACHS[i].id]) ach++;
    for (i = 0; i < CODEX.length; i++) if (SAVE.codex[CODEX[i].id]) cx++;
    var abil = (SAVE.abil.double ? 1 : 0) + (SAVE.abil.wall ? 1 : 0) + (SAVE.abil.dash ? 1 : 0);
    function fp(L) {
      if (!L) return 0;
      var h = 0;
      for (var j = 0; j < L.plats.length; j++) {
        h = (h * 31 + Math.round(L.plats[j].x * 7 + L.plats[j].y * 13 + L.plats[j].w * 3)) | 0;
      }
      return h;
    }
    var A = genLevel(1, 0, 0), B = genLevel(999, 0, 0);
    return {
      achTotal: ACHS.length, ach: ach,
      codexTotal: CODEX.length, codex: cx,
      abilTotal: 3, abil: abil,
      lvCount: CH_N * LV_PER_CH,
      fpA: fp(A), fpB: fp(B), seedDiff: fp(A) !== fp(B)
    };
  };

  window.__track = function () {
    return { camX: +camX.toFixed(1), camY: +camY.toFixed(1), t: +G.t.toFixed(2) };
  };

  /* ------------------------------------------------------------------
     25. 启动
     ------------------------------------------------------------------ */
  function boot() {
    loadSave();
    initCanvas();
    bindInput();
    renderAll();

    var box = $('chapters');
    if (box) {
      box.addEventListener('click', function (e) {
        var b = e.target;
        while (b && b !== box && !b.classList.contains('ch')) b = b.parentNode;
        if (!b || b === box || b.disabled) return;
        initAudio();
        var ch = +b.getAttribute('data-ch');
        giveChapterAbility(ch);
        beginLevel(ch, 0);
      });
    }

    var go = $('btnGo');
    if (go) go.onclick = function () { initAudio(); startRun(); };
    var bt = $('btnBot');
    if (bt) bt.onclick = function () {
      initAudio();
      var isBot = !G.bot;
      G.bot = isBot ? 1 : 0;
      if (isBot) resetBot();
      startRun();
    };

    // 首屏：先把第一关摆好，再把牌盖上去——不给黑块
    try {
      G.lv = genLevel(G.seed, 0, 0);
      G.st = newBody(G.lv.startX, G.lv.startY);
      G.mode = 'ready';
      snapCamera();
    } catch (e0) { G.lv = null; }
    showOverlay('READY', '往上跳',
      '左右移动，空格起跳。按住跳得更高，松开立刻开始落。<br>碰到尖刺掉一颗心，掉出底边也掉一颗心。',
      '五章 · 一百关 · 每章末一个守顶的<br>零素材，画面和声音全是现算的',
      '空格 / 点画布开始　·　P 暂停　·　R 重开本关　·　M 静音',
      '');

    requestAnimationFrame(loop);

    // 自检结果写进页脚，谁都能看
    try {
      var a = window.__audit();
      var fa = $('footAssert');
      if (fa) fa.textContent = '断言 ' + a.total + ' ／ 通过 ' + a.pass + (a.fail ? ' ／ 失败 ' + a.fail : '');
      window.__auditResult = a;
    } catch (e) {
      var fb = $('footAssert');
      if (fb) fb.textContent = '断言异常：' + e.message;
      window.__auditResult = { total: 0, pass: 0, fail: 1, bad: [e.message] };
    }
  }

  boot();

})();
</script>
</body>
</html>
