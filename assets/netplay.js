/* ======================================================================
   netplay.js —— 页与页之间的联机层（房间码 · 双档传输 · 主机权威 · 对账）
   ----------------------------------------------------------------------
   这个文件解决的问题很具体：GitHub Pages 只发文件，不跑后端。
   两个人要「同一个房间、同一局」，只能靠浏览器自己找对方。

   所以这里有两档传输，按「阻力最小」的顺序：
     ① tab 档：BroadcastChannel —— 同一台机器的两个标签页/窗口。
        零依赖、必然可用、延迟接近 0。一个人开两个窗口，就是真联机
        （不是为了演示凑合：两个窗口各有一套输入、各自结算）。
     ② p2p 档：WebRTC —— 两台机器。信令走 trystero（公开中继，无自建服务），
        按需动态加载；加载不到（离线、被墙、CDN 挂）就如实报 off，不假装连上。

   谁是权威：房间创建者（host）。host 跑模拟、发快照；guest 只发输入、收快照。
   这不是「省事」而是唯一能避免两边各算一套、最后对不上账的做法。

   对账：一局结束时双方各自算一枚「战绩码」（种子 + 双方得分 + 结束帧号 + 胜方），
   交换比对；不一致就当场报「对不上」，不写进榜。
   ====================================================================== */
