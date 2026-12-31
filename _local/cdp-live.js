/**
 * _local/cdp-live.js —— 真机像素抽查
 *
 * 为什么有这个文件：
 *   内置浏览器(bib)的 getImageData 通道不可信（同一页读到全 0，但截图里球在动），
 *   且 evaluate 常报 page_released / DEADLINE_EXCEEDED。
 *   所以真机像素改由「本机 Edge + CDP 直连」取得：真 Chromium、页面主世界、
 *   截图是合成结果，即用户眼睛看到的那一帧。
 *
 * 它做三件事：
 *   1. 在页面主世界调 __close/__jump/__draw/__tick（这是隔离世界做不到的）
 *   2. 点掉标题页的「开始」按钮，让截图是关卡画面而不是首页
 *   3. 截图 → 纯 JS 解 PNG → 在 canvas 区域量：内容占比、颜色数、上/中/下三段占比
 *
 * 用法：
 *   node _local/cdp-live.js breakout snake typing      # 只跑这几页
 *   node _local/cdp-live.js --all                      # 跑 pages.js 里全部页
 *   node _local/cdp-live.js --all --seed 7             # 带 ?seed=7
 *
 * 输出：控制台一行一页的结论 + _local/shots/live-<page>.png + _local/shots/live-report.json
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(__dirname, 'shots');
const PORT = 9223;
let PORT_ACT = PORT;
const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 抽查专用的地址参数：只为了让截图落在「正在跑」的状态，
   与闸门 pages.js 里的 qs 是两回事（那个要跑 selftest，会盖面板）。 */
const PROBE_QS = {
  tower: '?demo&d=norm&m=straight',
};

/* ---------------- 页面主世界的驱动脚本 ---------------- */
const DRIVE = `(() => {
  const R = (name, fn) => { try { return { tag: name, ok: true, v: fn() }; } catch (e) { return { tag: name, ok: false, e: String((e && e.message) || e).slice(0, 90) }; } };
  const out = { hooks: {}, steps: [] };
  ['__audit','__bot','__draw','__tick','__jump','__close','__launch','__levels','__report','__probe','__state','__forceEnd','__pause','__geo']
    .forEach((k) => { out.hooks[k] = typeof window[k]; });

  const cvs = document.getElementById('view') || document.querySelector('canvas');
  if (cvs) {
    const r = cvs.getBoundingClientRect();
    out.canvas = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
                   back: [cvs.width, cvs.height], id: cvs.id || null };
  } else { out.canvas = null; }

  // 标题页的「开始」：点掉，否则截图是首页不是关卡
  const startBtn = Array.from(document.querySelectorAll('button'))
    .filter((b) => /开始|开局|起步|进游戏|START/i.test(b.textContent || ''))[0];
  if (startBtn) { out.steps.push(R('startClick', () => { startBtn.click(); return true; })); }

  if (typeof window.__close === 'function') out.steps.push(R('close', () => { window.__close(); return true; }));
  if (typeof window.__jump === 'function') out.steps.push(R('jump1', () => { window.__jump(1); return true; }));
  if (typeof window.__launch === 'function') out.steps.push(R('launch', () => { window.__launch(); return true; }));
  if (typeof window.__bot === 'function') out.steps.push(R('botOff', () => { window.__bot(false); return true; }));

  if (typeof window.__tick === 'function') out.steps.push(R('tick60', () => { window.__tick(1 / 60, 60); return true; }));
  if (typeof window.__draw === 'function') out.steps.push(R('draw', () => { window.__draw(2); return true; }));

  // 让页面自己的 rAF 也过几帧
  out.bodyText = (document.body.innerText || '').slice(0, 200);
  return out;
})()`;

/* ---------------- 最小 CDP 客户端 ---------------- */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej, timer } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(timer);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      }
    });
    ws.addEventListener('close', () => {
      for (const [, { rej, timer }] of this.pending) { clearTimeout(timer); rej(new Error('ws closed')); }
      this.pending.clear();
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((res, rej) => {
      const timer = setTimeout(() => { this.pending.delete(id); rej(new Error('timeout ' + method)); }, 40000);
      this.pending.set(id, { res, rej, timer });
      this.ws.send(JSON.stringify(payload));
    });
  }
}

