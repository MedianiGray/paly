/**
 * paly · 云端档后端（腾讯云开发 CloudBase 云函数版）
 *
 * 部署：见 cloud/DEPLOY.md 第 B 节。触发方式选「HTTP 访问服务」，
 * 路径填 /rank，则对外地址形如 https://<环境ID>.service.tcloudbase.com/rank
 *
 * 接口契约与 Cloudflare 版一致：
 *   GET  /health               -> { ok, v, pages }
 *   GET  /top?k=<key>&n=<n>    -> { ok, rows:[{n,s,r,t}] }
 *   POST /runs  {k,s,r,ch}     -> { ok, id }
 *
 * 集合：paly_runs（字段 k, s, r, ch, ts, ip）—— 建集合 + 索引见 DEPLOY.md。
 */

const tcb = require('@cloudbase/node-sdk');
const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV });
const db = app.database();
const COL = 'paly_runs';

const ALLOWED_KEYS = [
  'snake', 'g2048', 'memory', 'breakout', 'reaction', 'dodge', 'minesweeper', 'typing', 'tictactoe',
  'parallax', 'gesture', 'react', 'scrcpy', 'gezi', 'cli', 'dsh', 'delay',
  'orbit', 'sched', 'raster', 'layout', 'invert', 'eventloop', 'gc', 'incparse', 'merge', 'ownership', 'jupyter', 'hooks',
  'lru', 'redis', 'btree', 'pg', 'nginx', 'git', 'frames', 'bytecode', 'vim', 'ssl'
];
const TOP_MAX = 50;
const MAX_SCORE = 99999;

const CORS = {
  'access-control-allow-origin': 'https://medianigray.github.io',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400',
  'content-type': 'application/json; charset=utf-8'
};

function reply(code, obj) {
  return { statusCode: code, headers: CORS, body: JSON.stringify(obj), isBase64Encoded: false };
}

exports.main = async (event) => {
  const method = (event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') return reply(204, {});

  const path = (event.path || '/').replace(/\/+$/, '') || '/';
  const q = event.queryStringParameters || {};

  if (path.endsWith('/health') || path === '/health') {
    return reply(200, { ok: true, v: 1, pages: 40 });
  }

  if (path.endsWith('/top')) {
    const k = String(q.k || '');
    const n = Math.min(TOP_MAX, Math.max(1, parseInt(q.n || '10', 10) || 10));
    if (!ALLOWED_KEYS.includes(k)) return reply(400, { ok: false, err: 'bad key' });
    const res = await db.collection(COL).where({ k: k }).orderBy('s', 'desc').limit(n).get();
    const rows = (res.data || []).map(function (r) {
      return { n: r.n || '匿名', s: r.s, r: r.r || '', t: r.ts, ch: r.ch || 0 };
    });
    return reply(200, { ok: true, k: k, rows: rows });
  }

  if (path.endsWith('/runs') && method === 'POST') {
    let body = event.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { return reply(400, { ok: false, err: 'bad json' }); }
    }
    body = body || {};
    const k = String(body.k || '');
    if (!ALLOWED_KEYS.includes(k)) return reply(400, { ok: false, err: 'bad key' });
    const s = Math.min(MAX_SCORE, Math.max(0, parseInt(body.s, 10) || 0));
    const r = String(body.r || '').slice(0, 12).toUpperCase();
    const ch = Math.min(9, Math.max(0, parseInt(body.ch, 10) || 0));
    const ip = (event.headers && (event.headers['x-forwarded-for'] || event.headers['x-real-ip'])) || '';

    // 同 IP 每分钟 20 次
    const since = Date.now() - 60000;
    const cnt = await db.collection(COL).where({ ip: ip, ts: db.command.gt(since) }).count();
    if ((cnt.total || 0) >= 20) return reply(429, { ok: false, err: 'slow down' });

    const doc = { k: k, s: s, r: r, ch: ch, n: '匿名', ts: Date.now(), ip: ip };
    const add = await db.collection(COL).add(doc);
    return reply(200, { ok: true, id: add.id });
  }

  return reply(404, { ok: false, err: 'not found' });
};