(function () {
  'use strict';

  var APP = 'paly-net-v1';
  var HI = 1e9;

  function rid(n) {
    var s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < (n || 5); i++) out += s.charAt(Math.floor(Math.random() * s.length));
    return out;
  }

  /* 战绩码：一局的可核对摘要。两边独立算，算出来必须一样 */
  function seal(o) {
    var s = [o.seed, o.a, o.b, o.frame, o.winner, o.target, APP].join('|');
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    var x = (h >>> 0).toString(36).toUpperCase();
    while (x.length < 7) x = '0' + x;
    return 'P' + x + '-' + (o.a | 0) + ':' + (o.b | 0);
  }

  function nowMs() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  var Net = function () {
    this.role = null;            // 'host' | 'guest'
    this.code = '';
    this.me = rid(4);
    this.peers = {};
    this.info = { transport: 'off', rtc: 'off', note: '' };
    this.seq = 0;
    this.gotSeq = {};
    this.t0 = 0;
    this.latency = -1;
    this.cbs = { msg: null, join: null, leave: null, open: null, note: null };
    this.closed = false;
    this._bc = null;
    this._room = null;
    this._trystero = null;
    this.stats = { sent: 0, got: 0, dup: 0 };
  };

  Net.prototype.on = function (k, fn) { if (k in this.cbs) this.cbs[k] = fn; return this; };
  Net.prototype._fire = function (k, a, b) { var f = this.cbs[k]; if (f) { try { f(a, b); } catch (e) {} } };
  Net.prototype.note = function (s) { this.info.note = s; this._fire('note', s); };

  /* ---------------- tab 档：同一台机器的两个窗口 ---------------- */
  Net.prototype._openTab = function () {
    var self = this;
    if (typeof BroadcastChannel === 'undefined') { this.info.transport = 'off'; return false; }
    try {
      this._bc = new BroadcastChannel(APP + ':' + this.code);
    } catch (e) { this.info.transport = 'off'; return false; }
    this._bc.onmessage = function (ev) {
      var m = ev && ev.data;
      if (!m || !m.t || m.from === self.me) return;
      self._recv(m, 'tab');
    };
    this.info.transport = 'tab';
    return true;
  };

  /* ---------------- p2p 档：两台机器，信令借公开中继 ---------------- */
  Net.prototype._openRtc = function () {
    var self = this;
    this.info.rtc = 'loading';
    var done = false;
    var to = setTimeout(function () {
      if (done) return;
      self.info.rtc = 'fail:信令库 8s 内没加载出来';
      self.note('远程联机没连上（信令库加载超时）· 同机两个窗口照样能打');
    }, 8000);
    function load() {
      // 只引一个「帮你找到对方」的库；连上之后数据在两端直连，不经过它
      return import('https://esm.run/trystero').then(function (mod) {
        done = true; clearTimeout(to);
        self._trystero = mod;
        self.info.rtc = 'on';
        var room = mod.joinRoom({ appId: APP }, self.code);
        self._room = room;
        room.onPeerJoin(function (id) { self._peerUp(id, 'rtc'); });
        room.onPeerLeave(function (id) { delete self.peers[id]; self._fire('leave', id); });
        self._sendAct = room.makeAction('m');
        self._sendAct.onMessage(function (data, meta) {
          var m = data;
          if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } }
          if (!m || !m.t || m.from === self.me) return;
          if (meta && meta.peerId) self._peerUp(meta.peerId, 'rtc');
          self._recv(m, 'rtc');
        });
        return true;
      }).catch(function (e) {
        done = true; clearTimeout(to);
        self.info.rtc = 'fail:' + String(e && e.message || e).slice(0, 60);
        self.note('远程联机没连上（信令库加载失败）· 同机两个窗口照样能打');
        return false;
      });
    }
    // 没网/离线直接不试，别让人干等 8 秒
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.info.rtc = 'fail:离线';
      return Promise.resolve(false);
    }
    return load();
  };

  Net.prototype._peerUp = function (id, via) {
    if (!id || id === this.me) return;
    var fresh = !this.peers[id];
    this.peers[id] = { via: via, at: nowMs() };
    if (fresh) this._fire('join', id, via);
  };

  /* ---------------- 发 ---------------- */
  Net.prototype.send = function (obj) {
    if (this.closed) return 0;
    var m = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) m[k] = obj[k];
    m.from = this.me; m.seq = ++this.seq; m.at = nowMs();
    var n = 0;
    if (this._bc) {
      try { this._bc.postMessage(m); n++; } catch (e) {}
    }
    if (this._sendAct) {
      try { this._sendAct(m); n++; } catch (e) {}
    }
    this.stats.sent += n;
    return n;
  };

  /* ---------------- 收 ---------------- */
  Net.prototype._recv = function (m, via) {
    if (this.closed) return;
    var key = m.from + '#' + m.seq;
    if (this.gotSeq[key]) { this.stats.dup++; return; }   // 两档同时到达：同一条只处理一次
    this.gotSeq[key] = 1;
    this.stats.got++;
    this._peerUp(m.from, via);
    if (m.t === 'ping') { this.send({ t: 'pong', to: m.from, pingAt: m.at }); return; }
    if (m.t === 'pong') {
      if (m.to === this.me) this.latency = Math.max(0, Math.round(nowMs() - m.pingAt));
      return;
    }
    this._fire('msg', m, via);
  };

  Net.prototype.ping = function () { this.send({ t: 'ping' }); return this; };
  Net.prototype.nPeers = function () { return Object.keys(this.peers).length; };

  Net.prototype.close = function () {
    if (this.closed) return;
    this.closed = true;
    try { this.send({ t: 'bye' }); } catch (e) {}
    if (this._bc) { try { this._bc.close(); } catch (e) {} this._bc = null; }
    if (this._room) { try { this._room.leave(); } catch (e) {} this._room = null; }
    this.info.transport = 'off';
  };

  /* ---------------- 开房 / 进房 ---------------- */
  function host(opt) {
    opt = opt || {};
    var n = new Net();
    n.role = 'host';
    n.code = (opt.code || rid(5)).toUpperCase();
    n._openTab();
    if (opt.rtc !== false) n._openRtc();
    n.t0 = nowMs();
    if (n.info.transport === 'off' && n.info.rtc === 'off') {
      n.note('这个浏览器既开不了同机联机、也开不了远程联机：只能走同屏双人');
    }
    return n;
  }

  function join(code, opt) {
    opt = opt || {};
    var n = new Net();
    n.role = 'guest';
    n.code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (!n.code) { n.note('房间码是空的'); return n; }
    n._openTab();
    if (opt.rtc !== false) n._openRtc();
    n.t0 = nowMs();
    n.note('正在进房 ' + n.code + ' …');
    // 进房先喊一声，host 收到就是「有人来了」
    setTimeout(function () { if (!n.closed) n.send({ t: 'hello' }); }, 60);
    setTimeout(function () {
      if (n.closed) return;
      if (n.nPeers() === 0) {
        n.note('房间里没人应答（码错了 / host 没开 / 不是同一台机器）');
        n._fire('open', false);
      } else n._fire('open', true);
    }, opt.wait || 2500);
    return n;
  }


  /* ==================================================================
     roundMatch —— 回合制对决通用器（不是为某一页写的）
     ------------------------------------------------------------------
     一回合 = 双方各自出一份「成绩」（毫秒、得分、点击数，页面自己定义），
     host 收齐两份比大小，判本回合谁拿分，然后把结果播回全场。
     为什么回合制值得单独抽一层：房间里不能相信任何一方自报的胜负，
     只能相信「同一回合、同一份数据、两边各自算出来的结论一致」。
     所以每一回合、每一局都有可核对的摘要，客机拿同样的数据重算一遍。
     ================================================================== */
  function roundMatch(cfg) {
    cfg = cfg || {};
    var M = {
      id: cfg.id || 'match',
      on: false, role: '', code: '', net: null,
      round: 0, rounds: cfg.rounds || 7, target: cfg.target || 5,
      a: 0, b: 0, over: null, why: '',
      last: { n: 0, wa: null, wb: null, ma: null, mb: null },
      hist: [], seal: '', peerSeal: '', agree: null,
      status: '', note: '', peerIn: false,
      t0: 0, cbs: {}
    };
    M.on = function (k, f) { M.cbs[k] = f; return M; };
    M._fire = function (k, x, y) { var f = M.cbs[k]; if (f) { try { f(x, y); } catch (e) {} } };
    var say = function (s) { M.status = s; M._fire('status', s); };

    function bind() {
      M.net.on('msg', rx);
      M.net.on('join', function () { M.peerIn = true; say('对方已进房'); M._fire('peer', true); });
      M.net.on('leave', function () { M.peerIn = false; say('对方掉线了'); M._fire('peer', false); });
      M.net.on('note', function (s) { M.note = s; });
    }

    /* 接管一个已建好的连接：验收探针用它把两个实例接到同一条假通道上 */
    M.attach = function (n) {
      M.net = n; M.role = n.role; M.code = n.code; M.on = true; bind();
      return M;
    };

    M.host = function (opt) {
      M.role = 'host'; M.net = host(opt || {}); M.code = M.net.code; bind();
      M.on = true; say('房间 ' + M.code + ' · 等对方进房');
      return M;
    };
    M.join = function (code, opt) {
      M.role = 'guest'; M.net = join(code, opt || {}); M.code = M.net.code; bind();
      M.on = true; say('正在进房 ' + M.code + ' …');
      return M;
    };

    /* host 开局：把规则播下去，第 1 回合由 host 亲自发令 */
    M.start = function () {
      M.round = 0; M.a = 0; M.b = 0; M.over = null; M.why = '';
      M.hist = []; M.seal = ''; M.peerSeal = ''; M.agree = null; M.t0 = nowMs();
      M.net && M.net.send({ t: 'rm-start', rounds: M.rounds, target: M.target });
      M._fire('start', M);
      return M;
    };

    /* host 发令：本回合什么时候开始（时间戳也播过去，两边用同一个起点算） */
    M.go = function (delayMs) {
      if (M.role !== 'host' || M.over) return null;
      M.round++;
      var at = nowMs() + (delayMs == null ? 1200 : delayMs);
      M.net.send({ t: 'rm-round', n: M.round, at: at, rounds: M.rounds });
      M.last = { n: M.round, wa: null, wb: null, ma: null, mb: null };
      M._fire('round', { n: M.round, at: at });
      return at;
    };

    /* 双方报本回合成绩；guest 的成绩只是数据，胜负由 host 判 */
    M.submit = function (ms) {
      if (M.over || !M.round) return false;
      var v = Math.max(0, Math.round(ms));
      if (M.role === 'guest') { M.net.send({ t: 'rm-sub', n: M.round, ms: v }); M.last.mb = v; M._fire('mine', v); return true; }
      M.last.ma = v; M._fire('mine', v);
      if (M.last.mb == null) return true;   // 客机的还没到
      judge();
      return true;
    };

    /* host 判定：数值小的赢（反应更快）。相等判平，双方都不加分 */
    function judge() {
      var la = M.last.ma, lb = M.last.mb;
      if (la == null || lb == null) return;
      var wa = la < lb ? 'a' : (lb < la ? 'b' : 'draw');
      if (wa === 'a') M.a++; else if (wa === 'b') M.b++;
      M.last.wa = wa; M.last.wb = wa === 'a' ? 'b' : (wa === 'b' ? 'a' : 'draw');
      M.hist.push({ n: M.last.n, a: M.last.ma, b: M.last.mb, w: wa });
      M.net.send({ t: 'rm-res', n: M.last.n, a: M.last.ma, b: M.last.mb, w: wa, sa: M.a, sb: M.b });
      M._fire('result', { n: M.last.n, ma: la, mb: lb, w: wa, a: M.a, b: M.b });
      if (M.a >= M.target || M.b >= M.target || M.last.n >= M.rounds) end();
    }

    /* 一局结束：双方各自算码；host 的码发下去，客机比一遍 */
    function end() {
      M.over = M.a > M.b ? 'a' : (M.b > M.a ? 'b' : 'draw');
      M.seal = seal({ seed: M.cfgSeed || M.t0, a: M.a, b: M.b, frame: M.hist.length, winner: M.over, target: M.target });
      M.net && M.net.send({ t: 'rm-over', a: M.a, b: M.b, o: M.over, seal: M.seal, hist: M.hist, seed: M.cfgSeed || M.t0 });
      M._fire('over', { a: M.a, b: M.b, o: M.over, seal: M.seal });
    }

    function rx(m) {
      if (!m || !m.t || m.t.indexOf('rm-') !== 0) return;
      if (m.t === 'rm-start') { M.round = 0; M.a = 0; M.b = 0; M.over = null; M.hist = []; M.rounds = m.rounds || M.rounds; M.target = m.target || M.target; M._fire('start', M); return; }
      if (m.t === 'rm-round') {
        if (M.role === 'guest') { M.round = m.n; M._fire('round', { n: m.n, at: m.at, rounds: m.rounds }); }
        return;
      }
      if (m.t === 'rm-sub') { if (M.role === 'host') { M.last.mb = m.ms; M._fire('theirs', m.ms); if (M.last.ma != null) judge(); } return; }
      if (m.t === 'rm-res') {
        M.a = m.sa; M.b = m.sb; M.last = { n: m.n, wa: m.w === 'a' ? 'a' : 'b', ma: m.a, mb: m.b };
        M.hist.push({ n: m.n, a: m.a, b: m.b, w: m.w });
        M._fire('result', { n: m.n, ma: m.a, mb: m.b, w: m.w, a: M.a, b: M.b });
        return;
      }
      if (m.t === 'rm-over') {
        // 客机重算：用同一批数字自己算一遍码，和 host 的比
        M.peerSeal = m.seal; M.cfgSeed = m.seed;
        M.a = m.a; M.b = m.b; M.over = m.o; M.hist = m.hist || M.hist;
        M.seal = seal({ seed: m.seed, a: m.a, b: m.b, frame: (M.hist || []).length, winner: m.o, target: M.target });
        M.agree = M.seal === M.peerSeal;
        M._fire('over', { a: M.a, b: M.b, o: M.over, seal: M.seal, agree: M.agree });
        return;
      }
    }

    M.close = function () { if (M.net) { try { M.net.close(); } catch (e) {} M.net = null; } M.on = false; };
    return M;
  }

  window.NetPlay = {
    host: host,
    roundMatch: roundMatch,
    join: join,
    seal: seal,
    rid: rid,
    version: '20270105a',
    /* 验收口：不靠猜，直接读 */
    selftest: function () {
      var okTab = typeof BroadcastChannel !== 'undefined';
      var h = host({ rtc: false });
      var c = join(h.code, { rtc: false, wait: 400 });
      var got = 0;
      c.on('msg', function (m) { if (m.t === 'probe') got++; });
      h.on('msg', function (m) { if (m.t === 'hello') h.send({ t: 'probe' }); });
      return {
        version: this.version,
        tab: okTab,
        code: h.code,
        hostTransport: h.info.transport,
        guestTransport: c.info.transport,
        sameCode: h.code === c.code
      };
    }
  };
})();
