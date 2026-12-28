/* ============================================================================
 * paly kernel · 内核总线
 * ----------------------------------------------------------------------------
 * 目的：把「固定时间步 / 输入语义 / 状态机 / 反馈 / 音频总线 / 存档迁移 /
 *       遥测 / 失败归因 / 战绩编码 / 张力曲线」从每个页面里抽出来，做成一层
 *       可内联注入的公共内核。页面只剩「这个世界的规则」。
 *
 * 约束：
 *   1. 零外部依赖，零素材，可整段内联进单文件页面；
 *   2. 所有随机都走可复现的种子函数（同种子同结果）；
 *   3. headless 下 rAF 不推进时，可用 K.Clock.tick(dt) 手动步进；
 *   4. 不建账号、不联网、不写 cookie，全部落在 localStorage。
 *
 * 用法：
 *   K.Clock.attach(update, render);           // update(dt) 固定步；render(alpha)
 *   K.Clock.start();
 *   K.FSM.go('play');
 *   K.Input.bind({left:['ArrowLeft','KeyA'], ...});
 *   K.Fx.hitstop(0.045); K.Fx.shake(0.35);
 *   K.Audio.tone(320, .12, {type:'square', vol:.5});
 *   K.Store.open('paly.wild.v1', {version:2, migrate:{1:m1}});
 *   K.Tel.frame(dt); K.Tel.report();
 *   K.Attrib.push({k:'hit', dmg:12}); K.Attrib.die('hp0','……');
 *   K.RunCode.encode({...}); K.RunCode.svg({...});
 * ========================================================================== */
