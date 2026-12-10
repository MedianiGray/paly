/**
 * paly · 云端档后端（Cloudflare Workers + KV）
 *
 * 部署：见 cloud/DEPLOY.md 第 A 节。免费额度足够一个校园站点用。
 *
 * 接口契约（与 assets/net.js 对齐）：
 *   GET  /health                  -> { ok, v, pages }
 *   GET  /top?k=<key>&n=<n>       -> { ok, rows:[{n,s,r,t}] }
 *   POST /runs  {k,s,r,ch,v}      -> { ok, id }
 *
 * 设计取舍：
 *  - 只有一张榜，不做账号：不加密码、不收邮箱，一个人浏览器里的档案仍归他自己。
 *  - 允许跨域但只放行 ALLOW_ORIGIN，避免被任意网站当公开表单刷。
 *  - 同 IP 每分钟 20 次写入上限；分数上限 99999，字段长度全截断。
 */

const ALLOWED_KEYS = [
  'snake', 'g2048', 'memory', 'breakout', 'reaction', 'dodge', 'find', 'voice', 'minesweeper', 'typing', 'tictactoe',
  'parallax', 'gesture', 'react', 'scrcpy', 'gezi', 'cli', 'dsh', 'delay',
  'orbit', 'sched', 'raster', 'layout', 'invert', 'eventloop', 'gc', 'incparse', 'merge', 'ownership', 'jupyter', 'hooks',
  'lru', 'redis', 'btree', 'pg', 'nginx', 'git', 'frames', 'bytecode', 'vim', 'ssl'
];
const TOP_MAX = 50;
const WRITE_PER_MIN = 20;
const MAX_SCORE = 99999;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('origin') || '';
    const allow = env.ALLOW_ORIGIN || '*';
    const cors = {
      'access-control-allow-origin': allow === '*' ? '*' : (origin === allow ? allow : allow),
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400'
    };
    const json = (o, code = 200) => new Response(JSON.stringify(o), {
      status: code, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors }
    });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/health') return json({ ok: true, v: 1, pages: 41 });

    if (url.pathname === '/top') {
      const k = url.searchParams.get('k') || '';
      const n = Math.min(TOP_MAX, Math.max(1, parseInt(url.searchParams.get('n') || '10', 10) || 10));
      if (!ALLOWED_KEYS.includes(k)) return json({ ok: false, err: 'bad key' }, 400);
      const raw = await env.PALY.get('top:' + k);
      const rows = raw ? JSON.parse(raw) : [];
      return json({ ok: true, k: k, rows: rows.slice(0, n) });
    }

    if (url.pathname === '/runs' && req.method === 'POST') {
      let body;
      try { body = await req.json(); } catch (e) { return json({ ok: false, err: 'bad json' }, 400); }
      const k = String(body.k || '');
      if (!ALLOWED_KEYS.includes(k)) return json({ ok: false, err: 'bad key' }, 400);
      const s = Math.min(MAX_SCORE, Math.max(0, parseInt(body.s, 10) || 0));
      const r = String(body.r || '').slice(0, 12).toUpperCase();
      const ch = Math.min(9, Math.max(0, parseInt(body.ch, 10) || 0));

      const ip = req.headers.get('cf-connecting-ip') || '0';
      const gate = 'rl:' + ip + ':' + Math.floor(Date.now() / 60000);
      const hits = parseInt(await env.PALY.get(gate) || '0', 10);
      if (hits >= WRITE_PER_MIN) return json({ ok: false, err: 'slow down' }, 429);
      await env.PALY.put(gate, String(hits + 1), { expirationTtl: 120 });

      const key = 'top:' + k;
      const raw = await env.PALY.get(key);
      const rows = raw ? JSON.parse(raw) : [];
      const row = { n: '匿名', s: s, r: r, t: Date.now(), ch: ch };
      rows.push(row);
      rows.sort((a, b) => b.s - a.s);
      const id = k + '-' + row.t.toString(36);
      await env.PALY.put(key, JSON.stringify(rows.slice(0, TOP_MAX)));
      return json({ ok: true, id: id, rank: rows.findIndex(x => x.t === row.t) + 1 });
    }

    return json({ ok: false, err: 'not found' }, 404);
  }
};
