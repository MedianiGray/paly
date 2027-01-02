/* ==========================================================================
 * assets/labkit.js —— 技术演示页的「实验台」内核
 *
 * 演示页不是动作游戏：把它们硬掰成十二关是假的。这类页真正缺的是同一件事——
 * **世界能被亲手改**。所以这里给的是一套实验台：
 *   1. 参数：滑杆真接到模拟上（改一个值，跑一段，看得见指标变）
 *   2. 预设：几套成型的极端摆法，一键切
 *   3. 对照：把两次跑法各自存进 A / B，出差异表（不是「有个按钮」）
 *   4. 存档：参数与指标一起落在 localStorage，能载回来接着调
 *   5. 自动任务：把跨度最大的几个参数压到底/推到头，读数必须与默认那一跑不同——
 *      参数没接进模拟，这四条永远过不去（探针性质，不是文案）
 *
 * 钩子（页面挂上 create 之后自动装，测试口读这些）：
 *   __labParams()  __labSet(k,v)  __labPreset(name)  __labFlat()
 *   __labRun(n)    __labSave(slot) __labLoad(slot)  __labSlots()
 *   __labCompare() __labPanel()
 * ========================================================================== */
(function () {
  'use strict';
  var VERSION = '20270107';

  function keyOf(id) { return 'paly.' + id + '.lab'; }
  function loadSlots(id) {
    try {
      var v = JSON.parse(localStorage.getItem(keyOf(id)) || 'null');
      return v && typeof v === 'object' ? v : {};
    } catch (e) { return {}; }
  }
  function saveSlots(id, o) {
    try { localStorage.setItem(keyOf(id), JSON.stringify(o)); } catch (e) {}
  }
  function num(x) { return (typeof x === 'number' && isFinite(x)) ? x : null; }

  function create(cfg) {
    cfg = cfg || {};
    var id = cfg.id || 'lab';
    var P = {};
    (cfg.params || []).forEach(function (p) {
      P[p.k] = (p.def != null) ? p.def : p.min;
    });

    var lab = {
      id: id,
      title: cfg.title || '实验台',
      params: cfg.params || [],
      presets: cfg.presets || [],
      p: P,
      slots: loadSlots(id),
      err: null,
      runs: []
    };

    function apply() { try { cfg.apply && cfg.apply(P); } catch (e) { lab.err = String(e && e.message || e); } }
    function measure() { try { return (cfg.read && cfg.read()) || {}; } catch (e) { lab.err2 = String(e && e.message || e); return {}; } }
    function tick(n) {
      try {
        if (cfg.tick) cfg.tick(n || 240, P);
        else if (typeof window.__tick === 'function') window.__tick(1 / 60, n || 240);
      } catch (e) { lab.err3 = String(e && e.message || e); }
    }
    function snap() {
      var p = {}, m = measure();
      Object.keys(P).forEach(function (k) { p[k] = P[k]; });
      return { p: p, m: m };
    }

    /* ---------------- 两个座位：参数分家，谁也别想一个人调出答案 ----------------
       实验台原本是一个人的沙盘。两个人玩的时候，不公平的不是「谁手快」，
       而是「谁能把整排滑杆一起往一个方向推」。所以把参数按座位切开：
       这个座位只够得着自己那半，碰别人的一律拦下来并计数。
       默认关（单机就是自由台）。开了之后 lab.play 这类系统动作会临时抬闸，
       免得任务自己也调不动别人的参数。 */
    var SPLIT = { on: false, a: [], b: [], me: '', blocked: 0, denied: '', moved: 0, lift: false };
    function seatKeys(name) {
      if (name === 'A') return SPLIT.a;
      if (name === 'B') return SPLIT.b;
      return [];
    }
    function seatAllows(k) {
      if (!SPLIT.on || SPLIT.lift || !SPLIT.me) return true;
      if (seatKeys(SPLIT.me).indexOf(k) >= 0) return true;
      SPLIT.blocked++; SPLIT.denied = k;
      return false;
    }

    lab.set = function (k, v) {
      if (!(k in P)) return null;
      if (!seatAllows(k)) return lab.params_();     /* 另一座位的手够不着：不写、不应用，只记一次 */
      P[k] = v;
      apply();
      SPLIT.moved++;
      return lab.params_();
    };
    lab.pick = function (o) {
      Object.keys(o || {}).forEach(function (k) { if ((k in P) && seatAllows(k)) { P[k] = o[k]; SPLIT.moved++; } });
      apply();
      return lab.params_();
    };
    lab.params_ = function () {
      var o = {};
      Object.keys(P).forEach(function (k) { o[k] = P[k]; });
      return o;
    };
    lab.preset = function (name) {
      var pr = (cfg.presets || []).filter(function (x) { return x.k === name || x.name === name; })[0];
      if (!pr) return null;
      if (pr.v) lab.pick(pr.v);
      else { lab.resetDefaults(); }
      if (pr.reset !== false) { try { cfg.reset && cfg.reset(P); } catch (e) {} }
      return lab.params_();
    };
    lab.resetDefaults = function () {
      (cfg.params || []).forEach(function (p) { P[p.k] = (p.def != null) ? p.def : p.min; });
      apply();
      return lab.params_();
    };
    // 压平：把所有参数推到中位。这是反证用的——参数真接进模拟时，压平后指标必变
    lab.flat = function () {
      (cfg.params || []).forEach(function (p) {
        // 压到「贴着下界」的那一档：默认值可能正好是区间中点，压平若也用中点，
        // 就等于没压——反证会因此空转
        if (typeof P[p.k] === 'number') P[p.k] = p.min + (p.max - p.min) * 0.06;
      });
      apply();
      return lab.params_();
    };
    lab.auto = false;
    lab.run = function (n) {
      if (cfg.reset) { try { cfg.reset(P); } catch (e) {} }
      apply();
      tick(n || 240);
      var s = snap();
      lab.last = s;
      lab.runs.push({ p: s.p, m: s.m, at: Date.now() });
      if (lab.runs.length > 8) lab.runs.shift();
      return s;
    };
    lab.save = function (slot) {
      var s = snap();
      lab.slots[slot || 'a'] = { p: s.p, m: s.m, at: Date.now() };
      saveSlots(id, lab.slots);
      return lab.slotNames();
    };
    lab.load = function (slot) {
      var r = lab.slots[slot || 'a'];
      if (!r || !r.p) return null;
      lab.pick(r.p);
      return lab.params_();
    };
    /* ---------------- 任务层：把这一屏变成一局有目标的工程 ----------------
       演示页光有滑杆还只是「可以调」。要成系统，得给玩家任务：什么条件算过、
       过成什么等级、过没过去要记下来。目标一律由 cfg.missions 里的 goal 读
       真指标判断，判据不写在面板上，也不靠人眼看。 */
    var MS_KEY = 'paly.' + id + '.lab.missions';
    lab.missions = [];
    try { lab.missions = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(MS_KEY)) || '{}') || {}; } catch (e) { lab.missions = {}; }
    function saveMissions() {
      try { if (typeof localStorage !== 'undefined') localStorage.setItem(MS_KEY, JSON.stringify(lab.missions)); } catch (e) {}
    }
    /* ---------------- 自动任务：参数真接进模拟才算数 ----------------
       每个实验台页手写的四件事，讲的是「怎么用」。可玩家调完滑杆，没有一条任务
       会逼他检查「这个参数到底接进模拟了没有」。这一组就是干这个的：把跨度最大的
       几个参数各自压到底、推到头，读数必须与默认参数那一跑不同；接错了线，读数一点不变，
       这条任务就永远过不去——它不是文案，是一根探针。 */
    var AUTOS = [];
    (function buildAutos() {
      var ps = (cfg.params || []).filter(function (p) {
        return typeof p.min === 'number' && typeof p.max === 'number' && p.max > p.min;
      });
      ps.sort(function (a, b) { return (b.max - b.min) - (a.max - a.min); });
      // 默认关：这组是给「查参数有没有接进模拟」用的诊断，不是给玩家看的关卡。
      // 页里要开就写 autoMissions: 4（最多四个参数，各压到底/推到头一次）。
      var take = cfg.autoMissions === true ? 4 : ((cfg.autoMissions | 0) || 0);
      // 时长不能自己拍：手写任务跑 4200 tick 才出数，自动诊断跑 600 tick 就是「什么都没发生」，
      // 两边读数都等于 0，诊断会一律报「没接上」——那是尺子太短，不是参数没接。
      var tk = cfg.autoTicks || Math.min.apply(null, [4200].concat((cfg.missions || []).map(function (m) { return m.ticks || 600; })));
      ps.slice(0, take).forEach(function (p) {
        [['lo', p.min, '压到底'], ['hi', p.max, '推到头']].forEach(function (q) {
          AUTOS.push({
            k: 'auto_' + p.k + '_' + q[0], auto: true,
            name: '把「' + (p.name || p.k) + '」' + q[2] + '，读数必须变',
            paramLabel: (p.name || p.k) + (q[0] === 'lo' ? '↓' : '↑'),
            goalText: '这一跑的指标要与默认参数那一跑不同（参数真接进模拟）',
            params: (function () { var o = {}; o[p.k] = q[1]; return o; })(),
            ticks: tk, vs: true,
            goal: function (m, _P, base) {
              if (!base) return { ok: false, stars: 0, why: '没拿到默认那一跑的读数' };
              var ks = Object.keys(m || {}).filter(function (k) { return typeof m[k] === 'number' && typeof base[k] === 'number'; });
              var diff = [];
              ks.forEach(function (k) {
                var eps = Math.max(1e-6, Math.abs(base[k]) * 0.005);
                if (Math.abs(m[k] - base[k]) > eps) diff.push(k);
              });
              if (!diff.length) return { ok: false, stars: 0, why: '读数与默认那一跑完全一致：可能这个参数没接进模拟，也可能这一档已经饱和' };
              return { ok: true, stars: diff.length >= 2 ? 2 : 1, why: diff.slice(0, 3).join('/') + ' 变了' };
            }
          });
        });
      });
    })();
    function defs() { return (cfg.missions || []).slice(); }   // 任务进度只算手写的那几件；接线诊断另算
    // 默认参数那一跑的读数，按 ticks 缓存一次：自动任务都拿它当对照
    lab.baselineOf = function (n) {
      if (lab._base && lab._base.n === n) return lab._base.m;
      var keep = lab.params_();
      lab.resetDefaults();
      var s = lab.run(n);
      lab.pick(keep);
      lab._base = { n: n, m: s.m || {} };
      return lab._base.m;
    };
    lab.missionDefs = function () { return defs(); };
    // 接线诊断：不占任务进度，单独一组「参数到底接没接进模拟」的自检
    lab.autoDefs = function () { return AUTOS.slice(); };
    lab.autoState = function () {
      return { total: AUTOS.length, list: AUTOS.map(function (a) {
        var r = lab.missions[a.k] || null;
        return { k: a.k, name: a.name, ok: !!(r && r.stars > 0), why: (r && r.why) || '' };
      }) };
    };
    lab.playAuto = function (k) {
      var def = AUTOS.filter(function (a) { return a.k === k; })[0];
      if (!def) return null;
      var _lift = SPLIT.lift; SPLIT.lift = true;
      var keep = lab.params_();
      var base = lab.baselineOf(def.ticks || 900);
      lab.pick(def.params); apply();
      var s = lab.run(def.ticks || 900);
      var g = null;
      try { g = def.goal(s.m || {}, P, base) || null; } catch (e) { g = { ok: false, stars: 0, why: 'judge-err' }; }
      lab.pick(keep);
      var stars = (g && g.stars) | 0;
      var rec = lab.missions[def.k] || { stars: 0, tries: 0 };
      rec.tries = (rec.tries | 0) + 1; rec.stars = Math.max(rec.stars | 0, stars); rec.why = (g && g.why) || '';
      lab.missions[def.k] = rec; saveMissions();
      SPLIT.lift = _lift;
      return { k: def.k, ok: !!(g && g.ok), why: (g && g.why) || '', m: s.m };
    };
    lab.playAutos = function () { return AUTOS.map(function (a) { return lab.playAuto(a.k); }); };
    lab.missionList = function () {
      return defs().map(function (m, i) {
        var r = lab.missions[m.k] || null;
        return { i: i, k: m.k, name: m.name, brief: m.brief, goal: m.goalText || '', best: r ? r.stars : 0, done: !!(r && r.stars > 0), tries: r ? r.tries : 0 };
      });
    };
    // 跑一局判定任务：切到任务自带参数 → 跑 → 读指标 → 按 goal 判等级
    lab.play = function (k) {
      var def = defs().filter(function (m) { return m.k === k || m.name === k; })[0];
      if (!def) return null;
      var _lift = SPLIT.lift; SPLIT.lift = true;
      if (def.params) lab.pick(def.params);
      lab.auto = !!def.auto;
      apply();
      var n = def.ticks || 600;
      var base = def.vs ? lab.baselineOf(n) : null;
      var s = lab.run(n);
      var g = null;
      try { g = def.goal(s.m || {}, P, base) || null; } catch (e) { g = { ok: false, stars: 0, why: 'judge-err:' + (e && e.message) }; }
      var stars = (g && g.stars) | 0;
      var rec = lab.missions[def.k] || { stars: 0, tries: 0, m: {} };
      rec.tries = (rec.tries | 0) + 1;
      if (stars > (rec.stars | 0)) { rec.stars = stars; rec.m = s.m; rec.at = Date.now(); }
      lab.missions[def.k] = rec;
      saveMissions();
      SPLIT.lift = _lift;
      lab.lastVerdict = { k: def.k, stars: stars, why: (g && g.why) || '' };
      lab.repaint();
      return { k: def.k, stars: stars, best: rec.stars, ok: !!(g && g.ok), why: (g && g.why) || '', m: s.m };
    };
    lab.playAll = function () {
      var out = [];
      defs().forEach(function (m) { out.push(lab.play(m.k)); });
      return out;
    };
    lab.progress = function () {
      var ds = defs();
      var got = ds.filter(function (m) { return ((lab.missions[m.k] || {}).stars | 0) > 0; }).length;
      var stars = ds.reduce(function (a, m) { return a + ((lab.missions[m.k] || {}).stars | 0); }, 0);
      return { total: ds.length, done: got, stars: stars, max: ds.length * 3 };
    };

    lab.slotNames = function () { return Object.keys(lab.slots); };
    lab.compare = function (a, b) {
      var A = lab.slots[a || 'a'], B = lab.slots[b || 'b'];
      if (!A || !B) return null;
      var keys = {}, diff = {}, out = {};
      [A.m || {}, B.m || {}].forEach(function (m) { Object.keys(m).forEach(function (k) { keys[k] = 1; }); });
      Object.keys(keys).forEach(function (k) {
        var x = num((A.m || {})[k]), y = num((B.m || {})[k]);
        if (x === null || y === null) return;
        out[k] = [x, y];
        if (x !== y) diff[k] = [x, y, +(y - x).toFixed(3)];
      });
      return { a: out, diff: diff, changed: Object.keys(diff).length, pa: A.p, pb: B.p };
    };

    /* ---------------- 座位 API ---------------- */
    lab.split = function (o) {
      o = o || {};
      var ks = Object.keys(P);
      var a = (o.a || []).filter(function (k) { return k in P; });
      var b = (o.b || []).filter(function (k) { return k in P; });
      if (!a.length && !b.length) {
        var half = Math.floor(ks.length / 2);
        if (half < 1 || ks.length < 2) { SPLIT.on = false; SPLIT.a = []; SPLIT.b = []; return lab.splitState(); }
        a = ks.slice(0, half); b = ks.slice(half);
      }
      SPLIT.on = true; SPLIT.a = a; SPLIT.b = b; SPLIT.me = o.me || 'A';
      return lab.splitState();
    };
    lab.seat = function (name) {
      SPLIT.me = (name === 'A' || name === 'B') ? name : '';
      return lab.splitState();
    };
    lab.splitOff = function () {
      var was = SPLIT.on;
      SPLIT.on = false; SPLIT.me = ''; SPLIT.a = []; SPLIT.b = []; SPLIT.denied = '';
      return { wasOn: was };
    };
    lab.splitState = function () {
      return { on: SPLIT.on, me: SPLIT.me, a: SPLIT.a.slice(), b: SPLIT.b.slice(),
               own: seatKeys(SPLIT.me).slice(), blocked: SPLIT.blocked, denied: SPLIT.denied, moved: SPLIT.moved };
    };
    /* 自测：座位真分开——自己那半能推、别人那半推不动、抬闸后又能推 */
    lab.splitTest = function () {
      var out = { ok: false, kind: 'split' };
      var keep = lab.params_(), st0 = { on: SPLIT.on, a: SPLIT.a.slice(), b: SPLIT.b.slice(), me: SPLIT.me };
      try {
        var ks = Object.keys(P);
        if (ks.length < 2) { out.why = '参数少于两个，切不开'; return out; }
        lab.split({});
        var kA = SPLIT.a[0], kB = SPLIT.b[0];
        var vA0 = P[kA], vB0 = P[kB];
        var step = function (k) {
          var p = (cfg.params || []).filter(function (x) { return x.k === k; })[0] || {};
          var d = (typeof p.step === 'number' && p.step > 0) ? p.step : 1;
          var v = P[k] + d;
          if (typeof p.max === 'number' && v > p.max) v = P[k] - d;
          return v;
        };
        lab.seat('A');
        var b0 = SPLIT.blocked;
        lab.set(kA, step(kA));
        out.aMoved = (P[kA] !== vA0);
        var vB_before = P[kB];
        lab.set(kB, step(kB));
        out.otherBlocked = (P[kB] === vB_before) && (SPLIT.blocked === b0 + 1);
        out.denied = SPLIT.denied;
        lab.seat('B');
        lab.set(kB, step(kB));
        out.bMoved = (P[kB] !== vB_before);
        lab.splitOff();
        var vA2 = P[kA];
        lab.set(kA, step(kA));
        out.freeAfterOff = (P[kA] !== vA2);
        out.ok = !!(out.aMoved && out.otherBlocked && out.bMoved && out.freeAfterOff);
      } catch (e) { out.err = String((e && e.message) || e); }
      lab.pick(keep);
      SPLIT.on = st0.on; SPLIT.a = st0.a; SPLIT.b = st0.b; SPLIT.me = st0.me;
      return out;
    };

    /* ---------------- 面板：真滑杆，不是截图 ---------------- */
    lab.mount = function () {
      try {
        if (!document || !document.body || typeof document.createElement !== 'function') return false;
        if (document.getElementById('lab-' + id)) return true;
        var box = document.createElement('div');
        box.id = 'lab-' + id;
        box.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:60;width:268px;max-height:70vh;overflow:auto;'
          + 'background:rgba(9,13,17,.94);border:1px solid #24313d;border-radius:12px;color:#dbe7f2;'
          + 'font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;box-shadow:0 10px 30px rgba(0,0,0,.45)';
        var head = document.createElement('div');
        head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-bottom:1px solid #1e2a35;cursor:pointer';
        head.innerHTML = '<b style="color:#35e0c8">实验台</b><span style="color:#6b7884">' + lab.title + ' ▾</span>';
        var body = document.createElement('div');
        body.style.cssText = 'padding:8px 10px 12px';
        box.appendChild(head); box.appendChild(body);

        var row = function (label) {
          var d = document.createElement('div');
          d.style.cssText = 'display:flex;justify-content:space-between;color:#8b98a5;margin:6px 0 2px';
          d.textContent = label;
          return d;
        };

        var seatBox = document.createElement('div');
        seatBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 6px;padding:6px 0;border-bottom:1px dashed #1e2a35';
        body.appendChild(seatBox);
        lab._seatBox = seatBox;
        lab.flashSeat = function () {
          if (!seatBox) return;
          seatBox.style.transition = 'none';
          seatBox.style.background = 'rgba(255,95,109,.18)';
          setTimeout(function () { seatBox.style.background = 'transparent'; }, 220);
        };
        lab.renderSeat = function () {
          if (!seatBox) return;
          var st = lab.splitState();
          seatBox.innerHTML = '';
          var lab1 = document.createElement('span');
          lab1.style.cssText = 'color:#6f8494;font:11px ui-monospace,monospace';
          lab1.textContent = st.on
            ? ('座位 ' + (st.me || '—') + '：' + (st.own.length ? st.own.join(' ') : '没选') + ' · 拦 ' + st.blocked)
            : '单机 · 整排都归你';
          seatBox.appendChild(lab1);
          if (st.on) {
            var note = document.createElement('span');
            note.style.cssText = 'flex:1 0 100%;color:#5f7688;font:11px ui-monospace,monospace';
            note.textContent = '两人玩：一屏两个座位，各管一半滑杆；想跑通得先说「你那边推到底」。';
            seatBox.appendChild(note);
          }
          [['A', '坐 A'], ['B', '坐 B'], ['', '单机']].forEach(function (t) {
            var b = document.createElement('button');
            b.textContent = t[1];
            var on = (t[0] === '' && !st.on) || (st.on && st.me === t[0] && t[0] !== '');
            b.style.cssText = 'background:' + (on ? '#1d3a35' : '#16212b') + ';color:' + (on ? '#8ff0dd' : '#cfe3f1')
              + ';border:1px solid #26333f;border-radius:999px;padding:2px 8px;cursor:pointer;font:11px ui-monospace,monospace';
            b.addEventListener('click', function () {
              if (t[0] === '') { lab.splitOff(); } else { if (!st.on) lab.split({ me: t[0] }); else lab.seat(t[0]); }
              lab.renderSeat(); lab.syncSeatRows();
            });
            seatBox.appendChild(b);
          });
        };
        lab.syncSeatRows = function () {
          var st = lab.splitState();
          (lab._rows || []).forEach(function (row) {
            var mine = !st.on || !st.me || st.own.indexOf(row.k) >= 0;
            row.r.disabled = !mine;
            row.r.style.opacity = mine ? '1' : '.32';
            row.head.style.opacity = mine ? '1' : '.45';
            row.head.title = mine ? '' : '这一格归另一个座位';
          });
        };

        (cfg.params || []).forEach(function (p) {
          var wrap = document.createElement('div');
          var head2 = row(p.name);
          var val = document.createElement('span');
          val.style.color = '#35e0c8';
          val.textContent = String(P[p.k]);
          head2.appendChild(val);
          var r = document.createElement('input');
          r.type = 'range'; r.min = p.min; r.max = p.max; r.step = p.step || 1; r.value = P[p.k];
          r.style.cssText = 'width:100%;accent-color:#35e0c8';
          r.addEventListener('input', function () {
            if (!seatAllows(p.k)) {          /* 这不是你这半：滑杆自己弹回去 */
              r.value = P[p.k];
              lab.flashSeat();
              return;
            }
            P[p.k] = +r.value;
            SPLIT.moved++;
            val.textContent = String(+r.value);
            apply();
          });
          wrap.appendChild(head2); wrap.appendChild(r);
          lab._rows = lab._rows || [];
          lab._rows.push({ k: p.k, r: r, head: head2, val: val });
          body.appendChild(wrap);
        });

        var chips = document.createElement('div');
        chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0';
        (cfg.presets || []).forEach(function (pr) {
          var b = document.createElement('button');
          b.textContent = pr.name;
          b.style.cssText = 'background:#16212b;color:#cfe3f1;border:1px solid #26333f;border-radius:999px;padding:3px 9px;cursor:pointer;font:inherit';
          b.addEventListener('click', function () { lab.preset(pr.k || pr.name); lab.repaint(); });
          chips.appendChild(b);
        });
        body.appendChild(chips);

        var btns = document.createElement('div');
        btns.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
        var mk = function (t, fn, tone) {
          var b = document.createElement('button');
          b.textContent = t;
          b.style.cssText = 'background:' + (tone || '#16212b') + ';color:#dbe7f2;border:1px solid #26333f;border-radius:8px;padding:4px 9px;cursor:pointer;font:inherit';
          b.addEventListener('click', fn);
          btns.appendChild(b);
          return b;
        };
        var msBox = document.createElement('div');
        msBox.style.cssText = 'margin:0 0 8px;color:#9fb3c4;white-space:pre-wrap;font-size:12px';
        body.appendChild(msBox);
        lab._msBox = msBox;
        var ms = document.createElement('div');
        ms.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px';
        defs().forEach(function (m) {
          var r = lab.missions[m.k] || {};
          var b = document.createElement('button');
          b.textContent = ((r.stars | 0) > 0 ? '★'.repeat(r.stars | 0) + ' ' : '') + m.name;
          b.style.cssText = 'background:' + ((r.stars | 0) > 0 ? '#1d3a35' : '#16212b') + ';color:#dbe7f2;border:1px solid #26333f;border-radius:8px;padding:4px 9px;cursor:pointer;font:inherit';
          b.addEventListener('click', function () { lab.play(m.k); });
          ms.appendChild(b);
        });
        body.appendChild(ms);
        // 接线诊断：不占上面四件事的进度，单独一行小按钮。按下去就为「这个参数到底接没接进模拟」取证
        var ax = document.createElement('div');
        ax.style.cssText = 'margin:0 0 8px;color:#7d8f9f;font-size:12px';
        ax.textContent = '接线诊断：' + (function () { var a = lab.autoState(); var ok = a.list.filter(function (x) { return x.ok; }).length; return ok + '/' + a.total + ' 项（参数压到底/推到头，读数没变就是没接上或已饱和）'; })();
        body.appendChild(ax);
        var axBox = document.createElement('div');
        axBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px';
        AUTOS.forEach(function (m) {
          var r = lab.missions[m.k] || {};
          var b = document.createElement('button');
          b.textContent = ((r.stars | 0) > 0 ? '✓ ' : '') + (m.paramLabel || m.name);
          b.title = m.name;
          b.style.cssText = 'background:' + ((r.stars | 0) > 0 ? '#1d3a35' : '#141d26') + ';color:#9fb3c4;border:1px solid #26333f;border-radius:8px;padding:2px 7px;cursor:pointer;font:inherit;font-size:11px';
          b.addEventListener('click', function () { lab.playAuto(m.k); lab.repaint(); });
          axBox.appendChild(b);
        });
        if (AUTOS.length) body.appendChild(axBox);
        mk('跑一组', function () { lab.run(600); lab.repaint(); });
        mk('存 A', function () { lab.save('a'); lab.repaint(); });
        mk('存 B', function () { lab.save('b'); lab.repaint(); });
        mk('对照', function () { lab.repaint(true); }, '#1d3a35');
        mk('载回 A', function () { lab.load('a'); lab.repaint(); });
        body.appendChild(btns);

        var table = document.createElement('div');
        table.style.cssText = 'margin-top:8px;color:#9fb3c4;white-space:pre-wrap';
        body.appendChild(table);
        lab._table = table;
        lab._valSpans = {};

        head.addEventListener('click', function () {
          body.style.display = body.style.display === 'none' ? 'block' : 'none';
        });
        document.body.appendChild(box);
        lab._box = box;
        lab.mountOk = true;
        try { lab.renderSeat(); lab.syncSeatRows(); } catch (e) {}
        lab.repaint();
        return true;
      } catch (e) { lab.mountErr = String(e && e.message || e); return false; }
    };

    lab.repaint = function (withCompare) {
      try {
        if (!lab._table) return;
        var l = lab.last;
        var lines = [];
        if (l) {
          lines.push('这一组指标：' + Object.keys(l.m).map(function (k) { return k + '=' + Math.round(l.m[k] * 1000) / 1000; }).join(' · '));
        }
        if (withCompare || (lab.slots.a && lab.slots.b)) {
          var c = lab.compare('a', 'b');
          if (c) lines.push('A→B 差 ' + c.changed + ' 项：' + Object.keys(c.diff).map(function (k) { return k + ' ' + c.diff[k][0] + '→' + c.diff[k][1]; }).join(' · '));
          else lines.push('还没有 A / B 两组');
        }
        var pg = lab.progress();
        if (pg.total) lines.push('任务 ' + pg.done + '/' + pg.total + ' 过 · 星 ' + pg.stars + '/' + pg.max +
          (lab.lastVerdict ? '\n上一判：' + lab.lastVerdict.k + ' → ' + (lab.lastVerdict.stars ? '★' + lab.lastVerdict.stars : '没过') + (lab.lastVerdict.why ? '（' + lab.lastVerdict.why + '）' : '') : ''));
        lab._table.textContent = lines.join('\n');
        // 滑杆位置跟着载入/预设一起动，别让面板显示和真值脱钩
        var rs = lab._box ? lab._box.querySelectorAll('input[type=range]') : [];
        for (var i = 0; i < rs.length && i < (cfg.params || []).length; i++) {
          rs[i].value = P[(cfg.params || [])[i].k];
        }
      } catch (e) {}
    };

    apply();

    /* ---------------- 钩子：create 时就自动装上 ---------------- */
    window.__labKit = VERSION;
    window.__labId = id;
    window.__labParams = function () { return lab.params_(); };
    window.__labSet = function (k, v) { return lab.set(k, v); };
    window.__labPreset = function (n) { return lab.preset(n); };
    window.__labPresetNames = function () { return (cfg.presets || []).map(function (x) { return x.k || x.name; }); };
    // 对照跑要不要带托管：A/B 是「比参数」，不是「比手速」，托管让指标真的动起来
    window.__labAuto = function (on) { lab.auto = !!on; return lab.auto; };
    window.__labFlat = function () { return lab.flat(); };
    window.__labAutos = function () { return lab.autoState(); };
    window.__labPlayAutos = function () { return lab.playAutos(); };
    window.__labRun = function (n) { var s = lab.run(n); return s; };
    window.__labSave = function (slot) { return lab.save(slot || 'a'); };
    window.__labLoad = function (slot) { return lab.load(slot || 'a'); };
    window.__labSlots = function () { return lab.slotNames(); };
    window.__labCompare = function (a, b) { return lab.compare(a, b); };
    window.__labPanel = function () { return !!(lab.mountOk || lab._box); };
    window.__labMount = function () { return lab.mount(); };
    window.__labReset = function () { return lab.resetDefaults(); };
    window.__labMissions = function () { return lab.missionList(); };
    window.__labPlay = function (k) { return lab.play(k); };
    window.__labPlayAll = function () { return lab.playAll(); };
    window.__labProgress = function () { return lab.progress(); };
    window.__labSplit = function (o) { return lab.split(o); };
    window.__labSeat = function (n) { return lab.seat(n); };
    window.__labSplitOff = function () { return lab.splitOff(); };
    window.__labSplitState = function () { return lab.splitState(); };
    window.__labSplitTest = function () { return lab.splitTest(); };
    window.__labObj = function () { return lab; };
    window.__labInterpret = function () {
      // 这组参数意味着什么——死读数字不算，要能读出后果
      try { return (cfg.interpret && cfg.interpret(P, lab.last && lab.last.m)) || null; } catch (e) { return null; }
    };

    try { lab.mount(); } catch (e) {}
    return lab;
  }

  window.LabKit = { version: VERSION, create: create };
})();
