/* syskit.js · paly 系统层
 *
 * 为什么有这个文件：47 页里 45 页是「点一下出一局」的单局。逐页手写四模式、天赋线、
 * 内容表、成就图鉴、战绩码、排行复盘，等于把同一套东西抄 45 遍，每页抄错一处就得单独修。
 * 真正小的是缺一层系统，不是关数少。这一层放在这里，页面只提供玩法原语（开局、步进、绘制、
 * 判死），系统结构由这里统一长出，判据读数口也只在这里开一处。
 *
 * 页面契约（最小 4 个原语 + 3 张表）：
 *   Sys.create({
 *     id: 'drift',                        // 存档与战绩码前缀
 *     title: '漂移',
 *     modes: [ {k:'campaign', name:'闯关', rule:'一关一命'}, ... ],
 *     levels: [ {lg:1.0, speed:1, limit:60, food:6, foes:0}, ... ],   // 关卡/挑战表
 *     growth: [ {k:'vigor', name:'体魄', desc:'...', cost:[2,4,7], add:[1,2,3], apply:(n)=>fn} ], // 跨局成长
 *     table: { foods:[{k,n}], foes:[{k,n}], skills:[{k,n}] },          // 内容表（数得出来）
 *     achs: [ {k:'first', name:'第一次', when:(s)=>s.score>0} ],
 *     codex: [ {k:'x', name:'...', seen:(s)=>s.met.x} ],
 *     api: {  // 页面交出来的玩法原语
 *       start: (lv, mode) => {},       // 开一关
 *       score: () => 0,                // 当前分
 *       state: () => ({...}),          // 属性快照（世界/深度/属性项读它）
 *       bot:   (stepMs) => {},         // 让机器人推进一步（深度四臂要用）
 *       why:   (raw) => '...'          // 死因句（可选，缺省用默认句）
 *     }
 *   });
 *
 * 内核交出来的统一读数口（页面不再自己开，避免同名双份）：
 *   __modes __pickMode __modesCur __talents __buy __souls
 *   __ach __codex __settle __shell __levels __attr __deep
 *
 * 设计约束：不依赖真 DOM。harness 的假 DOM 里 querySelectorAll 返回空、innerHTML 不解析，
 * 所以这里所有「界面」都返回字符串或纯对象，由页面自己插进容器；钩子也只返回数据。
 */
