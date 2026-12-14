/* =====================================================================
   上行 · 引擎
   一条线：一直往上跳。所有画面、声音、关卡都是现算的，没有任何外部素材。
   结构：
     1. 常量与调参
     2. 五章定义（配色 / 地形风格 / 难度曲线 / Boss）
     3. 成就 30 条 / 图鉴 14 条
     4. 存档（本机）
     5. 关卡生成（种子驱动，同样的种子永远长出同一座塔）
     6. 物理（自写，固定步长）
     7. 渲染 / 音频 / UI / 主循环
     8. 验收台（window.__audit）
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     1. 常量与调参
     ------------------------------------------------------------------ */
  var TILE = 32;                 // 一格 32px
  var VW = 480;                  // 画布逻辑宽
  var VH = 720;                  // 画布逻辑高
  var COLS = 22;                 // 房间宽 22 格 = 704px，横向滚动
  var WORLD_W = COLS * TILE;

  var FIXED_DT = 1 / 120;        // 固定步长
  var MAX_FRAME = 0.1;           // 单帧最多补 0.1s

  var P = {
    gravity: 2300,
    gravityDash: 0,
    maxFall: 1250,
    runSpeed: 248,
    accel: 2600,
    decel: 3000,
    airAccel: 1800,
    airDecel: 900,
    jumpV: -742,                 // 满跳约 3.7 格
    jumpCut: -300,               // 松手截断
    coyote: 0.095,               // 土狼时间
    buffer: 0.115,               // 跳跃缓冲
    doubleV: -650,
    wallVx: 292,
    wallVy: -628,
    wallStick: 0.09,             // 贴墙锁定
    dashSpeed: 588,
    dashTime: 0.135,
    dashCool: 0.22,              // 落地后多久恢复
    slopeNudge: 3,
    bounceV: -880,
    crumbleDelay: 0.42,
    terminalVy: 1300
  };

  // 角色尺寸（比一格窄，方便钻缝）
  var PW = 20, PH = 26;

  var RANKS = [
    [0,    'WARMUP',    '刚热手'],
    [90,   'CLIMBER',   '会爬了'],
    [180,  'STEADY',    '稳'],
    [280,  'SHARP',     '利落'],
    [380,  'CLEAN',     '干净'],
    [470,  'ARTIST',    '艺术'],
    [540,  'GODLIKE',   '神了'],
    [640,  'INVINCIBLE','不可战胜']
  ];
  var STAR_PTS = 12;             // 每颗星
  var GEM_PTS = 30;              // 每颗宝石
  var CLEAR_PTS = 40;            // 过关底分
  var NOHIT_PTS = 25;            // 无伤加成
  var SPEED_PTS = 20;            // 限时加成
  var PER_MAX = CLEAR_PTS + NOHIT_PTS + SPEED_PTS + STAR_PTS * 3 + GEM_PTS * 2;

  /* ------------------------------------------------------------------
     2. 五章定义
     每章改变：天空、平台材质、危险种类、敌人组合、Boss
     ------------------------------------------------------------------ */
  var CHAPTERS = [
    {
      n: 1, key: 'stone', name: '石阶', sub: '先学会怎么落',
      sky: ['#0a0d14', '#121a28'], accent: '#7cc4ff',
      rows: [22, 24], bg: 'stars', hazardRate: 0.18, enemyRate: 0.10,
      kinds: ['solid', 'solid', 'solid', 'oneway'],
      enemies: ['walker'],
      boss: 'warden',
      tip: '按住空格跳得更高，松开立刻开始下落。'
    },
    {
      n: 2, key: 'rust', name: '锈铁', sub: '墙是路，不是挡',
      sky: ['#0c0a10', '#1c1512'], accent: '#ffa06b',
      rows: [26, 30], bg: 'grid', hazardRate: 0.26, enemyRate: 0.16,
      kinds: ['solid', 'oneway', 'crumble', 'solid'],
      enemies: ['walker', 'flyer'],
      boss: 'anvil',
      tip: '贴住墙再按跳，能蹬一次；蹬完还能再接二段跳。'
    },
    {
      n: 3, key: 'ice', name: '霜井', sub: '冲出去，别停',
      sky: ['#080c14', '#0f1a2a'], accent: '#9fe8ff',
      rows: [30, 34], bg: 'aurora', hazardRate: 0.32, enemyRate: 0.20,
      kinds: ['solid', 'oneway', 'ice', 'crumble', 'move'],
      enemies: ['walker', 'flyer', 'jumper'],
      boss: 'glacier',
      tip: '冲刺只给一次，落地才恢复。冰面刹不住，提前松手。'
    },
    {
      n: 4, key: 'void', name: '虚空', sub: '看不见底，就别看',
      sky: ['#07060d', '#140f22'], accent: '#c49bff',
      rows: [34, 38], bg: 'void', hazardRate: 0.40, enemyRate: 0.26,
      kinds: ['solid', 'oneway', 'move', 'crumble', 'bounce'],
      enemies: ['walker', 'flyer', 'jumper', 'chaser', 'shooter'],
      boss: 'eclipse',
      tip: '会追你的东西不绕路，只走最短距离。弹板能把你送上两层。'
    },
    {
      n: 5, key: 'core', name: '塔心', sub: '到顶，然后别回头',
      sky: ['#0d0808', '#231010'], accent: '#ff8f8f',
      rows: [38, 42], bg: 'core', hazardRate: 0.48, enemyRate: 0.32,
      kinds: ['solid', 'oneway', 'move', 'crumble', 'ice', 'bounce'],
      enemies: ['walker', 'flyer', 'jumper', 'chaser', 'shooter', 'turret'],
      boss: 'heart',
      tip: '所有手段都得用上。这一章不给你熟悉的地面。'
    }
  ];
  var CH_N = CHAPTERS.length;
  var LV_PER_CH = 20;
  var LV_N = CH_N * LV_PER_CH;
  var BOSS_LV = LV_PER_CH - 1;      // 每章第 20 关是 Boss

  /* ------------------------------------------------------------------
     3. 成就 30 条
     每条都有可触发的判定，验收台会逐条查"有没有解锁条件"
     ------------------------------------------------------------------ */
  var ACHS = [
    { id: 'first',   t: '第一脚',   d: '完成第一关' },
    { id: 'c1',      t: '爬出石阶', d: '通关第 1 章' },
    { id: 'c2',      t: '铁不会弯', d: '通关第 2 章' },
    { id: 'c3',      t: '霜里不抖', d: '通关第 3 章' },
    { id: 'c4',      t: '敢看下面', d: '通关第 4 章' },
    { id: 'c5',      t: '塔心',     d: '通关第 5 章' },
    { id: 'stars30', t: '三十颗',   d: '累计收集 30 颗星' },
    { id: 'stars90', t: '九十颗',   d: '累计收集 90 颗星' },
    { id: 'stars150',t: '一百五',   d: '累计收集 150 颗星' },
    { id: 'star1',   t: '一颗不落', d: '单关收集全部 3 颗星' },
    { id: 'gems10',  t: '顺手',     d: '累计收集 10 颗宝石' },
    { id: 'gems40',  t: '贪心',     d: '累计收集 40 颗宝石' },
    { id: 'noHit',   t: '一根不碰', d: '整章 20 关零受伤' },
    { id: 'noCrum',  t: '不靠碎砖', d: '一章里一次都没踩碎平台' },
    { id: 'speed1',  t: '快过风',   d: '单关用时不超限时的一半' },
    { id: 'combo20', t: '连二十',   d: '连击达到 20' },
    { id: 'combo50', t: '连五十',   d: '连击达到 50' },
    { id: 'noJump',  t: '只落不跳', d: '连续 8 次落地都不按跳（靠平台接力）' },
    { id: 'doubleFirst', t: '再来一次', d: '第一次用二段跳' },
    { id: 'wallFirst',   t: '靠墙活',   d: '第一次墙蹬' },
    { id: 'dashFirst',   t: '冲出去',   d: '第一次冲刺' },
    { id: 'dashLess',    t: '不冲刺',   d: '一整章没用过冲刺' },
    { id: 'boss1',   t: '守门的',   d: '击败第 1 章 Boss' },
    { id: 'boss5',   t: '全守门的', d: '击败全部 5 个 Boss' },
    { id: 'score500',t: '五百分',   d: '单局拿到 500 分' },
    { id: 'scoreMax',t: '满分',     d: '单关拿到满分' },
    { id: 'allAbil', t: '四件齐',   d: '解锁全部 4 个能力' },
    { id: 'night',   t: '一次不歇', d: '一局连续过 10 关不重开' },
    { id: 'fall100', t: '掉一百次', d: '累计坠落 100 次' },
    { id: 'codex',   t: '都见过',   d: '图鉴 14 条全解锁' }
  ];

  /* ------------------------------------------------------------------
     4. 图鉴 14 条
     ------------------------------------------------------------------ */
  var CODEX = [
    { id: 'p_solid',  t: '实心台', c: '#3b4a63', d: '最普通的地面。四面都挡，能站能顶。' },
    { id: 'p_oneway', t: '单向台', c: '#2f5a7d', d: '只从上面落得住，从下面能穿过去。' },
    { id: 'p_crum',   t: '碎砖',   c: '#7d5a2f', d: '踩上去 0.42 秒后塌。按住的越久它越脆。' },
    { id: 'p_move',   t: '移动台', c: '#2f7d6b', d: '沿固定路线来回。跳上去会跟着走。' },
    { id: 'p_ice',    t: '冰面',   c: '#4f7d9a', d: '摩擦几乎为零，松开方向还会滑一段。' },
    { id: 'p_bounce', t: '弹板',   c: '#7d2f6b', d: '踩上去直接弹两层，按跳还能加成。' },
    { id: 'h_spike',  t: '尖刺',   c: '#ff6b7a', d: '碰到就掉一颗心。静止不动，最好绕。' },
    { id: 'h_saw',    t: '锯',     c: '#ffa06b', d: '沿路线来回，速度比你跑得快一点。' },
    { id: 'h_laser',  t: '激光',   c: '#ffd166', d: '按节奏开合。亮的时候碰不得，灭的时候随便穿。' },
    { id: 'e_walker', t: '石虫',   c: '#8b98a5', d: '在平台上左右走，走到头就转身。' },
    { id: 'e_flyer',  t: '浮蛾',   c: '#9fe8ff', d: '按正弦上下飘，不吃地形。' },
    { id: 'e_chaser', t: '追影',   c: '#c49bff', d: '只走最短距离朝你过来，慢，但不会放弃。' },
    { id: 'e_shot',   t: '掷针',   c: '#ff8f8f', d: '停下来朝你这边打一针，然后歇一会儿。' },
    { id: 'boss',     t: '守顶的', c: '#ffd166', d: '每章第二十关守在顶层。三个形态，打三次。' }
  ];
  var CX_N = CODEX.length;

  /* ------------------------------------------------------------------
     5. 存档
     一个键，一台机器一份。坏了就重来，不联网。
     ------------------------------------------------------------------ */
  var SKEY = 'paly_ascent_v1';
  var RUNS_KEY = 'paly.ascent.runs';   // 专属前五榜，只留五条
  var RUNS_KEY = 'paly.ascent.runs';   // 专属前五榜，只留五条
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  var SAVE = {
    best: 0,            // 单局最高分
    stars: 0,           // 累计星
    gems: 0,            // 累计宝石
    falls: 0,           // 累计坠落
    clears: {},         // 关卡 id → 星级(0..PER_MAX)
    achs: {},           // 成就 id → 1
    codex: {},          // 图鉴 id → 1
    abil: { jump: 1, double: 0, wall: 0, dash: 0 },
    abilSeen: { double: 0, wall: 0, dash: 0 },
    chStars: [0, 0, 0, 0, 0]
  };

  function loadSave() {
    var s = store.get(SKEY);
    if (!s || typeof s !== 'object') return;
    if (typeof s.best === 'number') SAVE.best = s.best;
    if (typeof s.stars === 'number') SAVE.stars = s.stars;
    if (typeof s.gems === 'number') SAVE.gems = s.gems;
    if (typeof s.falls === 'number') SAVE.falls = s.falls;
    if (s.clears && typeof s.clears === 'object') SAVE.clears = s.clears;
    if (s.achs && typeof s.achs === 'object') SAVE.achs = s.achs;
    if (s.codex && typeof s.codex === 'object') SAVE.codex = s.codex;
    if (s.abil && typeof s.abil === 'object') {
      SAVE.abil.jump = 1;
      SAVE.abil.double = s.abil.double ? 1 : 0;
      SAVE.abil.wall = s.abil.wall ? 1 : 0;
      SAVE.abil.dash = s.abil.dash ? 1 : 0;
    }
    if (s.abilSeen && typeof s.abilSeen === 'object') {
      SAVE.abilSeen.double = s.abilSeen.double ? 1 : 0;
      SAVE.abilSeen.wall = s.abilSeen.wall ? 1 : 0;
      SAVE.abilSeen.dash = s.abilSeen.dash ? 1 : 0;
    }
    if (Array.isArray(s.chStars)) for (var i = 0; i < CH_N; i++) SAVE.chStars[i] = +s.chStars[i] || 0;
  }
  function saveSave() { store.set(SKEY, SAVE); }

  function unlockAch(id) {
    if (SAVE.achs[id]) return false;
    for (var i = 0; i < ACHS.length; i++) if (ACHS[i].id === id) {
      SAVE.achs[id] = 1; saveSave(); renderAchs(); toast('成就 · ' + ACHS[i].t); return true;
    }
    return false;
  }
  function unlockCodex(id) {
    if (SAVE.codex[id]) return false;
    SAVE.codex[id] = 1; saveSave(); renderCodex();
    return true;
  }

  /* ------------------------------------------------------------------
     6. 工具
     ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sign(v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); }
  function rnd(n) { return Math.random() * n; }
  function irnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

  // 确定性哈希：同 (seed, salt) 永远同一个数
  function hash(a, b) {
    var h = (a | 0) * 374761393 + (b | 0) * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // 带种子的伪随机序列，保证关卡可复现
  function mkRand(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function irange(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
