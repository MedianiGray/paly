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

  root.PALY_NET = NET;
})(window);
