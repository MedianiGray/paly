(function () {
  'use strict';

  /* ================= 常量 ================= */
  var W = 640, H = 360;                  // 逻辑画布
  var FOV = 66 * Math.PI / 180;          // 视场
  var COLS = 320;                        // 每 2px 一根射线
  var COLW = W / COLS;
  var GW = 32, GH = 32;                  // 网格边长（格）
  var PR = 0.26;                         // 玩家半径（格）
  var MAXD = 26;                         // 最远可见距离

  var SPD = 3.05;                        // 走速 格/秒
  var SPD_BACK = 2.25;
  var TURN = 2.75;                       // 转身 rad/秒
  var ACC = 15;                          // 起停加速度
  var BOB = 5.6;                         // 走路上下浮

  var MAG = 8;                           // 弹夹
  var FIRE_COOL = 0.24;
  var RELOAD_T = 1.05;
  var BULLET_SPD = 26;                   // 弹速（格/秒）
  var BULLET_LIFE = 1.4;

  var HIT_R = 0.34;                      // 敌人被弹半径
  var PLAYER_H = 0.62;                   // 眼高相对墙高

  var KILL_PTS = 120;
  var ACC_BONUS = 220;                   // 命中率 ≥ 78%
  var TIME_BONUS = 180;                  // ≤ 55s，逐秒递减
  var CLEAN_BONUS = 320;                 // 零受伤
  var PER_MAX = 1900;

  var SKEY = 'paly_sweep_v1';
  var RUNS_KEY = 'paly.sweep.runs';
  var RUNS_MAX = 5;

  var RANKS = [
    [0, 'ROOKIE', '新兵'],
    [700, 'STEADY', '稳手'],
    [1700, 'SHARP', '快枪'],
    [3100, 'DEADEYE', '神射'],
    [5000, 'GODLIKE', '非凡'],
    [7600, 'INVINCIBLE', '不可战胜']
  ];

  /* ================= 章节 ================= */
  var CH_N = 3, LV_PER_CH = 4;
  var CHAPTERS = [
    {
      key: 'workshop', name: '厂房', n: '第 1 章', tip: '厂房里箱子多，先看拐角。',
      wall: ['#5a7d9e', '#3d5972'], floor: '#263544', ceil: '#111b26',
      fog: 'rgba(10,16,24,', accent: '#7cc4ff', seeds: 3
    },
    {
      key: 'duct', name: '管道', n: '第 2 章', tip: '管道窄，退不了就别乱开枪。',
      wall: ['#8a5a44', '#5e3b2c'], floor: '#33241d', ceil: '#1b1310',
      fog: 'rgba(24,14,10,', accent: '#ff9b6b', seeds: 4
    },
    {
      key: 'core', name: '核心', n: '第 3 章', tip: '核心层不留活口，包括你。',
      wall: ['#6b4f96', '#48346a'], floor: '#2a1e3a', ceil: '#171024',
      fog: 'rgba(18,10,28,', accent: '#b78cff', seeds: 5
    }
  ];

  /* ================= 敌人 ================= */
  var FOES = {
    grunt: { hp: 2, spd: 1.35, r: 0.30, h: 0.78, dmg: 12, cd: 0.9, melee: true, pts: 1 },
    spitter: { hp: 2, spd: 0.95, r: 0.28, h: 0.82, dmg: 9, cd: 1.7, melee: false, pts: 1 },
    brute: { hp: 5, spd: 0.78, r: 0.42, h: 1.12, dmg: 22, cd: 1.2, melee: true, pts: 3 },
    boss: { hp: 18, spd: 0.92, r: 0.62, h: 1.55, dmg: 18, cd: 0.75, melee: false, pts: 8 }
  };

  /* ================= 成就 ================= */
  var ACHS = [
    { id: 'first', n: '第一枪', d: '打中第一个', on: 0 },
    { id: 'one', n: '一枪一个', d: '连续 5 枪命中且不空', on: 0 },
    { id: 'clean', n: '一手不抖', d: '整层零受伤', on: 0 },
    { id: 'noreload', n: '一夹清完', d: '单层只用一夹子弹', on: 0 },
    { id: 'half', n: '半夹够用', d: '单层命中率 100%（至少 6 枪）', on: 0 },
    { id: 'fast', n: '三十秒', d: '30 秒内清空一层', on: 0 },
    { id: 'ch1', n: '出厂门', d: '打通第 1 章', on: 0 },
    { id: 'ch3', n: '到底', d: '打通全部三章', on: 0 },
    { id: 'kill100', n: '一百个', d: '累计击杀 100', on: 0 },
    { id: 'fearless', n: '不躲', d: '零受伤打完一章', on: 0 }
  ];

  /* ================= 图鉴 ================= */
  var CODEX = [
    { id: 'f_grunt', n: '杂兵', d: '直冲，贴脸就打。两枪倒。', on: 0 },
    { id: 'f_spitter', n: '酸鬼', d: '隔空吐，站着不动最危险。', on: 0 },
    { id: 'f_brute', n: '铁桶', d: '五枪不倒，走得慢，撞上就疼。', on: 0 },
    { id: 'f_boss', n: '看门的', d: '一层一个，血厚，吐三口。', on: 0 },
    { id: 't_wall', n: '砖墙', d: '挡子弹也挡视线。', on: 0 },
    { id: 't_grate', n: '铁栅', d: '看得穿，打不穿。', on: 0 },
    { id: 't_door', n: '门', d: '清空之前是锁的。', on: 0 },
    { id: 't_exit', n: '出口', d: '清完就亮，站上去过层。', on: 0 }
  ];

  /* ================= 存档 ================= */
  var store = {
    get: function (k) {
      try { var v = localStorage.getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return null; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
    },
    del: function (k) { try { localStorage.removeItem(k); return true; } catch (e) { return false; } }
  };

  var SAVE = {
    best: 0, clears: {}, chStars: [0, 0, 0], abil: {},
    kills: 0, shots: 0, hits: 0, falls: 0, plays: 0,
    achs: {}, codex: {}, runs: []
  };

  function loadSave() {
    var s = store.get(SKEY);
    if (!s || typeof s !== 'object') return;
    SAVE.best = +s.best || 0;
    if (s.clears && typeof s.clears === 'object') SAVE.clears = s.clears;
    if (Array.isArray(s.chStars)) for (var i = 0; i < CH_N; i++) SAVE.chStars[i] = +s.chStars[i] || 0;
    if (s.achs && typeof s.achs === 'object') SAVE.achs = s.achs;
    if (s.codex && typeof s.codex === 'object') SAVE.codex = s.codex;
    SAVE.kills = +s.kills || 0; SAVE.shots = +s.shots || 0; SAVE.hits = +s.hits || 0;
    SAVE.falls = +s.falls || 0; SAVE.plays = +s.plays || 0;
    var rr = store.get(RUNS_KEY);
    if (Array.isArray(rr)) SAVE.runs = rr.slice(0, 5);
  }

  function saveSave() { store.set(SKEY, SAVE); }

  function pushRun(score) {
    if (!(score > 0)) return;
    var arr = SAVE.runs.slice();
    arr.push({ s: score, t: Date.now() });
    arr.sort(function (a, b) { return b.s - a.s; });
    SAVE.runs = arr.slice(0, 5);
    store.set(RUNS_KEY, SAVE.runs);
  }

  function unlockAch(id) {
    if (SAVE.achs[id]) return false;
    SAVE.achs[id] = 1;
    for (var i = 0; i < ACHS.length; i++) if (ACHS[i].id === id) ACHS[i].on = 1;
    saveSave();
    return true;
  }

  function unlockCodex(id) {
    if (SAVE.codex[id]) return false;
    SAVE.codex[id] = 1;
    for (var i = 0; i < CODEX.length; i++) if (CODEX[i].id === id) CODEX[i].on = 1;
    saveSave();
    return true;
  }

  function rankOf(score) {
    var r = RANKS[0];
    for (var i = 0; i < RANKS.length; i++) if (score >= RANKS[i][0]) r = RANKS[i];
    return r;
  }

  /* ================= 工具 ================= */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sign(v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); }
  function normAng(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function angDiff(a, b) { return normAng(a - b); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }

  function hash(n) {
    n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4);
    n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15);
    return n >>> 0;
  }
  function mkRand(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  function pick(rnd, arr) { return arr[(rnd() * arr.length) | 0]; }
  function irange(rnd, a, b) { return a + ((rnd() * (b - a + 1)) | 0); }
