/* paly · 数据层：本地档 / 云端档 双模，同一套调用。
 *
 * 契约（云端后端见 cloud/worker.js 与 cloud/cloudbase/）：
 *   GET  {base}/health            -> { ok, v, pages }
 *   GET  {base}/top?k=<key>&n=<n>  -> { ok, rows: [{ n, s, r, t }] }   n=名字 s=分数 r=评级 t=时间戳
 *   POST {base}/runs              -> { ok, id }   体 { k, s, r, ch, v }
 *
 * 不填 endpoint 时 mode=local，全部走本机 localStorage，页面照旧能玩。
 */
(function (root) {
  'use strict';

  var NS = 'paly.mono';
  var RUN_RE = /^paly\.([a-z0-9]+)\.runs$/;

  function readCfg() {
    try { return JSON.parse(root.localStorage.getItem(NS) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function writeCfg(o) {
    try { root.localStorage.setItem(NS, JSON.stringify(o)); } catch (e) {}
  }
  function runsOf(key) {
    try {
      var v = JSON.parse(root.localStorage.getItem('paly.' + key + '.runs') || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  var NET = {
    version: 1,

    get endpoint() { return (readCfg().endpoint || '').replace(/\/+$/, ''); },
    get mode() { return this.endpoint ? 'cloud' : 'local'; },

    setEndpoint: function (url) {
      var o = readCfg();
      o.endpoint = String(url || '').trim().replace(/\/+$/, '');
      writeCfg(o);
      return o.endpoint;
    },

    /* 全站本机档案：遍历所有 paly.<key>.runs */
    archive: function () {
      var keys = [], total = 0, best = { score: -1, key: '', rank: '' }, last = 0, map = {};
      try {
        for (var i = 0; i < root.localStorage.length; i++) {
          var k = root.localStorage.key(i), m = RUN_RE.exec(k || '');
          if (!m) continue;
          var key = m[1], rows = runsOf(key);
          if (!rows.length) continue;
          keys.push(key); map[key] = rows.length;
          for (var j = 0; j < rows.length; j++) {
            var r = rows[j] || {};
            total++;
            var s = Number(r.score != null ? r.score : r.s) || 0;
            if (s > best.score) best = { score: s, key: key, rank: r.rank || r.r || '' };
            var t = Number(r.ts || r.t) || 0;
            if (t > last) last = t;
          }
        }
      } catch (e) {}
      return { keys: keys, perKey: map, total: total, best: best, last: last };
    },

    /* 把本机记录推到云端（逐条，最多 60 条，避免一次刷爆） */
    sync: function (limit) {
      var self = this;
      if (!self.endpoint) return Promise.reject(new Error('未接云端'));
      var a = self.archive(), sent = 0, arr = [];
      a.keys.forEach(function (k) {
        runsOf(k).slice(0, 5).forEach(function (r) {
          if (sent >= (limit || 60)) return;
          sent++;
          arr.push(NET.submit({ k: k, s: Number(r.score || r.s) || 0, r: r.rank || r.r || '', ch: r.ch || 0 }, true));
        });
      });
      return Promise.all(arr).then(function (rs) { return { sent: sent, ok: rs.filter(function (x) { return x && x.ok; }).length }; });
    },

    health: function () {
      var self = this;
      if (!self.endpoint) return Promise.reject(new Error('未接云端'));
      return fetch(self.endpoint + '/health?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.json(); });
    },

    top: function (key, n) {
      var self = this;
      if (!self.endpoint) return Promise.reject(new Error('未接云端'));
      var q = self.endpoint + '/top?k=' + encodeURIComponent(key) + '&n=' + (n || 10) + '&t=' + Date.now();
      return fetch(q, { cache: 'no-store' }).then(function (r) { return r.json(); });
    },

    submit: function (rec, silent) {
      var self = this;
      if (!self.endpoint) return Promise.resolve({ ok: false, off: true });
      var body = JSON.stringify({ k: rec.k, s: rec.s | 0, r: rec.r || '', ch: rec.ch | 0, v: 1 });
      return fetch(self.endpoint + '/runs', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: body, cache: 'no-store'
      }).then(function (r) { return r.json(); }).catch(function (e) {
        if (!silent) throw e;
        return { ok: false, err: String(e && e.message || e) };
      });
    }
  };


  /* ---------- 自动上报：全站零侵入 ----------
   * 每页存榜都走 localStorage.setItem('paly.<页>.runs', ...)。
   * 这里包一层：键命中、且已接云端时，把这次写入里最高的那条投上去。
   * 没接云端就什么都不做——本地档的行为一个字都不变。
   */
  var SENT_KEY = 'paly.mono.sent';
  var sent = {};
  try { (JSON.parse(root.localStorage.getItem(SENT_KEY) || '[]') || []).forEach(function (f) { sent[f] = 1; }); } catch (e) {}

  function persistSent() {
    var keys = Object.keys(sent);
    if (keys.length > 120) keys = keys.slice(-120);
    try { root.localStorage.setItem(SENT_KEY, JSON.stringify(keys)); } catch (e) {}
  }

  function hookStore() {
    var proto = root.Storage && root.Storage.prototype;
    if (!proto || proto.setItem.__paly) return;
    var orig = proto.setItem;
    var wrapped = function (k, v) {
      orig.call(this, k, v);
      try {
        if (!NET.autoreport || NET.mode !== 'cloud') return;
        var m = /^paly\.([a-z0-9]+)\.runs$/.exec(String(k || ''));
        if (!m) return;
        var list = JSON.parse(v || '[]');
        if (!Array.isArray(list) || !list.length) return;
        var best = null, bs = -1;
        for (var i = 0; i < list.length; i++) {
          var r = list[i] || {};
          var sc = Number(r.s != null ? r.s : r.score != null ? r.score : r.points) || 0;
          if (sc > bs) { bs = sc; best = r; }
        }
        if (!best || bs <= 0) return;
        var fp = m[1] + '|' + JSON.stringify(best).slice(0, 72);
        if (sent[fp]) return;
        sent[fp] = 1; persistSent();
        NET.submit({
          k: m[1], s: bs,
          r: String(best.r || best.rank || '').toUpperCase(),
          ch: Number(best.ch || best.chapter || best.ok || 0) || 0
        }, true);
      } catch (e) {}
    };
    wrapped.__paly = 1;
    proto.setItem = wrapped;
  }

  NET.autoreport = true;
  hookStore();

  root.PALY_NET = NET;
})(window);