/* ---------------- PNG 解码（8bit，colorType 2/6） ---------------- */
function decodePNG(buf) {
  let pos = 8; // 跳过签名
  let w = 0, h = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`unsupported png bitDepth=${bitDepth} colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(w * h * bpp);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if (ft === 1) v = (v + a) & 255;
      else if (ft === 2) v = (v + b) & 255;
      else if (ft === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (ft === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[x] = v;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { w, h, bpp, data: out };
}

/* ---------------- 在指定矩形内量像素 ---------------- */
function measure(img, rect) {
  const x0 = Math.max(0, Math.min(img.w - 1, rect.x));
  const y0 = Math.max(0, Math.min(img.h - 1, rect.y));
  const x1 = Math.max(x0 + 1, Math.min(img.w, rect.x + rect.w));
  const y1 = Math.max(y0 + 1, Math.min(img.h, rect.y + rect.h));
  const bands = [
    { name: 'top', y0, y1: y0 + Math.round((y1 - y0) * 0.25) },
    { name: 'mid', y0: y0 + Math.round((y1 - y0) * 0.25), y1: y0 + Math.round((y1 - y0) * 0.75) },
    { name: 'bot', y0: y0 + Math.round((y1 - y0) * 0.75), y1 },
  ];
  const totalPix = (x1 - x0) * (y1 - y0);

  // 第一遍：找底色（出现最多的那个量化色）。底色不是"内容"，
  // 否则背景本身饱和度就把占比顶到 100%，读数没意义。
  const hist = new Map();
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.w + x) * img.bpp;
      const k = ((img.data[i] >> 4) << 8) | ((img.data[i + 1] >> 4) << 4) | (img.data[i + 2] >> 4);
      hist.set(k, (hist.get(k) || 0) + 1);
    }
  }
  let bgKey = 0, bgCount = -1;
  for (const [k, c] of hist) if (c > bgCount) { bgCount = c; bgKey = k; }
  const bg = [((bgKey >> 8) & 15) << 4, ((bgKey >> 4) & 15) << 4, (bgKey & 15) << 4];

  const lit = (i) => {
    const dr = Math.abs(img.data[i] - bg[0]);
    const dg = Math.abs(img.data[i + 1] - bg[1]);
    const db = Math.abs(img.data[i + 2] - bg[2]);
    return Math.max(dr, dg, db) > 24;         // 与底色拉开 24 以上才算画了东西
  };

  let litCount = 0, sumL = 0, maxL = 0;
  const colors = new Set();
  const lums = new Set();
  const bandLit = { top: 0, mid: 0, bot: 0 };
  const bandPix = { top: 0, mid: 0, bot: 0 };
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.w + x) * img.bpp;
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
      const L = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
      sumL += L; if (L > maxL) maxL = L;
      lums.add(L);
      const on = lit(i);
      if (on) { litCount++; colors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)); }
      for (const bd of bands) {
        if (y >= bd.y0 && y < bd.y1) { bandPix[bd.name]++; if (on) bandLit[bd.name]++; }
      }
    }
  }
  const pct = (a, b) => (b ? +(100 * a / b).toFixed(2) : 0);
  return {
    area: [x0, y0, x1 - x0, y1 - y0],
    bg: `#${bg.map((v) => v.toString(16).padStart(2, '0')).join('')}`,
    contentPct: pct(litCount, totalPix),
    avgL: +(sumL / totalPix).toFixed(1),
    maxL,
    colors: colors.size,
    lums: lums.size,
    topPct: pct(bandLit.top, bandPix.top),
    midPct: pct(bandLit.mid, bandPix.mid),
    botPct: pct(bandLit.bot, bandPix.bot),
  };
}

