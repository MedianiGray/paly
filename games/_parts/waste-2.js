(function () {
  'use strict';

  /* =========================================================
     荒原 · 无尽 —— 常量与数据
     一切都在一个 IIFE 里，只往 window 上挂验收钩子。
     ========================================================= */

  var W = 960, H = 540;              // 逻辑画布
  var CELL = 64;                     // 一格地的世界边长
  var SAVE_KEY = 'paly_waste_v1';
  var RUN_KEY = 'paly.waste.runs';

  /* ---------- 车 ---------- */
  var CAR = {
    len: 46, wid: 26,                // 车身（世界单位）
    wheel: 17,                       // 轮距半宽
    maxSpd: 430,                     // 前进极速
    revSpd: 150,                     // 倒车极速
    accel: 340,                      // 油门加速度
    brake: 560,                      // 刹车减速度
    drag: 0.62,                      // 空气阻力系数（每单位速度）
    roll: 0.55,                      // 滚动阻力
    turnMax: 2.35,                   // 最大转向角速度（rad/s，低速）
    gripBase: 7.4,                   // 侧向抓地
    slipFall: 0.86,                  // 甩尾时抓地衰减
    fuelRate: 0.36,                  // 满油门每秒耗油
    idleRate: 0.04                   // 怠速每秒耗油
  };

  /* ---------- 世界 ---------- */
  var WORLD = {
    radius: 2900,                    // 可行驶半径，出界是软墙
    beaconR: 8,                      // 信标数
    beaconRing: [760, 2680],         // 信标散布的半径区间
    startX: 0, startY: 0,
    fuelCanR: 520,                   // 油桶刷新半径
    fuelCanN: 26,                    // 油桶数
    fogDay: 1, fogNight: 0.44        // 视野半径（倍率）
  };

  /* ---------- 群系 ----------
     grip  抓地（越高越不滑）   roll 滚动阻力   dmg 每秒颠簸伤
     col   底色   col2 暗部   dot 细节色
     */
  var BIOS = [
    { id: 'gravel', name: '砾漠', en: 'GRAVEL',
      grip: 1.00, roll: 1.00, dmg: 0.00,
      col: '#8a7355', col2: '#6b5740', dot: '#a8916f',
      note: '碎石铺的底，抓得住，跑得稳。' },
    { id: 'salt', name: '盐碱', en: 'SALT FLAT',
      grip: 0.52, roll: 0.62, dmg: 0.00,
      col: '#c9c2ae', col2: '#a49d8a', dot: '#e2dccb',
      note: '白得晃眼，滑得像结了冰。' },
    { id: 'dead', name: '枯林', en: 'DEADWOOD',
      grip: 0.88, roll: 1.18, dmg: 0.30,
      col: '#5d5836', col2: '#413d26', dot: '#7a7248',
      note: '枯杆子一根根立着，撞断比绕开便宜。' },
    { id: 'rift', name: '裂谷', en: 'RIFT',
      grip: 0.74, roll: 1.30, dmg: 1.60,
      col: '#4c3a33', col2: '#33251f', dot: '#6b4d40',
      note: '一道道裂缝横着，轮子掉下去就磕一下。' },
    { id: 'ruin', name: '残城', en: 'RUIN',
      grip: 0.93, roll: 1.06, dmg: 0.90,
      col: '#6d655a', col2: '#4d473e', dot: '#8b8274',
      note: '半截墙挡路，钢筋露在外面。' },
    { id: 'oasis', name: '绿洲', en: 'OASIS',
      grip: 0.82, roll: 1.42, dmg: 0.00,
      col: '#4a6b45', col2: '#31492e', dot: '#6d9463',
      note: '唯一有水的地方，也是唯一陷车的地方。' }
  ];

  /* ---------- 光与天 ---------- */
  var SKY = {
    dayLen: 150,                     // 一整昼夜的秒数
    dawn: 0.09, dusk: 0.80,          // 昼夜切换点（0..1）
    stormEvery: 47,                  // 每隔多久起一次沙暴
    stormLen: 14
  };

  /* ---------- 计分 ---------- */
  var SCORE = {
    perBeacon: 420,
    homeBonus: 900,
    spareFuel: 6,                    // 每点剩油
    spareHull: 8,                    // 每点剩车况
    odoPts: 0.09                     // 每公里
  };

  var RANKS = [
    [0, 'PEDESTRIAN', '搭车的'],
    [1600, 'DRIFTER', '跑野的'],
    [3200, 'PATHFINDER', '认路的'],
    [5000, 'SURVEYOR', '量地的'],
    [7000, 'CARTOGRAPHER', '画图的'],
    [9200, 'WASTE LORD', '荒原之主']
  ];

  /* ---------- 成就 ---------- */
  var ACHS = [
    { id: 'a1', n: '第一次点火', d: '把车开出车库' },
    { id: 'a2', n: '第一个信标', d: '点亮任意一处信标' },
    { id: 'a3', n: '四种地貌', d: '一局里开过 4 种地貌' },
    { id: 'a4', n: '六种地貌', d: '一局里开过全部 6 种地貌' },
    { id: 'a5', n: '不刹车过弯', d: '全程不踩刹车跑完 3 公里' },
    { id: 'a6', n: '沙暴里跑', d: '在沙暴里累计跑过 1 公里' },
    { id: 'a7', n: '一滴不剩', d: '油低于 3 点还开回车库' },
    { id: 'a8', n: '铁皮一块没掉', d: '车况 100 回库' },
    { id: 'a9', n: '八个都点亮', d: '一局点亮全部信标' },
    { id: 'a10', n: '天黑前回家', d: '在第一个夜里之前回库' }
  ];

  /* ---------- 工具 ---------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, seed) {
    var h = x * 374761393 + y * 668265263 + seed * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function vnoise(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = smooth(x - xi), yf = smooth(y - yi);
    var a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
    var c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return lerp(lerp(a, b, xf), lerp(c, d, xf), yf);
  }
  function fbm(x, y, seed, oct) {
    var s = 0, amp = 0.5, f = 1;
    for (var i = 0; i < oct; i++) {
      s += vnoise(x * f, y * f, seed + i * 77) * amp;
      amp *= 0.5; f *= 2.03;
    }
    return s;
  }
  function $id(id) { return document.getElementById(id); }
  function setTxt(id, v) { var e = $id(id); if (e) e.textContent = v; }
  function fmt(n, d) {
    d = d || 0;
    var s = n.toFixed(d);
    return s;
  }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function angDiff(a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
