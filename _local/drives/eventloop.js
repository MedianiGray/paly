// eventloop 页级驱动 v2
// 两件事一起做：
//   1) 采集「开一局 → 动一步 → 换章 → 结束 → 回开局」这条通用链（入戏/手感/张力/结算都读它）
//   2) 采集 syskit 内核读数（模式/成长/结算码/外壳/四臂）——这页的外壳、结算、深度、可读四项
//      直接读内核那一处口径，不再由页面自己写一遍钩子
(function () {
  var out = {
    sys: {}, modes: [], chapters: [], arms: [],
    settle: null, shell: null, shellEnd: null, levels: null, attr: null, talents: null, bought: null, souls: null
  };
  function P() { try { return window.__probe(); } catch (e) { return null; } }

  try {
    out.sys.on = !!window.__sys;
    out.sys.version = (window.SysKit || {}).version || null;
    out.modes = window.__modes ? window.__modes() : [];
    out.shell = window.__shell ? window.__shell() : null;
    out.levels = window.__levels ? window.__levels() : [];
    out.talents = window.__talents ? window.__talents() : null;
    out.souls = window.__souls ? window.__souls() : null;

    // ---- 通用链：入戏 → 动一步 → 换章 ----
    out.probe0 = P();
    try { window.__jump(0); } catch (e) {}
    try { window.__tick(16, 2); } catch (e) {}
    out.probeEnter = P();

    var before = P() || {};
    try { window.__solve(); } catch (e) {}
    try { window.__tick(16, 2); } catch (e) {}
    out.probe1 = P();
    out.moved = !!(out.probe1 && before && out.probe1.placed > (before.placed || 0));

    try { window.__jump(1); } catch (e) {}
    try { window.__tick(16, 2); } catch (e) {}
    out.jump1 = P();
    try { window.__jump(2); } catch (e) {}
    try { window.__tick(16, 2); } catch (e) {}
    out.probe2 = P();
    out.jump2 = out.probe2;

    out.chapters = [out.probeEnter, out.jump1, out.probe2].map(function (p, i) {
      p = p || {};
      return { i: i + 1, mode: p.mode, pool: p.pool, slots: (p.slots || []).join(''), labels: (p.labels || []).slice(0, 5), round: p.round };
    });

    // ---- 结算：跑完一章 → 读内核结算块 ----
    // 只用「一键结束」这一条路结算，不先 solve：否则题排完自己就收章了，
    // 把 __forceEnd 弄坏也照样有结算 —— 判据就成了读「历史缓存」而不是「这局收没收」
    try { window.__pickMode('campaign'); window.__jump(0); window.__forceEnd(true); } catch (e) { out.settleErr = String(e); }
    out.probeEnd = P();
    out.settle = window.__settle ? window.__settle() : null;
    out.shellEnd = window.__shell ? window.__shell() : null;

    // ---- 回开局：结算之后必须还能回到可玩 ----
    try { window.__jump(0); window.__tick(16, 2); } catch (e) {}
    out.reenter = P();

    // ---- 成长真生效：买一级，读 fx 与面板 ----
    try { if (window.__buy) out.bought = window.__buy('slow'); } catch (e) { out.bought = { err: String(e) }; }
    out.talents = window.__talents ? window.__talents() : out.talents;

    // ---- 四臂：四种模式各推一段，看推进是否真分叉 ----
    var MS = ['campaign', 'challenge', 'daily', 'hard'];
    for (var m = 0; m < MS.length; m++) {
      try {
        if (window.__pickMode) window.__pickMode(MS[m]);
        window.__jump(m === 3 ? 2 : 0);
        try { window.__tick(16, 2); } catch (e) {}
        var p0 = P() || {};
        for (var k = 0; k < 10; k++) {
          try { window.__solve(); } catch (e) {}
          try { window.__tick(16, 2); } catch (e) {}
        }
        var q = P() || {};
        out.arms.push({ mode: MS[m], placed: q.placed || 0, miss: q.miss || 0, score: q.score || 0, round: q.round || 0, modeState: q.mode, pool0: p0.pool || 0, poolN: q.pool || 0 });
      } catch (e) { out.arms.push({ mode: MS[m], err: String(e) }); }
    }

    // ---- 收尾：回闯关第 1 章、推一步、真画一帧 ----
    try { window.__pickMode('campaign'); window.__jump(0); window.__tick(16, 2); } catch (e) {}
    try { out.drew = window.__draw ? !!window.__draw() : null; } catch (e) { out.drew = 'ERR ' + e.message; }
    try { out.drawErr = String(window.__drawErr || ''); out.tickErr = String(window.__tickErr || ''); out.errors = (window.__errs || []).slice(0, 3); } catch (e) {}
    out.attr = window.__attr ? window.__attr() : null;
    out.probe = P();
  } catch (e) {
    out.err = String(e);
  }
  // ---- 世界：六栏回廊 + 跟栏镜头，采 200 步里镜头的竖直位移峰值跨度 ----
  try {
    window.__jump(0);
    var w0 = window.__world ? window.__world() : null;
    if (w0) {
      var hiY = w0.cam.y, loY = w0.cam.y, camFirst = w0.cam.y;
      for (var i = 0; i < 200; i++) {
        window.__tick(16, 2);
        var w = window.__world();
        if (w.cam.y > hiY) hiY = w.cam.y;
        if (w.cam.y < loY) loY = w.cam.y;
      }
      var wEnd = window.__world();
      var scroll = (hiY - loY) / Math.max(1, w0.view.h);
      out.worldCam = {
        worldRatio: +((w0.h / w0.view.h)).toFixed(3),
        camMoved: +(Math.abs(wEnd.cam.y - camFirst) + Math.abs(hiY - loY)).toFixed(1),
        scroll: +scroll.toFixed(3),
        scrollOk: scroll >= 0.15 && w0.h / w0.view.h >= 2,
        hiY: +hiY.toFixed(1), loY: +loY.toFixed(1),
        camEnd: +wEnd.cam.y.toFixed(1)
      };
    }
  } catch (e) { out.worldErr = String(e); }

  return out;
})()