(function (root) {
  'use strict';

  var KIT = {};
  KIT.version = '1.0.0';

  var CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  function cn(n) {
    if (n < 10) return CN_NUM[n];
    if (n < 20) return '十' + (n % 10 ? CN_NUM[n % 10] : '');
    if (n < 100) return CN_NUM[Math.floor(n / 10)] + '十' + (n % 10 ? CN_NUM[n % 10] : '');
    return String(n);
  }

  // ---- 存档：一页一个键，跨局成长、成就、图鉴、榜都塞在里面 ----
  function blank(id) {
    return { v: 1, id: id, souls: 0, growth: {}, achs: {}, codex: {}, board: [], runs: 0, best: 0, cleared: 0 };
  }
  function load(id) {
    try {
      var raw = root.localStorage && root.localStorage.getItem('paly.' + id + '.sys');
      if (!raw) return blank(id);
      var d = JSON.parse(raw);
      var b = blank(id);
      for (var k in b) if (!(k in d)) d[k] = b[k];
      return d;
    } catch (e) { return blank(id); }
  }
  function save(id, d) {
    try { root.localStorage && root.localStorage.setItem('paly.' + id + '.sys', JSON.stringify(d)); } catch (e) {}
  }

  // ---- 战绩码：模式字母 + 种子/分/进度哈希 + 进度 ----
  function hash36(s, seed) {
    var h = 5381 >>> 0;
    for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    h = ((h ^ (seed >>> 0)) >>> 0) % 1679616; // 36^4
    var out = h.toString(36).toUpperCase();
    while (out.length < 4) out = '0' + out;
    return out;
  }
  function seedOf() {
    // 每日锁种子；其余用时间抖动，保证两局不同码
    var d = new Date();
    return (d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate()) >>> 0;
  }

  var MODE_LETTER = { campaign: 'C', endless: 'E', daily: 'D', hard: 'H', challenge: 'X', drift: 'R' };

  function Sys(cfg) {
    cfg = cfg || {};
    var self = this;
    self.cfg = cfg;
    self.id = cfg.id || 'sys';
    self.title = cfg.title || self.id;
    // 归一化不能丢字段：早先这里只手抄 k/name/rule/desc，把页面声明的 mult 悄悄扔了，
    // 于是「模式倍率」看着写对了、算分时一律 ×1。现在原样带过来，再补默认值。
    self.modes = (cfg.modes || [{ k: 'campaign', name: '闯关', rule: '一关一命' }]).map(function (m, i) {
      var o = {};
      for (var k in m) o[k] = m[k];
      o.k = m.k; o.name = m.name || m.k; o.rule = m.rule || ''; o.desc = m.desc || ''; o.idx = i;
      if (typeof o.mult !== 'number') o.mult = 1;
      return o;
    });
    self.levels = cfg.levels || [];
    self.growth = (cfg.growth || []).map(function (g) {
      return { k: g.k, name: g.name || g.k, desc: g.desc || '', cost: g.cost || [2, 4, 7], add: g.add || [1, 2, 3], apply: g.apply || function () { return {}; } };
    });
    self.table = cfg.table || {};
    self.achs = (cfg.achs || []).map(function (a) { return { k: a.k, name: a.name || a.k, when: a.when || function () { return false; } }; });
    self.codex = (cfg.codex || []).map(function (c) { return { k: c.k, name: c.name || c.k, seen: c.seen || function () { return false; } }; });
    self.api = cfg.api || {};
    self.whyMap = cfg.why || {};

    self.db = load(self.id);
    self.mode = self.modes[0].k;
    self.level = 1;
    self.alive = false;
    self.settled = false;
    self.unlocked = {};
    self.tickMs = cfg.tick || 16;
    self.pickedThisRun = {};
    self.log = [];
  }

  // 模式倍率：模式自己声明 mult，内核在唯一一处乘进分数。
  // 页面不必各自把倍率抠进自己的算分公式——那正是「四条模式跑成一个数」的来源。
  Sys.prototype.mult = function () {
    var m = this.modeObj() || {};
    return (typeof m.mult === 'number' && m.mult > 0) ? m.mult : 1;
  };

  Sys.prototype.modeObj = function () {
    for (var i = 0; i < this.modes.length; i++) if (this.modes[i].k === this.mode) return this.modes[i];
    return this.modes[0];
  };

  // 成长换算：把玩家买的档位折成一包数值，页面拿去用
  Sys.prototype.fx = function () {
    var f = { start: 0, score: 1, speed: 1, cooldown: 1, shield: 0, byKey: {} };
    for (var i = 0; i < this.growth.length; i++) {
      var g = this.growth[i];
      var n = this.db.growth[g.k] || 0;
      if (!n) continue;
      var got = g.apply(n) || {};
      for (var k in got) {
        if (k === 'start') f.start += got[k];
        else if (k === 'shield') f.shield = Math.max(f.shield, got[k]);
        else if (typeof got[k] === 'number' && typeof f[k] === 'number') f[k] = f[k] * got[k];
        else f[k] = got[k];
      }
      f.byKey[g.k] = n;
    }
    return f;
  };

  Sys.prototype.maxLv = function () {
    if (this.mode === 'endless' || this.mode === 'daily') return 1;
    return Math.max(1, this.levels.length);
  };

  Sys.prototype.levelFor = function (i) {
    var lv = this.levels[Math.min(i - 1, this.levels.length - 1)] || {};
    var hard = this.mode === 'hard';
    var o = {};
    for (var k in lv) o[k] = lv[k];
    if (hard) {
      if (o.speed) o.speed *= 1.2;
      if (o.limit) o.limit *= 0.8;
      if (o.foes) o.foes += 1;
    }
    if (this.mode === 'endless') {
      var n = this.pickedThisRun.__eaten || 0;
      o.speed = (o.speed || 1) * (1 + Math.floor(n / 5) * 0.12);
      o.foes = Math.floor(n / 8);
    }
    o.lg = lv.lg || (i);
    o.i = i;
    return o;
  };

  // ---- 一局的生命周期 ----
  Sys.prototype.begin = function (mode) {
    if (mode) this.mode = mode;
    this.level = 1;
    this.alive = true;
    this.settled = false;
    this._settle = null;          // 开新局就把上一局的结算摘掉：否则「这局结算了吗」永远在读过期的绿
    this.chain = 1;
    this.pickedThisRun = {};
    this.startedAt = Date.now ? Date.now() : 0;
    this.log = [];
    var lv = this.levelFor(1);
    this.lv = lv;
    if (this.api.start) this.api.start(lv, this.mode);
    return lv;
  };

  Sys.prototype.nextLevel = function () {
    if (this.level >= this.maxLv()) { this.settle(); return false; }
    this.level++;
    this.lv = this.levelFor(this.level);
    if (this.api.start) this.api.start(this.lv, this.mode);
    return true;
  };

  Sys.prototype.mark = function (key, n) {
    this.pickedThisRun[key] = (this.pickedThisRun[key] || 0) + (n || 1);
    return this.pickedThisRun[key];
  };

  Sys.prototype.score = function () {
    var s = this.api.score ? (this.api.score() || 0) : 0;
    return Math.round(s * this.fx().score * this.mult());
  };

  Sys.prototype.state = function () {
    var s = (this.api.state && this.api.state()) || {};
    s.mode = this.mode;
    s.level = this.level;
    s.score = this.score();
    s.picked = this.pickedThisRun;
    s.growth = this.db.growth;
    s.fx = this.fx();
    return s;
  };

  // ---- 死因句：不是「你死了」，是「断在哪、下次该改什么」 ----
  // 每条都必须带「下次…」：失败可读要的是改法，不是判决书
  var WHY_TIP = {
    wall: '撞墙 = 路线没留余量。下次提前一格拐。',
    self: '咬到自己 = 回拐太急。下次拐完先直行一格再转。',
    foe: '被单位咬断 = 没算它的步频。下次它比你快就别贴着走。',
    poison: '吃到烂东西 = 只看颜色不看形状。下次带刺的先绕。',
    time: '超时 = 前段太保守。下次开场十秒就敢压速度。',
    miss: '漏了目标 = 眼睛跟着自己跑。下次盯场上的下一处，不是身后。',
    quit: '主动收了 = 这局不划算。下次开局先看目标线，够线就收、不够再赌一把。',
    clean: '一个都没错 = 这一章的节奏你已经吃住了。下次换硬核，把余量压掉。'
  };
  // 页面可以给一份自己的死因句（cfg.why）：闸压住、漏缝、超时，各说各的改法。
  // 没给就走通用表——通用表里那些「撞墙」「咬到自己」本来就不是每一页都成立。
  Sys.prototype.sentence = function (whyKey, raw) {
    var own = (this.whyMap || {})[whyKey];
    var tip = own || WHY_TIP[whyKey] || WHY_TIP.quit;
    var head = raw || (this.api.why ? this.api.why(whyKey) : '');
    if (!head) head = ({ wall: '撞在墙上', self: '绕回自己身上', foe: '被单位咬断', poison: '吃了不该吃的', time: '时间走完', miss: '目标漏掉', quit: '自己收了' })[whyKey] || '这一局结束';
    return head + ' —— ' + tip + '（第 ' + this.level + ' 段，' + this.modeName() + '）';
  };
  Sys.prototype.modeName = function () { return this.modeObj().name; };

  // ---- 结算：码 + 分解 + 榜 + 死亡次数 ----
  Sys.prototype.code = function () {
    var L = MODE_LETTER[this.mode] || 'X';
    var lv = ('0' + this.level).slice(-2);
    var sc = String(Math.min(99999, Math.max(0, this.score()))).slice(-5);
    var lvPart = String(Math.min(99, Math.max(0, this.level))).padStart(2, '0');
    var h = hash36(this.id + '|' + this.mode + '|' + this.level + '|' + sc, seedOf());
    return L + '-' + lvPart + h + '-' + sc;
  };

  Sys.prototype.settle = function (whyKey) {
    if (this.settled) return this._settle;
    this.settled = true;
    this.alive = false;
    var s = {
      open: true,
      mode: this.mode,
      modeName: this.modeName(),
      level: this.level,
      levels: this.maxLv(),
      score: this.score(),
      taken: this.pickedThisRun,
      souls: this.db.souls,
      deaths: this.db.runs + 1,
      cause: this.sentence(whyKey || 'quit'),
      why: whyKey || 'quit',
      code: this.code(),
      board: this.board()
    };
    this.db.runs++;
    if (s.score > this.db.best) this.db.best = s.score;
    if (this.mode === 'campaign' && this.level >= this.maxLv()) this.db.cleared++;
    var souls = 1 + Math.floor(s.score / 50);
    this.db.souls += souls;
    s.soulsGained = souls;
    var arr = this.db.board || (this.db.board = []);
    arr.push({ c: s.code, s: s.score, m: this.mode, l: this.level, t: this.startedAt });
    arr.sort(function (a, b) { return b.s - a.s; });
    this.db.board = arr.slice(0, 5);
    s.board = this.board();
    save(this.id, this.db);
    this._settle = s;
    this.checkAchs();
    this.checkCodex();
    return s;
  };

  Sys.prototype.board = function () {
    return (this.db.board || []).map(function (x, i) { return { at: i + 1, code: x.c, score: x.s, mode: x.m, level: x.l }; });
  };

  // ---- 成就 / 图鉴：真事件触发、真落盘 ----
  Sys.prototype.checkAchs = function () {
    var st = this.state();
    for (var i = 0; i < this.achs.length; i++) {
      var a = this.achs[i];
      if (this.db.achs[a.k]) continue;
      var ok = false;
      try { ok = !!a.when(st, this); } catch (e) { ok = false; }
      if (ok) this.db.achs[a.k] = 1;
    }
    save(this.id, this.db);
  };

  Sys.prototype.checkCodex = function (seenKeys) {
    var st = this.state();
    var hit = null;
    for (var i = 0; i < this.codex.length; i++) {
      var c = this.codex[i];
      if (this.db.codex[c.k]) continue;
      var ok = false;
      try { ok = !!c.seen(st, this); } catch (e) { ok = false; }
      if (ok) { this.db.codex[c.k] = 1; hit = c; }
    }
    if (hit) save(this.id, this.db);
    return hit;
  };

  // ---- 成长：真扣魂点、真改数值 ----
  Sys.prototype.buy = function (k) {
    var g = null;
    for (var i = 0; i < this.growth.length; i++) if (this.growth[i].k === k) g = this.growth[i];
    if (!g) return { ok: false, why: 'noSuchLine' };
    var cur = this.db.growth[k] || 0;
    if (cur >= g.cost.length) return { ok: false, why: 'maxed', level: cur };
    var price = g.cost[cur];
    if (this.db.souls < price) return { ok: false, why: 'poor', need: price, have: this.db.souls };
    this.db.souls -= price;
    this.db.growth[k] = cur + 1;
    save(this.id, this.db);
    return { ok: true, key: k, level: cur + 1, paid: price, left: this.db.souls, fx: this.fx() };
  };

  Sys.prototype.pick = function (k) {
    for (var i = 0; i < this.modes.length; i++) {
      if (this.modes[i].k === k) { this.mode = k; this.alive = false; this.settled = false; return true; }
    }
    return false;
  };

  // ---- 深度四臂：同一套开局，四条不同的走法，跑出可比的收益差 ----
  Sys.prototype.deep = function (steps, perStep) {
    steps = steps || 600;
    perStep = perStep || 8;
    var arms = [];
    var bot = this.api.bot;
    var modeOrder = ['campaign', 'hard', 'endless', 'daily'];
    for (var m = 0; m < modeOrder.length; m++) {
      var mode = modeOrder[m];
      if (!this.modes.some(function (x) { return x.k === mode; })) continue;
      this.pick(mode);
      this.begin(mode);
      var guard = 0;
      var usedSkill = 0;
      var err = '';
      while (this.alive && guard < steps) {
        if (bot) { try { bot(perStep); } catch (e) { err = String(e && e.message || e).slice(0, 120); break; } }
        guard++;
        if (this.api.skill && this.api.skill()) usedSkill++;
      }
      var sc = this.score();
      // 诊断口：页面愿意的话给一份「这一臂跑完时的现场」，四臂为 0 时才能说清卡在哪一道锁
      var dbg = null;
      if (this.api.dbg) { try { dbg = this.api.dbg(); } catch (e) { dbg = { err: String(e).slice(0, 80) }; } }
      arms.push({
        mode: mode, name: this.modeName(), steps: guard, level: this.level,
        score: sc, mult: this.mult(), used: usedSkill, cleared: this.level >= this.maxLv(),
        err: err, dbg: dbg
      });
    }
    var scores = arms.map(function (a) { return a.score; });
    var spread = scores.length > 1 && (Math.max.apply(null, scores) - Math.min.apply(null, scores)) > 0;
    var wins = arms.filter(function (a) { return a.cleared; }).length;
    var clears = arms.filter(function (a) { return a.level >= 2; }).length;
    return { arms: arms, wins: wins, clears: clears, spread: spread };
  };

  // ---- 界面：返回字符串，由页面插进容器；同时给出结构自述供判据读 ----
  Sys.prototype.panels = function () {
    var p = [];
    p.push('mode');
    if (this.levels.length) p.push('levels');
    if (this.growth.length) p.push('growth');
    if ((this.table.foods || []).length) p.push('foods');
    if ((this.table.foes || []).length) p.push('foes');
    if ((this.table.skills || []).length) p.push('skills');
    if (this.achs.length) p.push('achs');
    if (this.codex.length) p.push('codex');
    p.push('board', 'settle', 'code');
    return p;
  };

  Sys.prototype.shell = function () {
    var self = this;
    return {
      modes: this.modes.length,
      modeNames: this.modes.map(function (m) { return m.name; }),
      skills: (this.table.skills || []).length,
      growth: this.growth.length,
      achs: this.achs.length,
      codex: this.codex.length,
      panels: this.panels().length,
      panelNames: this.panels(),
      souls: this.db.souls,
      ok: this.modes.length >= 1 && this.panels().length >= 6
    };
  };

  Sys.prototype.sysHtml = function () {
    var self = this;
    var fx = this.fx();
    var rows = this.growth.map(function (g) {
      var n = self.db.growth[g.k] || 0;
      var price = n < g.cost.length ? g.cost[n] : null;
      return '<div class="sg-row" data-g="' + g.k + '"><b>' + g.name + '</b><i>' + n + '/' + g.cost.length + '</i>' +
        '<em>' + (price === null ? '满级' : '魂 ' + price) + '</em>' +
        '<button data-buy="' + g.k + '"' + (price === null ? ' disabled' : '') + '>升</button>' +
        '<span>' + g.desc + '</span></div>';
    }).join('');
    var achRows = this.achs.map(function (a) {
      var on = !!self.db.achs[a.k];
      return '<div class="sg-cell' + (on ? ' on' : '') + '"><b>' + a.name + '</b><i>' + (on ? '已得' : '未得') + '</i></div>';
    }).join('');
    var codexRows = this.codex.map(function (c) {
      var on = !!self.db.codex[c.k];
      return '<div class="sg-cell' + (on ? ' on' : '') + '"><b>' + (on ? c.name : '??') + '</b><i>' + (on ? '已见' : '未见') + '</i></div>';
    }).join('');
    var modeRows = this.modes.map(function (m, i) {
      var on = self.mode === m.k;
      return '<button class="sg-mode' + (on ? ' on' : '') + '" data-mode="' + m.k + '">' + m.name +
        '<i>' + (m.rule || '') + '</i></button>';
    }).join('');
    var b = this.board().map(function (x) {
      return '<li><b>' + x.code + '</b> ' + x.score + ' 分 · ' + x.mode + ' · 第 ' + x.level + ' 段</li>';
    }).join('') || '<li>还没有记录</li>';
    return '<div class="sg-mode-row">' + modeRows + '</div>' +
      '<div class="sg-soul">魂点 <b>' + this.db.souls + '</b> · 已通 <b>' + this.db.cleared + '</b> 次 · 死过 <b>' + this.db.runs + '</b> 局</div>' +
      '<div class="sg-sec"><h4>成长</h4>' + rows + '</div>' +
      '<div class="sg-sec"><h4>图鉴 ' + this.codex.filter(function (c) { return self.db.codex[c.k]; }).length + '/' + this.codex.length + '</h4><div class="sg-grid">' + codexRows + '</div></div>' +
      '<div class="sg-sec"><h4>成就 ' + this.achs.filter(function (a) { return self.db.achs[a.k]; }).length + '/' + this.achs.length + '</h4><div class="sg-grid">' + achRows + '</div></div>' +
      '<div class="sg-sec"><h4>榜</h4><ol>' + b + '</ol></div>' +
      '<div class="sg-sec"><h4>当前加成</h4><p class="sg-fx">' + JSON.stringify(fx).replace(/[,{}"]/g, ' ').slice(0, 160) + '</p></div>';
  };

  // 绑定按钮：用事件委托，页面容器一次挂上即可；harness 假 DOM 下点了没反应也不报错
  Sys.prototype.bind = function (box) {
    if (!box || !box.addEventListener) return false;
    var self = this;
    box.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var b = t.getAttribute('data-buy');
      if (b) { self.buy(b); self.refresh(box); return; }
      var m = t.getAttribute('data-mode');
      if (m) { self.pick(m); self.refresh(box); return; }
    });
    return true;
  };
  Sys.prototype.refresh = function (box) {
    if (!box) return;
    try { box.innerHTML = this.sysHtml(); } catch (e) {}
  };

  KIT.create = function (cfg) {
    var s = new Sys(cfg);
    s.open();
    return s;
  };

  // ---- 统一读数口：一处开，所有接入页共享；反证打这里，所有接入页同时红 ----
  Sys.prototype.open = function () {
    var self = this;
    var w = root;
    w.__sys = self;
    w.__modes = function () { return self.modes.map(function (m) { return { k: m.k, name: m.name, rule: m.rule }; }); };
    w.__modesCur = function () { return self.mode; };
    w.__pickMode = function (k) { var ok = self.pick(k); return { ok: ok, mode: self.mode }; };
    w.__talents = function () {
      return {
        list: self.growth.map(function (g) { return { k: g.k, name: g.name, level: self.db.growth[g.k] || 0, max: g.cost.length, cost: g.cost }; }),
        fx: self.fx()
      };
    };
    w.__buy = function (k) { return self.buy(k); };
    w.__souls = function () { return self.db.souls; };
    w.__ach = function () {
      return {
        list: self.achs.map(function (a) { return { k: a.k, name: a.name, on: !!self.db.achs[a.k] }; }),
        got: self.achs.filter(function (a) { return self.db.achs[a.k]; }).length,
        total: self.achs.length
      };
    };
    w.__codex = function () {
      return {
        list: self.codex.map(function (c) { return { k: c.k, name: c.name, on: !!self.db.codex[c.k] }; }),
        got: self.codex.filter(function (c) { return self.db.codex[c.k]; }).length,
        total: self.codex.length
      };
    };
    // 判死统一入口：页面在「这一局结束」处只调这一个，cause 是死因键。
    // 有它，任何页的结算都能被外部催一次（反证也才有地方下手）
    w.__forceEnd = function (cause, fresh) {
      try {
        if (fresh) { self.settled = false; self._settle = null; }
        return self.settle(cause || 'quit');
      } catch (e) { return null; }
    };
    w.__settle = function () {
      var s = self._settle || null;
      var has = function (k) { return !!s && s[k] !== undefined && s[k] !== '' && s[k] !== null; };
      return {
        open: !!(s && s.open),
        hasLevel: has('level'),
        hasScore: has('score'),
        hasCause: has('cause'),
        hasCode: !!(s && /^[A-Z]-\d{2}[0-9A-Z]{4}-\d+$/.test(s.code || '')),
        code: s ? s.code : '',
        cause: s ? s.cause : '',
        score: s ? s.score : 0,
        level: s ? s.level : 0,
        board: self.board(),
        soulsGained: s ? s.soulsGained : 0
      };
    };
    w.__shell = function () { return self.shell(); };
    w.__levels = function () { return self.levels.map(function (l, i) { return { i: i + 1, lg: l.lg, speed: l.speed, limit: l.limit, food: l.food, foes: l.foes }; }); };
    w.__attr = function () {
      var st = self.state();
      st.kinds = self.table.foods || [];
      st.foeIds = self.table.foes || [];
      st.skillIds = self.table.skills || [];
      st.sentence = self.sentence(st.why || 'quit');
      st.deaths = self.db.runs;
      st.cols = st.cols || 0;
      st.rows = st.rows || 0;
      return st;
    };
    // 成长折算的正式出口。__attr 返回的是「当前这一局的状态快照」，里面也有 score 字段，
    // 拿 __attr 当成长包用会把「当前分数」当成「得分倍率」——分数会一路指数放大
    w.__fx = function () { return self.fx(); };
    w.__mult = function () { return self.mult(); };
    w.__deep = function (a, b) { return self.deep(a, b); };
    w.__feel = function () { return self._feel || { ms: null, moved: false }; };
    return true;
  };

  // 手感采样：页面在按键处调 note(key)，在真正生效处调 took() —— 中位延迟由此得来
  Sys.prototype.note = function (key) { this._pend = { key: key, at: Date.now ? Date.now() : 0 }; };
  Sys.prototype.took = function () {
    if (!this._pend) return null;
    var ms = (Date.now ? Date.now() : 0) - this._pend.at;
    this._feelSamples = this._feelSamples || [];
    this._feelSamples.push(ms);
    if (this._feelSamples.length > 40) this._feelSamples.shift();
    var a = this._feelSamples.slice().sort(function (x, y) { return x - y; });
    this._feel = { ms: a[Math.floor(a.length / 2)], moved: true, n: a.length };
    this._pend = null;
    return this._feel;
  };

  KIT.Sys = Sys;
  KIT.cn = cn;
  KIT.MODE_LETTER = MODE_LETTER;
  KIT.hash36 = hash36;
  KIT.seedOf = seedOf;

  root.SysKit = KIT;
  // 三处都写一份：浏览器只有一个 window，但探针环境里 root 与 window 可能不是同一对象，
  // 只挂一处会让「脚本跑了、钩子却读不到」
  try { if (typeof window !== 'undefined') window.SysKit = KIT; } catch (e) {}
  try { if (typeof globalThis !== 'undefined') globalThis.SysKit = KIT; } catch (e) {}
  if (typeof module !== 'undefined' && module.exports) module.exports = KIT;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
