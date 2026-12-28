const fs = require('fs');
const p = 'games/_parts/ascent-7.js';
let s = fs.readFileSync(p, 'utf8');

const NEW = `  /* 手感：按下跳键到 y 真的变化，用逻辑步数计 */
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

`;

if (s.indexOf('  window.__track = function () {') < 0) throw new Error('anchor missing');
s = s.replace('  window.__track = function () {', NEW + '  window.__track = function () {');
fs.writeFileSync(p, s);
console.log('feel=' + (s.indexOf('window.__feel') >= 0) + ' shell=' + (s.indexOf('window.__shell') >= 0) + ' deep=' + (s.indexOf('window.__deep') >= 0));
