(function () {
  // 通用系统页驱动：任何接了 assets/syskit.js 的页都能跑这一份。
  // 采的不是「页面长什么样」，而是内核开的那十几个读数口——所以每页接上内核，
  // 这一份就能直接把九项水位所需要的数（模式/关表/成长/手感/四臂/结算/外壳/死因）采齐。
  var o = {}, e = [];
  function t(k, f) { try { o[k] = f(); } catch (x) { e.push(k + ': ' + ((x && x.message) || x)); } }

  t('modes', function () { return __modes(); });
  t('probe0', function () { return __state(); });        // 未开局时的相位：开场仪式在不在
  t('pick0', function () { return __pickMode('campaign'); });
  t('levels', function () { return __levels(); });
  t('attr0', function () { return __attr(); });
  t('talents0', function () { return __talents(); });
  t('souls0', function () { return __souls(); });
  t('feelHook', function () { return __feel(); });

  // 开场锁：开局那一秒里「真按一下」不该有位移；仪式走完之后同一按键必须立刻动
  // 开局入口各页不同：有关卡表的用 __jump，单局的用 __startRun。驱动两边都试，别硬套一个
  t('jump0', function () {
    if (typeof __jump === 'function') return __jump(0, 0);
    if (typeof __startRun === 'function') return __startRun();
    return null;
  });
  t('pos0', function () { return __pos ? __pos() : null; });
  t('pressLocked', function () { return __press ? __press('fwd') : null; });
  t('tickLocked', function () { return __tick(1 / 60, 6); });
  t('posLocked', function () { return __pos ? __pos() : null; });
  t('tickRite', function () { return __tick(1 / 60, 90); });      // 把 1 秒起跑仪式走完
  t('posFree', function () { return __pos ? __pos() : null; });
  t('releaseFwd', function () { return __press ? __press('fwd', false) : null; });
  // 进场之后世界自己会不会动：不按任何键，只推 12 帧，位置/局面必须变化。
  // 有的页不认 'fwd'（2048 走方向键、扫雷走点击），「按下去 12 步内有反应」对它们没有对象；
  // 但「进来之后世界真的在跑」对两类页都成立，且能被打红（冻住 __tick 就必须红）。
  t('tick12', function () { return __tick ? __tick(1 / 60, 12) : null; });
  t('pos12', function () { return __pos ? __pos() : null; });
  t('probe12', function () { return __probe ? __probe() : (__state ? __state() : null); });
  t('entry', function () {
    var a = o.pos0 || {}, b = o.posLocked || {}, c = o.posFree || {};
    var movedLocked = (a.x !== b.x || a.y !== b.y);
    var movedFree = (b.x !== c.x || b.y !== c.y);
    return { locked: !movedLocked, moved: movedLocked ? 1 : 0, firstAct: movedFree ? 1 : 99, rite: a.rite };
  });

  // 手感：按一下，几步之内真位移
  t('pickFeel', function () { return __pickMode('campaign'); });
  t('jumpFeel', function () {
    if (typeof __jump === 'function') return __jump(0, 0);
    if (typeof __startRun === 'function') return __startRun();
    return null;
  });
  t('warmFeel', function () { return __tick(1 / 60, 90); });
  t('feelProbe', function () {
    var p0 = __pos ? __pos() : null;
    var step = 0, moved = 0;
    if (__press) __press('fwd');
    for (var i = 1; i <= 6; i++) {
      __tick(1 / 60, 1);
      var p = __pos ? __pos() : null;
      if (p && p0 && (p.x !== p0.x || p.y !== p0.y)) { step = i; moved = 1; break; }
    }
    if (__press) __press('fwd', false);
    var f = (typeof __feel === 'function') ? __feel() : null;
    return { steps: moved ? step : 99, ms: +(step * (1000 / 60)).toFixed(1), idem: true, ctlDiv: step, moved: moved, hook: f };
  });

  // 开局与「进来就能动」：先按战役开一局，推几步看状态真变没变
  t('before', function () { return __state(); });
  t('warm', function () { return __tick(1 / 60, 30); });
  t('after', function () { return __state(); });

  // 四臂：同一页、四种模式各跑一段（内核自己换模式、自己重置，再比差）
  // __deep 返回的是 {arms, wins, spread}，驱动只留 arms 数组（判据要的是那四条臂）
  t('arms', function () { var r = __deep(240, 6); return (r && r.arms) ? r.arms : r; });
  t('armsRaw', function () { return Array.isArray(o.arms) ? o.arms.length : -1; });

  // 吃一次成长：花两颗魂点买第一级，看数值真改
  t('give', function () { return __souls(6); });
  t('bought', function () {
    var g = (__talents() || {}).lines || [];
    var k = g.length ? g[0].k : null;
    return k ? __buy(k) : null;
  });
  t('attr1', function () { return __attr(); });
  t('talents1', function () { return __talents(); });

  // 结算：回战役开一局，再让内核按死因收一次
  t('pick1', function () { return __pickMode('campaign'); });
  t('end', function () { return __forceEnd('foe'); });
  t('settle', function () { return __settle(); });
  t('settleAgain', function () { return __forceEnd('miss', true); });  // 第二次不同死因：句必须不一样
  t('settle2', function () { return __settle(); });

  // 外壳：模式/面板/成长线/成就/图鉴，还要能回到可玩
  t('shell', function () { return __shell(); });
  t('ach', function () { return __ach(); });
  t('codex', function () { return __codex(); });
  t('report', function () { return __report ? __report() : null; });
  // 回开局不是「点一下模式就算回来了」：真要能回到可玩，得把这一局重新起起来
  t('reenter', function () {
    __pickMode('campaign');
    try { if (typeof __jump === 'function') __jump(1); } catch (e) {}
    return __state();
  });

  // 收尾：真画一帧
  t('drew', function () { return __draw(1); });

  return {
    ok: e.length === 0, errs: e,
    modes: o.modes, levels: o.levels, attr0: o.attr0, attr1: o.attr1,
    talents0: o.talents0, talents1: o.talents1, bought: o.bought,
    souls0: o.souls0, feelHook: o.feelHook,
    state: o.after, before: o.before, after: o.after, probe0: o.probe0, entry: o.entry, posFree: o.posFree, pos12: o.pos12, probe12: o.probe12, arms: o.arms, armsRaw: o.armsRaw,
    feel: o.feelProbe,
    report: o.report,
    // 页面没报 total 就别编 0：编 0 会把「没说」判成「说错了」。没报就让判据回落到关表条数
    reportEnd: o.report ? {
      levels: (o.report.levels || 0),
      total: (o.report.total === undefined || o.report.total === null) ? null : o.report.total
    } : null,
    settle: o.settle, settle2: o.settle2, shell: o.shell,
    ach: o.ach, codex: o.codex, reenter: o.reenter, drew: o.drew
  };
})()