(function (global) {
  'use strict';

  var K = global.K = global.K || {};

  /* ---------------------------------------------------------------- 基础数学 */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp01(t); return t * t * (3 - 2 * t); }
  function smoothstep(e0, e1, x) { return smooth((x - e0) / (e1 - e0 || 1e-9)); }
  function approach(a, b, step) { return a < b ? Math.min(a + step, b) : Math.max(a - step, b); }
  function sign(v) { return v < 0 ? -1 : (v > 0 ? 1 : 0); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function angLerp(a, b, t) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * t; }
  function angDiff(a, b) { return ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; }

  // 可复现随机：mulberry32
  function rng(seed) {
    var s = (seed | 0) || 1;
    return function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, s) {
    var h = (x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = smooth(xf), v = smooth(yf);
    var a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s);
    var c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y, s, oct) {
    var v = 0, amp = 1, f = 1, norm = 0;
    oct = oct || 3;
    for (var i = 0; i < oct; i++) {
      v += vnoise(x * f, y * f, s + i * 131) * amp;
      norm += amp; amp *= 0.5; f *= 2.03;
    }
    return v / norm;
  }

  K.math = {
    clamp: clamp, clamp01: clamp01, lerp: lerp, smooth: smooth, smoothstep: smoothstep,
    approach: approach, sign: sign, dist: dist, angLerp: angLerp, angDiff: angDiff,
    rng: rng, hash2: hash2, vnoise: vnoise, fbm: fbm,
    TAU: Math.PI * 2, DEG: Math.PI / 180
  };

  /* ------------------------------------------------------------------ 时钟 */
  // 固定时间步 + accumulator。手感可调的前提是「同一个逻辑步长」。
  var Clock = {
    step: 1 / 120,          // 固定逻辑步长（秒）
    maxFrame: 0.25,         // 单帧最多吃 250ms，剩下丢弃（切后台回来不跳帧）
    timeScale: 1,           // 全局时间缩放（慢动作/顿帧）
    acc: 0,
    elapsed: 0,             // 逻辑累计时间
    realElapsed: 0,
    steps: 0,
    frameNo: 0,
    running: false,
    manual: false,          // true = 不挂 rAF，靠 tick() 手动推进
    _update: null,
    _render: null,
    _raf: 0,
    _last: 0,
    _fpsEma: 60,
    lastRealDt: 0,          // 上一帧的真实秒数（已封顶），遥测用；不是逻辑步长

    attach: function (update, render) { this._update = update; this._render = render || null; return this; },
    start: function () {
      if (this.running) return this;
      this.running = true;
      if (this.manual) return this;
      this._last = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      // 首帧先自己画一次：rAF 在后台标签、省电模式、无头浏览器里会被暂停，
      // 只等 rAF 起步的话，页面会一直停在黑屏，像坏了一样。
      this.frame(1 / 60);
      this._startRAF();
      this._watchdog();
      return this;
    },
    _startRAF: function () {
      var self = this;
      (function frame() {
        if (!self.running) return;
        self._raf = global.requestAnimationFrame(frame);
        var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        var dt = (now - self._last) / 1000;
        self._last = now;
        self.frame(dt);
        self._rafFrames = (self._rafFrames || 0) + 1;
      })();
    },
    // rAF 300ms 内没走满两帧，就认定被节流，降级成定时器继续跑；
    // 否则画面会冻在首帧，玩家以为卡死。
    _watchdog: function () {
      var self = this;
      if (this._wdTimer) return;
      this._wdTimer = global.setTimeout(function () {
        self._wdTimer = 0;
        if (!self.running || self._fallback) return;
        if ((self._rafFrames || 0) >= 2) return;
        self._fallback = global.setInterval(function () {
          if (!self.running) { global.clearInterval(self._fallback); self._fallback = 0; return; }
          var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
          var dt = (now - self._last) / 1000;
          self._last = now;
          self.frame(dt);
        }, 33);
      }, 300);
    },
    stop: function () {
      this.running = false;
      if (this._raf && global.cancelAnimationFrame) global.cancelAnimationFrame(this._raf);
      this._raf = 0;
      if (this._wdTimer) { global.clearTimeout(this._wdTimer); this._wdTimer = 0; }
      if (this._fallback) { global.clearInterval(this._fallback); this._fallback = 0; }
      if (this._wdTimer === 0) this._rafFrames = 0;
      return this;
    },
    // 单帧推进：dt 为真实秒
    frame: function (dt) {
      if (!(dt > 0)) return;
      if (dt > this.maxFrame) dt = this.maxFrame;
      this.lastRealDt = dt;
      this.realElapsed += dt;
      this.frameNo++;
      this._fpsEma = this._fpsEma * 0.9 + (1 / Math.max(dt, 1e-4)) * 0.1;
      var scaled = dt * this.timeScale;
      this.acc += scaled;
      var guard = 0;
      while (this.acc >= this.step && guard++ < 240) {
        this.acc -= this.step;
        this.elapsed += this.step;
        this.steps++;
        if (this._update) this._update(this.step);
      }
      if (this._render) this._render(this.acc / this.step);
      return this;
    },
    // 手动步进指定秒数（headless 自检用），按固定步长切分
    tick: function (seconds, noRender) {
      var n = Math.round(seconds / this.step);
      for (var i = 0; i < n; i++) {
        this.elapsed += this.step;
        this.steps++;
        if (this._update) this._update(this.step);
      }
      if (this._render && !noRender && !this.noRender) this._render(0);
      return n;
    },
    fps: function () { return Math.round(this._fpsEma); }
  };
  K.Clock = Clock;

  /* ------------------------------------------------------------------ 输入 */
  // 语义动作层：页面只关心 moveX/moveY/attack/dodge/... 不关心键码。
  var Input = {
    map: {},               // action -> [code...]
    down: {},              // action -> bool
    _downCode: {},
    _pressedAt: {},        // action -> 逻辑时间（按下那一刻）
    _releasedAt: {},
    _consumed: {},
    _edges: {},            // action -> 'down' | 'up' | null（本步）
    bufferSec: 0.13,       // 预输入查询窗口（参考值；真正的消费窗口由物理层按地形决定）
    coyoteSec: 0.10,       // 松键窗口（coyote() 用）；土狼时间不在这里，见方法注释
    deadzone: 0.18,
    now: function () { return Clock.elapsed; },
    bind: function (map) {
      this.map = map || {};
      var self = this;
      if (this._bound) return this;
      this._bound = true;
      global.addEventListener('keydown', function (e) {
        self._key(e.code, true, e);
      }, { passive: false });
      global.addEventListener('keyup', function (e) { self._key(e.code, false, e); });
      global.addEventListener('blur', function () { self.releaseAll(); });
      return this;
    },
    _key: function (code, isDown, e) {
      var hit = null, map = this.map;
      for (var a in map) {
        if (map[a] && map[a].indexOf(code) >= 0) { hit = a; break; }
      }
      if (!hit) return;
      if (isDown) {
        if (e && e.repeat) return;
        if (e && (code === 'Space' || code.indexOf('Arrow') === 0)) e.preventDefault();
        this.press(hit);
      } else {
        this.release(hit);
      }
    },
    press: function (action) {
      if (this.down[action]) return;
      this.down[action] = true;
      this._pressedAt[action] = this.now();
      this._consumed[action] = false;
      this._edges[action] = 'down';
    },
    release: function (action) {
      if (!this.down[action]) return;
      this.down[action] = false;
      this._releasedAt[action] = this.now();
      this._edges[action] = 'up';
    },
    releaseAll: function () {
      for (var a in this.down) if (this.down[a]) this.release(a);
    },
    held: function (a) { return !!this.down[a]; },
    // 缓冲判定：窗口内按下过就吃掉（不重复触发）
    pressed: function (a) {
      if (this._consumed[a]) return false;
      var t = this._pressedAt[a];
      if (t === undefined) return false;
      if (this.now() - t <= this.bufferSec) { this._consumed[a] = true; return true; }
      return false;
    },
    // 严格：本步内有上升沿（不缓冲）
    justPressed: function (a) { return this._edges[a] === 'down' && this.down[a]; },
    justReleased: function (a) { return this._edges[a] === 'up'; },
    // 时间事实（不消费）：最近一次按下是否落在 sec 秒内。缓冲的消费时机必须由物理层决定，
    // 否则「空中按下但跳不成」会被 Input 提前吃掉，落地就接不上了。
    pressedWithin: function (a, sec) {
      var t = this._pressedAt[a];
      return t !== undefined && (this.now() - t) <= sec;
    },
    releasedWithin: function (a, sec) {
      var t = this._releasedAt[a];
      return t !== undefined && (this.now() - t) <= sec;
    },
    // 注意：这是「按键松开后的窗口」，不是土狼时间。
    // 土狼时间（离地后仍可跳）依赖地面状态，属物理层，Input 无法替代。
    coyote: function (a, sec) {
      var t = this._releasedAt[a];
      if (t === undefined) return false;
      return this.now() - t <= (sec === undefined ? this.coyoteSec : sec);
    },
    pressedFor: function (a) { var t = this._pressedAt[a]; return t === undefined ? 0 : this.now() - t; },
    endFrame: function () { this._edges = {}; },
    // 模拟输入（自检/托管用）
    setVirtual: function (a, on) { if (on) this.press(a); else this.release(a); }
  };
  K.Input = Input;

  /* ---------------------------------------------------------------- 状态机 */
  function FSM(initial) {
    this.state = initial || 'boot';
    this.prev = null;
    this.t = 0;              // 当前状态已持续逻辑时间
    this.defs = {};
    this.lock = false;       // 输入锁：过渡期不许吃输入
    this.history = [];
  }
  FSM.prototype.define = function (name, d) { this.defs[name] = d || {}; return this; };
  FSM.prototype.can = function (to) {
    var d = this.defs[this.state];
    if (d && d.allow && d.allow.indexOf(to) < 0) return false;
    return true;
  };
  FSM.prototype.go = function (to, payload) {
    if (to === this.state) return false;
    if (!this.can(to)) return false;
    var from = this.state;
    var d = this.defs[from];
    if (d && d.exit) d.exit(to, payload);
    this.prev = from;
    this.state = to;
    this.t = 0;
    this.history.push(to);
    if (this.history.length > 32) this.history.shift();
    var n = this.defs[to];
    if (n && n.enter) n.enter(from, payload);
    return true;
  };
  FSM.prototype.update = function (dt) {
    this.t += dt;
    var d = this.defs[this.state];
    if (d && d.update) d.update(dt, this);
  };
  FSM.prototype.is = function (s) { return this.state === s; };
  K.FSM = function (s) { return new FSM(s); };

  /* ------------------------------------------------------------------ 反馈 */
  var Fx = {
    // 震屏：trauma 平方衰减，幅度可分级
    trauma: 0,
    shakeDecay: 1.7,
    maxOffset: 14,
    ox: 0, oy: 0, rot: 0,
    hitstopT: 0,
    flash: 0,
    flashCol: '255,255,255',
    chroma: 0,
    _r: rng(1337),
    shake: function (amount) { this.trauma = Math.min(1, this.trauma + amount); },
    hitstop: function (sec) { this.hitstopT = Math.max(this.hitstopT, sec); },
    flashScreen: function (amount, rgb) { this.flash = Math.min(1, this.flash + amount); if (rgb) this.flashCol = rgb; },
    push: function (dt) {
      if (this.trauma > 0) {
        var amp = this.trauma * this.trauma * this.maxOffset;
        this.ox = (this._r() * 2 - 1) * amp;
        this.oy = (this._r() * 2 - 1) * amp;
        this.rot = (this._r() * 2 - 1) * amp * 0.0016;
        this.trauma = Math.max(0, this.trauma - this.shakeDecay * dt);
      } else { this.ox = 0; this.oy = 0; this.rot = 0; }
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);
      if (this.hitstopT > 0) {
        this.hitstopT -= dt;
        Clock.timeScale = 0.001;   // 近似冻结，但仍推进逻辑
        if (this.hitstopT <= 0) { this.hitstopT = 0; Clock.timeScale = this._baseScale || 1; }
      }
    },
    setScale: function (s) { this._baseScale = s; Clock.timeScale = s; },
    reset: function () { this.trauma = 0; this.flash = 0; this.hitstopT = 0; this.ox = this.oy = 0; Clock.timeScale = this._baseScale || 1; }
  };
  K.Fx = Fx;

  // 粒子池：预分配，避免 GC 抖动
  function Pool(n) {
    this.items = new Array(n);
    for (var i = 0; i < n; i++) this.items[i] = { on: false };
    this.cursor = 0;
  }
  Pool.prototype.take = function () {
    var n = this.items.length;
    for (var i = 0; i < n; i++) {
      var p = this.items[(this.cursor + i) % n];
      if (!p.on) { this.cursor = (this.cursor + i + 1) % n; p.on = true; return p; }
    }
    // 池满：覆盖最老
    var q = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % n;
    q.on = true;
    return q;
  };
  Pool.prototype.each = function (fn) {
    for (var i = 0; i < this.items.length; i++) if (this.items[i].on) fn(this.items[i], i);
  };
  Pool.prototype.count = function () {
    var c = 0;
    for (var i = 0; i < this.items.length; i++) if (this.items[i].on) c++;
    return c;
  };
  K.Pool = function (n) { return new Pool(n); };

  /* ------------------------------------------------------------------ 音频 */
  // 一条总线：master gain -> limiter(compressor) -> destination
  // 并发限流 + 响度归一：避免叠音爆音。
  var Audio = {
    ctx: null,
    master: null,
    limiter: null,
    muted: false,
    voices: 0,
    maxVoices: 22,
    ok: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -16;
        this.limiter.knee.value = 12;
        this.limiter.ratio.value = 9;
        this.limiter.attack.value = 0.003;
        this.limiter.release.value = 0.22;
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.62;
        this.master.connect(this.limiter);
        this.limiter.connect(this.ctx.destination);
        return true;
      } catch (e) { return false; }
    },
    _v: function () { if (this.voices >= this.maxVoices) return false; this.voices++; return true; },
    _done: function (t) { var self = this; setTimeout(function () { self.voices = Math.max(0, self.voices - 1); }, t * 1000 + 40); },
    // 单音：可滑音、可滤波、可包络
    tone: function (freq, dur, o) {
      if (this.muted) return;
      if (!this.ok()) return;
      if (!this._v()) return;
      o = o || {};
      var t0 = this.ctx.currentTime + (o.delay || 0);
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur * (o.slide || 1));
      var peak = (o.vol === undefined ? 0.22 : o.vol);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var node = osc;
      if (o.filter) {
        var f = this.ctx.createBiquadFilter();
        f.type = o.filter; f.frequency.value = o.cutoff || 900; f.Q.value = o.q || 1;
        node.connect(f); node = f;
      }
      node.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
      this._done(dur + (o.delay || 0) + 0.04);
    },
    // 噪声爆：打击/爆炸/脚步
    noise: function (dur, o) {
      if (this.muted) return;
      if (!this.ok()) return;
      if (!this._v()) return;
      o = o || {};
      var n = Math.floor(this.ctx.sampleRate * Math.min(dur, 1.2));
      var buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      var d = buf.getChannelData(0);
      var r = rng(o.seed || 7);
      for (var i = 0; i < n; i++) d[i] = (r() * 2 - 1) * (1 - i / n);
      var src = this.ctx.createBufferSource();
      src.buffer = buf;
      var f = this.ctx.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      f.frequency.value = o.cutoff || 1200;
      f.Q.value = o.q || 1;
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(o.vol === undefined ? 0.25 : o.vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start();
      this._done(dur);
    },
    // 和弦/铺底
    chord: function (freqs, dur, vol) {
      var self = this;
      freqs.forEach(function (f, i) {
        self.tone(f, dur, { type: 'triangle', vol: (vol || 0.08) / (1 + i * 0.4), attack: 0.02 });
      });
    },
    setMute: function (m) { this.muted = !!m; if (this.master) this.master.gain.value = m ? 0 : 0.62; }
  };
  K.Audio = Audio;

  /* ------------------------------------------------------------------ 存档 */
  // 统一命名空间 + schema 版本 + 迁移 + 损坏回退 + 容量保护
  var Store = {
    prefix: 'paly.',
    _cache: {},
    _db: null,
    _memOnly: false,
    open: function (key, opts) {
      opts = opts || {};
      var full = this.prefix + key;
      var def = opts.default || {};
      var ver = opts.version || 1;
      var raw = null;
      try { raw = global.localStorage.getItem(full); } catch (e) { this._memOnly = true; }
      var data;
      if (!raw) {
        data = this._clone(def);
        data.__v = ver;
      } else {
        try { data = JSON.parse(raw); } catch (e) { data = null; }
        if (!data || typeof data !== 'object') {
          data = this._clone(def); data.__v = ver; data.__recovered = 1;
        } else if (data.__v !== ver) {
          var m = (opts.migrate || {})[data.__v];
          try { data = m ? m(data) : data; } catch (e) { data = this._clone(def); }
          data.__v = ver;
          data.__migratedFrom = data.__migratedFrom || (raw ? 1 : 0);
        }
      }
      var handle = {
        key: full,
        data: data,
        save: function () { Store.write(full, data); return this; },
        reset: function () { data = Store._clone(opts.default || {}); data.__v = opts.version || 1; handle.data = data; Store.write(full, data); return handle; }
      };
      this._cache[full] = handle;
      return handle;
    },
    _clone: function (o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return {}; } },
    write: function (full, data) {
      try {
        var s = JSON.stringify(data);
        if (s.length > 400000) { data.__trimmed = 1; }
        global.localStorage.setItem(full, s);
        return true;
      } catch (e) {
        this._memOnly = true;
        this._cache[full] = this._cache[full] || { key: full, data: data };
        return false;
      }
    },
    read: function (key, def) {
      try {
        var s = global.localStorage.getItem(this.prefix + key);
        if (!s) return def;
        return JSON.parse(s);
      } catch (e) { return def; }
    },
    keys: function () {
      var out = [];
      try {
        for (var i = 0; i < global.localStorage.length; i++) {
          var k = global.localStorage.key(i);
          if (k && k.indexOf(this.prefix) === 0) out.push(k.slice(this.prefix.length));
        }
      } catch (e) { }
      return out;
    },
    // 三组边界：身份 / 外观 / 数据
    group: function (k) {
      if (/^(sound|mute|reduce|haptics)$/.test(k)) return 'identity';
      if (/^(theme|accent|density|radius|font)/.test(k)) return 'appearance';
      return 'data';
    }
  };
  K.Store = Store;

  /* ------------------------------------------------------------------ 遥测 */
  var Tel = {
    frameMs: new Float32Array(900),
    frameN: 0,
    frameHead: 0,
    latency: [],           // 输入→可见反馈 毫秒
    events: 0,
    windowStart: 0,
    density: [],           // 每 10 秒窗口的屏幕级事件数
    maxLatencySamples: 240,
    pendingInput: null,
    markInput: function (tag) { this.pendingInput = { tag: tag, t: (global.performance ? performance.now() : Date.now()) }; },
    markFeedback: function (tag) {
      if (!this.pendingInput || this.pendingInput.tag !== tag) return;
      var now = (global.performance ? performance.now() : Date.now());
      this.latency.push(now - this.pendingInput.t);
      if (this.latency.length > this.maxLatencySamples) this.latency.shift();
      this.pendingInput = null;
    },
    frame: function (dtSec) {
      var ms = dtSec * 1000;
      this.frameMs[this.frameHead] = ms;
      this.frameHead = (this.frameHead + 1) % this.frameMs.length;
      if (this.frameN < this.frameMs.length) this.frameN++;
      if (Clock.elapsed - this.windowStart >= 10) {
        this.density.push(this.events);
        this.windowStart = Clock.elapsed;
        this.events = 0;
      }
    },
    event: function (n) { this.events += (n || 1); },
    _pct: function (arr, n, p) {
      if (!n) return 0;
      var a = [];
      for (var i = 0; i < n; i++) a.push(arr[i]);
      a.sort(function (x, y) { return x - y; });
      var idx = Math.min(n - 1, Math.max(0, Math.round((n - 1) * p)));
      return a[idx];
    },
    stats: function () {
      var n = this.frameN;
      var avg = 0;
      for (var i = 0; i < n; i++) avg += this.frameMs[i];
      avg = n ? avg / n : 0;
      var lat = this.latency;
      var latAvg = 0, latMax = 0;
      for (var j = 0; j < lat.length; j++) { latAvg += lat[j]; if (lat[j] > latMax) latMax = lat[j]; }
      latAvg = lat.length ? latAvg / lat.length : 0;
      var dens = 0;
      for (var d = 0; d < this.density.length; d++) dens += this.density[d];
      dens = this.density.length ? dens / this.density.length : 0;
      return {
        frames: n,
        fps: avg > 0 ? Math.round(1000 / avg) : 0,
        p50: +this._pct(this.frameMs, n, 0.50).toFixed(2),
        p95: +this._pct(this.frameMs, n, 0.95).toFixed(2),
        p99: +this._pct(this.frameMs, n, 0.99).toFixed(2),
        worst: +this._pct(this.frameMs, n, 1).toFixed(2),
        latencyAvg: +latAvg.toFixed(2),
        latencyMax: +latMax.toFixed(2),
        latencyN: lat.length,
        density: +dens.toFixed(1)
      };
    },
    reset: function () {
      this.frameN = 0; this.frameHead = 0; this.latency = [];
      this.events = 0; this.windowStart = Clock.elapsed; this.density = [];
      this.pendingInput = null;
    },
    report: function () { return this.stats(); }
  };
  K.Tel = Tel;

  /* -------------------------------------------------------------- 失败归因 */
  // 每次都记「最后一屏发生了什么」：事件环 + 死因 + 该改什么。
  var Attrib = {
    ring: [],
    cap: 64,
    push: function (ev) {
      ev.t = +(Clock.elapsed).toFixed(2);
      this.ring.push(ev);
      if (this.ring.length > this.cap) this.ring.shift();
      return this;
    },
    last: function (n) {
      n = n || 8;
      return this.ring.slice(Math.max(0, this.ring.length - n));
    },
    die: function (reason, detail, fix) {
      var rec = {
        reason: reason || 'unknown',
        detail: detail || '',
        fix: fix || '',
        at: +(Clock.elapsed).toFixed(2),
        trail: this.last(10)
      };
      this.lastDeath = rec;
      return rec;
    },
    // 把最近一次死亡读成一句人话
    sentence: function () {
      var d = this.lastDeath;
      if (!d) return '';
      var map = {
        hp0: '生命归零',
        fall: '坠落',
        time: '时限到',
        fell_behind: '被甩开',
        stuck: '卡死原地',
        ammo: '弹尽',
        env: '环境致死'
      };
      var head = map[d.reason] || d.reason;
      return head + (d.detail ? '：' + d.detail : '') + (d.fix ? '　下次：' + d.fix : '');
    },
    reset: function () { this.ring = []; this.lastDeath = null; }
  };
  K.Attrib = Attrib;

  /* -------------------------------------------------------------- 战绩编码 */
  // 一段短串：PALY1-<id>-<score36>-<rank>-<mmdd>-<check>
  var RunCode = {
    _b32: '0123456789ABCDEFGHJKMNPQRSTVWXYZ',
    _n36: function (v) { return (v >>> 0).toString(36).toUpperCase(); },
    _crc: function (s) {
      var h = 2166136261;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return (h >>> 0) % 1024;
    },
    _enc32: function (num, len) {
      var out = '', n = num;
      for (var i = 0; i < len; i++) { out = this._b32[n % 32] + out; n = Math.floor(n / 32); }
      return out;
    },
    _dec32: function (s) {
      var v = 0;
      for (var i = 0; i < s.length; i++) {
        var idx = this._b32.indexOf(s[i]);
        if (idx < 0) return NaN;
        v = v * 32 + idx;
      }
      return v;
    },
    encode: function (d) {
      var id = (d.id || 'X').toUpperCase().slice(0, 3).padEnd(3, 'X');
      var score = Math.max(0, Math.min(999999, Math.round(d.score || 0)));
      var rank = Math.max(1, Math.min(7, d.rank || 7));
      var dstr = d.date || (new Date());
      var mm = String(dstr.getMonth ? dstr.getMonth() + 1 : 1).padStart(2, '0');
      var dd = String(dstr.getDate ? dstr.getDate() : 1).padStart(2, '0');
      var head = 'PALY1-' + id + '-' + this._enc32(score, 4) + '-' + rank + '-' + mm + dd;
      return head + '-' + this._enc32(this._crc(head), 2);
    },
    decode: function (code) {
      if (typeof code !== 'string') return null;
      var s = code.trim().toUpperCase();
      var parts = s.split('-');
      if (parts.length !== 6 || parts[0] !== 'PALY1') return null;
      var head = parts.slice(0, 5).join('-');
      if (this._enc32(this._crc(head), 2) !== parts[5]) return { error: '校验位不符' };
      var score = this._dec32(parts[2]);
      if (isNaN(score)) return { error: '分数字段损坏' };
      return {
        id: parts[1], score: score, rank: +parts[3],
        mm: parts[4].slice(0, 2), dd: parts[4].slice(2, 4)
      };
    },
    // 纯 SVG 战绩卡（零外部资源，可直接保存/转发）
    svg: function (d) {
      var w = 720, h = 300;
      var esc = function (s) { return String(s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); };
      var row = function (y, k, v) {
        return '<text x="352" y="' + y + '" fill="#7f8fa8" font-size="15">' + esc(k) + '</text>' +
          '<text x="700" y="' + y + '" fill="#e9eef8" font-size="17" text-anchor="end" font-family="ui-monospace,Menlo,monospace">' + esc(v) + '</text>';
      };
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 720 300">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#0b1424"/><stop offset="1" stop-color="#060a12"/></linearGradient>' +
        '<linearGradient id="b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7cc4ff"/><stop offset="1" stop-color="#ffd166"/></linearGradient></defs>' +
        '<rect width="720" height="300" rx="18" fill="url(#g)" stroke="#1b2436"/>' +
        '<rect x="0" y="0" width="720" height="5" rx="2" fill="url(#b)"/>' +
        '<text x="36" y="66" fill="#7cc4ff" font-size="13" letter-spacing="4" font-family="ui-monospace,Menlo,monospace">PALY · 战绩</text>' +
        '<text x="36" y="112" fill="#e9eef8" font-size="30" font-family="-apple-system,PingFang SC,sans-serif">' + esc(d.title || d.id || '') + '</text>' +
        '<text x="36" y="146" fill="#95a3bd" font-size="14">' + esc(d.sub || '') + '</text>' +
        row(196, '评级', d.rankText || ('R' + (d.rank || 0))) +
        row(228, '分数', String(d.score || 0)) +
        row(260, '用时', d.time || '—') +
        '<text x="36" y="272" fill="#64718b" font-size="11" font-family="ui-monospace,Menlo,monospace">' + esc(d.code || '') + '</text>' +
        '</svg>';
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  };
  K.RunCode = RunCode;

  /* -------------------------------------------------------------- 张力曲线 */
  // 章节配置：每章说明「引入什么变量 / 收回什么变量 / 目标首通率区间」。
  // 参数表与程序化生成共用这一份，避免「随机变难」。
  var Tension = {
    plan: null,
    set: function (plan) { this.plan = plan; return this; },
    chapter: function (i) { return (this.plan && this.plan[i]) || null; },
    // 难度自评：给一行章节数据，算「超出目标区间多少」
    audit: function (runs) {
      var out = [];
      for (var i = 0; i < (this.plan || []).length; i++) {
        var ch = this.plan[i];
        var rs = runs.filter(function (r) { return r.chapter === i + 1; });
        var pass = rs.length ? rs.filter(function (r) { return r.clear; }).length / rs.length : null;
        var lo = ch.passMin === undefined ? 0.55 : ch.passMin;
        var hi = ch.passMax === undefined ? 0.85 : ch.passMax;
        out.push({
          chapter: i + 1, name: ch.name || ('第' + (i + 1) + '章'),
          runs: rs.length, pass: pass,
          target: [lo, hi],
          verdict: pass === null ? '无样本' : (pass < lo ? '偏难' : (pass > hi ? '偏易' : '达标'))
        });
      }
      return out;
    }
  };
  K.Tension = Tension;

  /* ------------------------------------------------------------ 其余小工具 */
  K.util = {
    id: function (s) { return document.getElementById(s); },
    txt: function (el, s) { if (el) el.textContent = s; },
    fmt: function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
    time: function (sec) {
      sec = Math.max(0, sec);
      var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      return (m > 0 ? m + ':' + String(s).padStart(2, '0') : s + 's');
    },
    uid: function () { return Math.random().toString(36).slice(2, 9); },
    // 触屏摇杆（left/bottom 定位，返回归一向量）
    stick: function (el, onChange) {
      var active = false, cx = 0, cy = 0, R = 44, vx = 0, vy = 0, pid = null;
      function setFrom(px, py) {
        var dx = px - cx, dy = py - cy;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var k = Math.min(1, d / R);
        vx = (dx / d) * k; vy = (dy / d) * k;
        if (onChange) onChange(vx, vy);
      }
      el.addEventListener('pointerdown', function (e) {
        active = true; pid = e.pointerId;
        var r = el.getBoundingClientRect();
        cx = r.left + r.width / 2; cy = r.top + r.height / 2; R = r.width * 0.42;
        el.setPointerCapture(e.pointerId);
        setFrom(e.clientX, e.clientY);
        e.preventDefault();
      });
      el.addEventListener('pointermove', function (e) {
        if (!active || e.pointerId !== pid) return;
        setFrom(e.clientX, e.clientY);
      });
      function end(e) {
        if (e.pointerId !== pid) return;
        active = false; vx = 0; vy = 0;
        if (onChange) onChange(0, 0);
      }
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      return { get: function () { return { x: vx, y: vy }; }, reset: function () { vx = 0; vy = 0; } };
    }
  };

  K.version = '1.0.0';
  K.ready = true;
})(window);