/* ---------------- 起 Edge ---------------- */
function findBrowser() {
  for (const p of EDGE_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('没找到 Edge/Chrome');
}

async function launchBrowser() {
  // 上一轮可能留下还活着的实例：先探端口，能连就直接复用，不再起第二个
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    const j = await r.json();
    if (j && j.webSocketDebuggerUrl) return { child: null, info: j, profile: null, reused: true, port: PORT };
  } catch { /* 没活着，往下起新的 */ }

  const exe = findBrowser();
  let lastErr = '';
  // 端口被占/实例被单例策略吞掉时换一个端口再来，最多三档
  for (const port of [PORT, PORT + 1, PORT + 2]) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'paly-cdp-'));
    const args = [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
      '--window-size=1280,900',
      '--hide-scrollbars',
      '--mute-audio',
      'about:blank',
    ];
    const child = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let info = null;
    for (let i = 0; i < 75; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/version`);
        info = await r.json();
        break;
      } catch (e) { lastErr = String((e.cause && e.cause.code) || e.message); await sleep(400); }
    }
    if (info) {
      PORT_ACT = port;
      return { child, info, profile, reused: false, port };
    }
    try { spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    lastErr = `port ${port}: ${lastErr}`;
  }
  throw new Error(`Edge CDP 端口没起来（${lastErr}）`);
}

async function connectWS(url) {
  const ws = new WebSocket(url);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', (e) => rej(new Error('ws error ' + (e && e.message))), { once: true });
    setTimeout(() => rej(new Error('ws open timeout')), 10000);
  });
  return ws;
}

/* ---------------- 主流程 ---------------- */
(async () => {
  const argv = process.argv.slice(2);
  const all = argv.includes('--all');
  const seedIdx = argv.indexOf('--seed');
  const seed = seedIdx >= 0 ? argv[seedIdx + 1] : null;
  const waitIdx = argv.indexOf('--wait');
  const waitMs = waitIdx >= 0 ? Number(argv[waitIdx + 1]) || 2300 : 2300;
  // --eval "<js>"：跑完固定驱动后，在页面主世界里再求一次值并打印。
  // 真机 DOM 取证（例如 #bios .bio 到底几张卡）靠它，别再用假 DOM 的读数当结论。
  const evalIdx = argv.indexOf('--eval');
  const evalExpr = evalIdx >= 0 ? argv[evalIdx + 1] : null;
  let pages = argv.filter((a) => !a.startsWith('--') && a !== seed && a !== argv[waitIdx + 1] && a !== evalExpr);
  if (all) {
    const PAGES = require('./pages.js');
    pages = Object.keys(PAGES);
  }
  if (!pages.length) { console.error('用法: node _local/cdp-live.js <page...> | --all'); process.exit(1); }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { child, info, profile } = await launchBrowser();
  const ws = await connectWS(info.webSocketDebuggerUrl);
  const cdp = new CDP(ws);

  const rows = [];
  try {
    for (const page of pages) {
      const extra = PROBE_QS[page] || '';
      const url = `https://medianigray.github.io/paly/games/${page}.html${extra || (seed ? '?seed=' + seed : '')}`;
      let row = { page, url };
      let targetId = null, sessionId = null;
      try {
        await cdp.send('Target.createTarget', { url: 'about:blank' }).then(async (r) => {
          targetId = r.targetId;
          const att = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
          sessionId = att.sessionId;
        });
        await cdp.send('Page.enable', {}, sessionId);
        await cdp.send('Emulation.setDeviceMetricsOverride',
          { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
        await cdp.send('Page.navigate', { url }, sessionId);
        await sleep(1800);

        const ev = await cdp.send('Runtime.evaluate',
          { expression: DRIVE, returnByValue: true, awaitPromise: false }, sessionId);
        row.drive = ev.result && ev.result.value ? ev.result.value : null;
        if (ev.exceptionDetails) row.driveException = String(ev.exceptionDetails.text || '').slice(0, 120);

        await sleep(waitMs);
        if (evalExpr) {
          const ev2 = await cdp.send('Runtime.evaluate',
            { expression: evalExpr, returnByValue: true, awaitPromise: false }, sessionId);
          row.evalResult = ev2.result ? ev2.result.value : null;
          if (ev2.exceptionDetails) row.evalException = String(ev2.exceptionDetails.text || '').slice(0, 160);
        }
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
        const png = Buffer.from(shot.data, 'base64');
        fs.writeFileSync(path.join(OUT_DIR, `live-${page}.png`), png);
        const img = decodePNG(png);
        row.image = { w: img.w, h: img.h, bytes: png.length };
        const cvs = row.drive && row.drive.canvas;
        row.canvasMeasure = cvs && cvs.w > 0 ? measure(img, cvs) : null;
        row.viewportMeasure = measure(img, { x: 0, y: 0, w: img.w, h: img.h });
        const cm = row.canvasMeasure;
        // 判"有没有画出来"：颜色数是主证（空白面最多十来个底色相近的量化色），
        // 内容占比只作辅证——细路径型游戏(塔防/蛇)本来就只占几个百分点。
        row.verdict = !cm ? '无 canvas'
          : cm.colors >= 12 && cm.contentPct >= 1.2 ? '有画面'
          : cm.colors >= 30 && cm.contentPct >= 0.6 ? '画面偏暗'
          : cm.contentPct > 0.2 ? '画面稀薄' : '空屏';
        row.ok = true;
      } catch (e) {
        row.ok = false;
        row.error = String(e.message || e).slice(0, 160);
      } finally {
        if (targetId) { try { await cdp.send('Target.closeTarget', { targetId }); } catch {} }
      }
      rows.push(row);
      const m = row.canvasMeasure;
      const hk = row.drive ? row.drive.hooks : {};
      console.log(
        row.ok
          ? `${page.padEnd(12)} ${row.verdict} | canvas ${row.drive && row.drive.canvas ? row.drive.canvas.w + 'x' + row.drive.canvas.h : '-'} ` +
            (m ? `底色 ${m.bg} 内容 ${m.contentPct}% 色 ${m.colors} 亮度层 ${m.lums} 三段 ${m.topPct}/${m.midPct}/${m.botPct}%` : '') +
            ` | __draw=${hk.__draw === 'function' ? 'Y' : '-'} __tick=${hk.__tick === 'function' ? 'Y' : '-'} __audit=${hk.__audit === 'function' ? 'Y' : '-'}`
          : `${page.padEnd(12)} 失败 ${row.error}`
      );
      if (evalExpr) console.log(`  [eval] ${JSON.stringify(row.evalResult)}${row.evalException ? (' 异常 ' + row.evalException) : ''}`);
    }
  } finally {
    try { ws.close(); } catch {}
    // 只杀本次起的那个实例连同它的子进程，不动用户自己的 Edge
    try { if (child) spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    fs.writeFileSync(path.join(OUT_DIR, 'live-report.json'), JSON.stringify(rows, null, 2));
    await sleep(500);
    try { if (profile) fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    console.log(`\n报告: _local\\shots\\live-report.json  截图: _local\\shots\\live-<page>.png  端口 ${PORT_ACT}`);
  }
})();
