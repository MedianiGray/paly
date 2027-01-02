// 无浏览器运行时探针：用 vm 跑页面全部 <script>，提供假 DOM / 假 canvas / 假 fetch。
// canvas 桩实现了真实的 2D 变换矩阵，所以统计出的包围盒是「设备像素坐标」——
// 借此可判「一帧下来画面有没有落在视口里」，而不是只看调用次数。
// 用法: node _local/harness.js games/wild.html "?selftest=1&bot=20"
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = process.argv[2] || 'games/wild.html';
const search = process.argv[3] === undefined ? '?selftest=1&bot=20' : process.argv[3];
const html = fs.readFileSync(file, 'utf8');
// 视口尺寸默认按荒野页，脚本执行后会被页面自己的 VW/VH 覆盖
let VW = 960, VH = 540;

const scripts = [];
// 外链脚本记下来：探针会替页面把它读进来内联，但浏览器在真机上未必执行它。
// 这个清单只用来断言「页面自足」，不能当成页面已经加载了它。
const externalScripts = [];
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m;
while ((m = re.exec(html))) {
  const attrs = m[1] || '';
  const sm = /src\s*=\s*["']([^"']+)["']/.exec(attrs);
  if (sm) {
    // 外链脚本（如 ../assets/kernel.js）按同源路径读进来内联，否则总线不会加载
    externalScripts.push(sm[1]);
    // 外链常带版本号（?v=20270102）用于破缓存；解析本地路径时必须把 query 剥掉，
    // 否则文件被判「缺失」，脚本静默变成一句注释——内核明明引入了却不生效，最难查
    const p = path.resolve(path.dirname(path.resolve(file)), sm[1].split('?')[0].split('#')[0]);
    if (fs.existsSync(p)) scripts.push(fs.readFileSync(p, 'utf8'));
    else scripts.push('/* missing external script: ' + sm[1] + ' */');
    continue;
  }
  scripts.push(m[2]);
}

// 受控实验：删掉世界→屏幕变换，看设备坐标覆盖率是否塌到 0（用来反证该变换是必需项）
if (process.argv.includes('--strip-transform')) {
  for (let i = 0; i < scripts.length; i++) {
    scripts[i] = scripts[i]
      .replace(/ctx\.scale\(z,\s*z\);/g, '')
      .replace(/ctx\.translate\(-view\.x[^;]*;/g, '');
  }
}
// 受控实验：拆掉营地长草的屏蔽，看营地内物件数与绘制调用差（证明它不是死代码，且确实在改画面）
if (process.argv.includes('--no-camp-mask')) {
  for (let i = 0; i < scripts.length; i++) {
    if (scripts[i].indexOf('function cellProps') < 0) continue;
    scripts[i] = scripts[i]
      .replace(/const inCamp = Math\.sqrt\([^;]*CAMP_R;/, 'const inCamp = false;')
      .replace(/if \(Math\.sqrt\(px \* px \+ py \* py\) < CAMP_R\) continue;/g, '');
  }
}
// 受控实验：暗角中心不跟随视野平移，看渐变中心偏离视口中心多少
if (process.argv.includes('--flat-vignette')) {
  for (let i = 0; i < scripts.length; i++) {
    scripts[i] = scripts[i]
      .split('view.x + view.w / 2').join('view.w / 2')
      .split('view.y + view.h / 2').join('view.h / 2');
  }
}

// ---------- 变换矩阵 + 渲染统计 ----------
const M = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const STACK = [];

function mul(n) {
  const a = M.a, b = M.b, c = M.c, d = M.d, e = M.e, f = M.f;
  M.a = a * n.a + c * n.b;
  M.b = b * n.a + d * n.b;
  M.c = a * n.c + c * n.d;
  M.d = b * n.c + d * n.d;
  M.e = a * n.e + c * n.f + e;
  M.f = b * n.e + d * n.f + f;
}
function pt(x, y) { return [M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f]; }

function newStat() {
  return {
    calls: 0, fillRect: 0, fill: 0, stroke: 0, drawImage: 0, texts: 0, paths: 0, gradients: 0,
    minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity,
    area: 0, colors: new Set(), badRects: 0, offscreenArea: 0, grads: []
  };
}
let cur = newStat();
let lastFrame = null;
const totalS = newStat();

function geoDev(s, x0, y0, x1, y1, isPath) {
  if (!isFinite(x0) || !isFinite(y0) || !isFinite(x1) || !isFinite(y1)) { s.badRects++; return; }
  if (x0 < s.minX) s.minX = x0;
  if (y0 < s.minY) s.minY = y0;
  if (x1 > s.maxX) s.maxX = x1;
  if (y1 > s.maxY) s.maxY = y1;
  const ix = Math.max(0, Math.min(VW, x1) - Math.max(0, x0));
  const iy = Math.max(0, Math.min(VH, y1) - Math.max(0, y0));
  s.area += ix * iy;
  // 出界只按矩形绘制算。路径用包围盒近似，圆形/多边形的盒子会白白把出界算大，
  // 拿它判「有没有画到屏幕外」会误判；纯路径页这条判据只能记 N/A
  if (isPath) { s.pathArea = (s.pathArea || 0) + ix * iy; return; }
  s.offscreenArea += Math.max(0.0001, (x1 - x0) * (y1 - y0)) - ix * iy;
}

function note(x, y, w, h) {
  const p1 = pt(x, y), p2 = pt(x + w, y), p3 = pt(x, y + h), p4 = pt(x + w, y + h);
  for (const s of [cur, totalS]) {
    if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) { s.badRects++; continue; }
    s.calls++;
    if (!isFinite(p1[0]) || !isFinite(p1[1]) || !isFinite(p4[0]) || !isFinite(p4[1])) { s.badRects++; continue; }
    const xs = [p1[0], p2[0], p3[0], p4[0]], ys = [p1[1], p2[1], p3[1], p4[1]];
    geoDev(s, Math.min.apply(null, xs), Math.min.apply(null, ys),
      Math.max.apply(null, xs), Math.max.apply(null, ys));
  }
}

// 路径包围盒。只统计 fillRect 会漏掉所有「beginPath→roundRect→fill」画法的页：
// 那些页面积恒为 0，覆盖率 0、出界 0 都是假的。这里把路径点记成设备坐标包围盒，
// fill()/stroke() 时把它并入面积（形状是近似，但覆盖/出界判断要的就是这个）
const PATH = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, n: 0 };
function pmark(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return;
  const p = pt(x, y);
  if (!isFinite(p[0]) || !isFinite(p[1])) return;
  if (p[0] < PATH.x0) PATH.x0 = p[0];
  if (p[1] < PATH.y0) PATH.y0 = p[1];
  if (p[0] > PATH.x1) PATH.x1 = p[0];
  if (p[1] > PATH.y1) PATH.y1 = p[1];
  PATH.n++;
}
function pbox(x, y, w, h) { pmark(x, y); pmark(x + w, y + h); }
function pathDone() {
  if (PATH.n < 2) return;
  for (const s of [cur, totalS]) geoDev(s, PATH.x0, PATH.y0, PATH.x1, PATH.y1, true);
}

const gradient = { addColorStop() { } };
const baseCtx = {
  save() { STACK.push({ a: M.a, b: M.b, c: M.c, d: M.d, e: M.e, f: M.f }); },
  restore() { const s = STACK.pop(); if (s) { M.a = s.a; M.b = s.b; M.c = s.c; M.d = s.d; M.e = s.e; M.f = s.f; } },
  setTransform(a, b, c, d, e, f) {
    if (typeof a === 'object') { M.a = a.a; M.b = a.b; M.c = a.c; M.d = a.d; M.e = a.e; M.f = a.f; }
    else { M.a = a; M.b = b; M.c = c; M.d = d; M.e = e; M.f = f; }
  },
  resetTransform() { M.a = 1; M.b = 0; M.c = 0; M.d = 1; M.e = 0; M.f = 0; },
  transform(a, b, c, d, e, f) { mul({ a, b, c, d, e, f }); },
  translate(x, y) { mul({ a: 1, b: 0, c: 0, d: 1, e: x, f: y }); },
  scale(x, y) { mul({ a: x, b: 0, c: 0, d: y, e: 0, f: 0 }); },
  rotate(r) { mul({ a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), e: 0, f: 0 }); },
  beginPath() { totalS.paths++; cur.paths++; PATH.x0 = Infinity; PATH.y0 = Infinity; PATH.x1 = -Infinity; PATH.y1 = -Infinity; PATH.n = 0; }, closePath() { },
  moveTo(x, y) { pmark(x, y); }, lineTo(x, y) { pmark(x, y); },
  arc(cx, cy, r) { pmark(cx - r, cy - r); pmark(cx + r, cy + r); },
  arcTo(x1, y1, x2, y2) { pmark(x1, y1); pmark(x2, y2); },
  ellipse(cx, cy, rx, ry) { pmark(cx - rx, cy - ry); pmark(cx + rx, cy + ry); },
  rect(x, y, w, h) { pbox(x, y, w, h); }, roundRect(x, y, w, h) { pbox(x, y, w, h); },
  quadraticCurveTo(cx, cy, x, y) { pmark(cx, cy); pmark(x, y); },
  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) { pmark(c1x, c1y); pmark(c2x, c2y); pmark(x, y); },
  fill() { if (sandbox.__drawMute) return; totalS.fill++; cur.fill++; totalS.calls++; cur.calls++; pathDone(); },
  stroke() { if (sandbox.__drawMute) return; totalS.stroke++; cur.stroke++; totalS.calls++; cur.calls++; pathDone(); },
  clip() { },
  fillText() { if (sandbox.__drawMute) return; totalS.texts++; cur.texts++; }, strokeText() { },
  fillRect(x, y, w, h) {
    if (sandbox.__drawMute) return;
    totalS.fillRect++; cur.fillRect++;
    // 全屏清屏视为新一帧开始
    if (Math.abs(x) < 1 && Math.abs(y) < 1 && w >= VW * 0.9 && h >= VH * 0.9) {
      // 只留信息更全的那一帧：多 canvas 的页会先画离屏再合成，
      // 合成那一帧调用数更少，若照旧覆盖，就会把画好的整幅换成一笔 drawImage
      if (cur.calls > 0 && frameScore(cur) >= frameScore(lastFrame)) lastFrame = cur;
      cur = newStat();
    }
    note(x, y, w, h);
  },
  strokeRect(x, y, w, h) { if (sandbox.__drawMute) return; note(x, y, w, h); },
  // 清屏也是新一帧的开始。只认全屏 fillRect 的话，先 clearRect 再画的页会
  // 把好多帧叠进同一份统计：覆盖率、出界比例、颜色数全部失真
  clearRect(x, y, w, h) {
    totalS.clearRect = (totalS.clearRect || 0) + 1;
    if ((x === undefined || Math.abs(x) < 1) && (y === undefined || Math.abs(y) < 1) &&
      (w === undefined || w >= VW * 0.9) && (h === undefined || h >= VH * 0.9)) {
      if (cur.calls > 0 && frameScore(cur) >= frameScore(lastFrame)) lastFrame = cur;
      cur = newStat();
      cur.fromClear = true;
    }
  },
  drawImage(img, a, b, c, d, e, f, g, h2) {
    if (sandbox.__drawMute) return;
    totalS.drawImage++; cur.drawImage++;
    if (arguments.length >= 9) note(e, f, g, h2);
    else if (arguments.length === 5) note(a, b, c, d);
    else note(a, b, img && img.width || 0, img && img.height || 0);
  },
  putImageData() { if (sandbox.__drawMute) return; },
  getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w, height: h }; },
  createImageData(w, h) { return { data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w, height: h }; },
  createLinearGradient() { totalS.gradients++; cur.gradients++; return gradient; },
  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    totalS.gradients++; cur.gradients++;
    // 记录渐变中心的设备坐标：暗角这类「跟随视野」的绘制是否真居中，靠这个数判
    const p = pt(x1, y1);
    const rec = { x: Math.round(p[0]), y: Math.round(p[1]), r: Math.round(r1), dev: true };
    totalS.grads.push(rec); cur.grads.push(rec);
    return gradient;
  },
  createPattern() { return {}; },
  measureText(t) { return { width: String(t || '').length * 7, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }; }
};
const ctx = new Proxy(baseCtx, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'canvas') return { width: VW, height: VH };
    const fn = function () { };
    t[k] = fn;
    return fn;
  },
  set(t, k, v) {
    if (k === 'fillStyle' || k === 'strokeStyle' || k === 'shadowColor') {
      try { totalS.colors.add(String(v)); cur.colors.add(String(v)); } catch (e) { }
    }
    t[k] = v;
    return true;
  }
});

// ---------- DOM 桩 ----------
function makeEl(tag) {
  const qCache = new Map();
  const el = {
    tagName: (tag || 'div').toUpperCase(), nodeType: 1,
    style: new Proxy({}, { get: (t, k) => (k in t ? t[k] : ''), set: (t, k, v) => { t[k] = v; return true; } }),
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c, f) { const on = f === undefined ? !this._s.has(c) : !!f; on ? this._s.add(c) : this._s.delete(c); return on; },
      contains(c) { return this._s.has(c); }
    },
    dataset: {}, children: [], childNodes: [], parentElement: null,
    textContent: '', value: '', checked: false, disabled: false, hidden: false,
    width: VW, height: VH, clientWidth: VW, clientHeight: VH, offsetWidth: VW, offsetHeight: VH,
    scrollTop: 0, scrollHeight: VH,
    appendChild(c) { if (c) c.parentElement = this; this.children.push(c); return c; },
    removeChild(c) { if (c) c.parentElement = null; return c; },
    insertBefore(c) { if (c) c.parentElement = this; this.children.push(c); return c; },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k] === undefined ? null : this[k]; },
    removeAttribute() { }, addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; },
    getBoundingClientRect() { return { left: 0, top: 0, right: VW, bottom: VH, width: VW, height: VH, x: 0, y: 0 }; },
    getContext() { return ctxOf(this); }, toDataURL() { return 'data:image/png;base64,'; }, toBlob(cb) { cb && cb(null); },
    focus() { }, blur() { }, click() { }, remove() { }, cloneNode() { return makeEl(tag); },
    // 真浏览器有 Web Animations；垫片没有它，页面的反馈动画会抛错——而 pickOption 这类
    // 动作是「记账 → 动画 → 切相位」，抛在动画上会把相位切换一起掐掉，托管就永远卡在第一题
    animate() { return { cancel() { }, finish() { }, play() { }, pause() { }, reverse() { }, onfinish: null, finished: Promise.resolve(), currentTime: 0 }; },
    getAnimations() { return []; },
    querySelector(sel) {
      // 真页面上这些选择器基本都能命中；恒返回 null 会把「有元素」误判成「没元素」
      if (!qCache.has(sel)) {
        const c = makeEl(/canvas|cv/i.test(sel) ? 'canvas' : 'div');
        c.parentElement = el;
        qCache.set(sel, c);
      }
      return qCache.get(sel);
    },
    querySelectorAll(sel) { return [this.querySelector(sel)]; }, getElementsByTagName() { return []; }
  };
  el.style.setProperty = function () { };
  // innerHTML：极简解析成占位子节点，让 el.children[j] 在假 DOM 里也能取到东西
  // 只认标签名与带引号的属性，不追求真实 HTML 语义——够页面代码跑通即可
  el.__html = '';
  Object.defineProperty(el, 'innerHTML', {
    get() { return el.__html; },
    set(v) {
      el.__html = String(v);
      el.children.length = 0;
      const re = /<([a-zA-Z][\w-]*)([^>]*)>/g;
      let m;
      while ((m = re.exec(el.__html))) {
        const tag = m[1].toLowerCase();
        if (tag === 'br' || tag === 'img' || tag === 'input' || tag === 'hr') continue;
        const child = makeEl(tag);
        child.tagName = tag.toUpperCase();
        const are = /([\w-]+)\s*=\s*["']([^"']*)["']/g;
        let a;
        while ((a = are.exec(m[2] || ''))) {
          const k = a[1] === 'class' ? 'className' : a[1];
          child[k] = a[2];
        }
        child.parentElement = el;
        el.children.push(child);
      }
    }
  });
  return el;
}

const elCache = new Map();
const root = makeEl('body');
const documentStub = {
  readyState: 'complete', hidden: false, visibilityState: 'visible',
  body: root, documentElement: makeEl('html'), head: makeEl('head'),
  createElement: (t) => makeEl(t),
  createTextNode: (t) => ({ nodeType: 3, textContent: t }),
  getElementById(id) {
    if (!elCache.has(id)) {
      const e = makeEl(/cv|canvas|stage|field|view|board/i.test(id) ? 'canvas' : 'div');
      // 真页面上这些元素都挂在 body 里，父链不能断——voice/find 的 parentElement.clientWidth 靠它
      e.parentElement = root;
      const dc = declaredCanvases.get(id);
      if (dc) {
        e.tagName = 'CANVAS';
        e.width = dc.w; e.height = dc.h;
        e.clientWidth = dc.w; e.clientHeight = dc.h;
        e.offsetWidth = dc.w; e.offsetHeight = dc.h;
      }
      elCache.set(id, e);
    }
    return elCache.get(id);
  },
  querySelector(sel) { return this.getElementById('q' + sel); },
  querySelectorAll() { return []; }, getElementsByClassName() { return []; }, getElementsByTagName() { return []; },
  addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; }
};

// 静态 HTML 里的 <canvas id="view" width="1200" height="640"> 是真存在的元素。
// 以前 getElementById 一律现造一个 960×540 的替身，于是页面画在「真尺寸画布」与
// 「替身画布」之间反复切，帧统计被切成碎块，覆盖率/色数全失真（打字页就是这么被误判的）。
// 这里先把声明过的画布登记下来：id、真宽高都给对。
const declaredCanvases = new Map();
{
  const cre = /<canvas\b([^>]*)>/gi;
  let cm;
  while ((cm = cre.exec(html))) {
    const attrs = cm[1];
    const gid = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (!gid) continue;
    const gw = /\bwidth\s*=\s*["']?(\d+)/i.exec(attrs);
    const gh = /\bheight\s*=\s*["']?(\d+)/i.exec(attrs);
    declaredCanvases.set(gid[1], {
      w: gw ? parseInt(gw[1], 10) : VW,
      h: gh ? parseInt(gh[1], 10) : VH
    });
  }
}

const store = new Map();const localStorageStub = {
  getItem(k) { return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { store.set(k, String(v)); },
  removeItem(k) { store.delete(k); }, clear() { store.clear(); },
  key(i) { return Array.from(store.keys())[i] || null; },
  get length() { return store.size; }
};

const payloads = [];
function fetchStub(url, opt) {
  try {
    if (String(url).indexOf('/report') >= 0) {
      let body = opt && opt.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { } }
      payloads.push(body);
      return Promise.resolve({ ok: true, status: 204, json: () => Promise.resolve({ ok: true }), text: () => Promise.resolve('') });
    }
  } catch (e) { }
  return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
}

function audioNode() {
  const n = {
    connect() { return n; }, disconnect() { }, start() { }, stop() { },
    gain: { value: 1, setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, setTargetAtTime() { }, cancelScheduledValues() { } },
    frequency: { value: 440, setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, cancelScheduledValues() { } },
    Q: { value: 1, setValueAtTime() { } }, type: 'sine', buffer: null, onended: null
  };
  return n;
}
// 现场合成的证据：页面若真的用 WebAudio 出声，就一定走 createOscillator/createBufferSource。
// 只数「有没有 AudioContext 对象」不够——真的出声，振荡器才会被创建
let oscCount = 0, bufSrcCount = 0;
class AudioContextStub {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = audioNode(); this.sampleRate = 48000; }
  createGain() { return audioNode(); }
  createOscillator() { oscCount++; return audioNode(); }
  createBiquadFilter() { return audioNode(); }
  createDynamicsCompressor() {
    const n = audioNode();
    n.threshold = { value: 0 }; n.knee = { value: 0 }; n.ratio = { value: 1 }; n.attack = { value: 0 }; n.release = { value: 0 };
    return n;
  }
  createBuffer(ch, len, rate) { return { length: len, sampleRate: rate, numberOfChannels: ch, getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { bufSrcCount++; return audioNode(); }
  createStereoPanner() { return audioNode(); }
  createWaveShaper() { return audioNode(); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

// ---------------------------------------------------------------------------
// 一页多画布：所有画布共用同一个 ctx，也就共用同一份帧统计。
// 后果是 A 画布画到一半，B 画布的 clearRect 把帧切断，读数取到的是「谁的半幅」说不清——
// 多画布的页（打字页的稿纸 / 键台 / 曲线）因此永远拿不到自己那幅的完整分层。
// 改法：每个画布一个 ctx 视图，换画布就当上一帧画完了，各自计数、各自成帧。
const canvasFrames = new Map();        // canvas → 最近一帧统计
let curCanvas = null;

function ctxOf(cv) {
  if (!cv.__ctxView) {
    const v = Object.create(null);
    cv.__ctxView = new Proxy(v, {
      get(t, k) {
        const f = ctx[k];
        if (typeof f !== 'function') return f;
        return function () {
          if (curCanvas !== cv) {
            // 换画布：把上一幅的这帧收进它自己的账上
            if (cur.calls > 0) {
              const prev = canvasFrames.get(curCanvas);
              if (!prev || frameScore(cur) >= frameScore(prev)) canvasFrames.set(curCanvas, cur);
            }
            curCanvas = cv;
            cur = newStat();
          }
          return f.apply(ctx, arguments);
        };
      },
      set(t, k, val) { ctx[k] = val; return true; }
    });
  }
  return cv.__ctxView;
}

// 探针要给同一页同一份随机序列：页面里的 Math.random 决定「这一局掉什么、AI 怎么走」，
// 真随机会让同一条判据两次跑出两个结论（分派页的张力就因此一次成立一次不成立）。
// 用固定种子的 mulberry32 顶上：同一页无论如何重跑，序列一致；破坏改了代码，依旧打得红。
function seededMath(seed) {
  let a = seed >>> 0;
  const rnd = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let h = 2166136261;
  for (let i = 0; i < file.length; i++) { h ^= file.charCodeAt(i); h = Math.imul(h, 16777619); }
  const M = Object.create(Math);
  M.random = rnd;
  return M;
}

const sandbox = {
  Math: seededMath(0x9e3779b9),
  console: { log: () => { }, warn: () => { }, error: () => { }, info: () => { } },
  document: documentStub, localStorage: localStorageStub, sessionStorage: localStorageStub,
  navigator: { userAgent: 'harness', maxTouchPoints: 0, hardwareConcurrency: 8, platform: 'Win32', vibrate() { return true; } },
  location: { search, href: 'http://127.0.0.1/' + file + search, host: '127.0.0.1', protocol: 'http:', pathname: '/' + file, reload() { }, assign() { } },
  fetch: fetchStub, performance: { now: () => Date.now() },
  // rAF 不直接丢弃回调，而是排队——脚本跑完后统一泵两帧。
  // 真机是「页面自己 rAF 循环着画」，旧桩返回 1 却从不回调，
  // 于是所有自己开循环的页在探针里都是「0 次绘制」，被误判成画不出来。
  requestAnimationFrame(cb) { if (typeof cb === 'function') rafQueue.push(cb); return rafSeq++; },
  cancelAnimationFrame() { },
  setTimeout: (fn) => setTimeout(fn, 0), clearTimeout: (h) => clearTimeout(h),
  setInterval: () => 0, clearInterval: () => { },
  matchMedia: () => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } }),
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  AudioContext: AudioContextStub, webkitAudioContext: AudioContextStub,
  devicePixelRatio: 1, innerWidth: 1000, innerHeight: 900, scrollX: 0, scrollY: 0,
  addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; },
  alert() { }, confirm() { return true; }, prompt() { return null; },
  Image: function () { this.width = 0; this.height = 0; this.onload = null; this.src = ''; },
  Path2D: function () { },
  btoa: (s) => Buffer.from(String(s), 'binary').toString('base64'),
  atob: (s) => Buffer.from(String(s), 'base64').toString('binary'),
  URL: URL, URLSearchParams: URLSearchParams, Blob: function () { },
  queueMicrotask: (f) => f()
};
sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
sandbox.top = sandbox; sandbox.parent = sandbox; sandbox.frameElement = null;
sandbox.document.defaultView = sandbox;
// 驱动里也要能泵帧：演示型页面的画面靠 rAF 循环，先 __jump 到第 1 步再泵，才拍得到东西
sandbox.__pumpRaf = function (n) { return pumpRaf(typeof n === 'number' && n > 0 ? n : 2); };

// 绘制快照：驱动里可以随时取一次「此刻画了多少」。
// 有了这个口，判据才能证「三章各画了一屏、而且不是同一张图」——
// 只取驱动结束那一帧的话，前面两章画了什么根本无从核。
// __drawMute 是配套的反证开关：关掉绘制后增量必须是 0，世界判据必须红。
sandbox.__drawStat = function () {
  var c = cur || {};
  var n = 0;
  try { n = c.colors ? c.colors.size : 0; } catch (e) { n = 0; }
  return { calls: c.calls | 0, fill: c.fill | 0, stroke: c.stroke | 0, texts: c.texts | 0, colors: n };
};
// 环境标记：这一份 DOM 是假的（innerHTML 只存字符串、不做节点解析）。
// 页面自检凡是要「数渲染出来的节点」，在假 DOM 下必须换等价的量法，
// 否则会把真机上好好的卡片判成 0 张 —— waste 的自检就被这样误判过。
sandbox.__fakeDom = true;
sandbox.__drawMute = false;
// 抹掉已经画下的那一帧：只停留在「不再落笔」的话，破坏前的那一帧还在，
// 判据照样能从旧画面里读数——于是破坏打不红，记成自欺。
// 两个开关要一起用：__drawMute 停笔，__drawReset 把存量清掉。
sandbox.__drawReset = function () {
  // lastFrame 也要清：探针取帧时会回看「信息更全的那一帧」，
  // 只清当前帧的话，破坏前画好的那一帧还会被当成这一屏的证据（btree 就栽在这）。
  try { cur = newStat(); lastFrame = newStat(); if (snapBefore) snapBefore = newStat(); } catch (e) { }
  return true;
};

const context = vm.createContext(sandbox);
const results = { ran: [] };
// rAF 回调队列：脚本执行完后统一泵，模拟真机的「页面自己在画」
var rafQueue = [];
var rafSeq = 1;
// 泵帧要喂「递增的模拟时间戳」，不能喂真实的 Date.now()：
// 真机 rAF 每帧隔约 16ms，而连续两次 Date.now() 常常落在同一毫秒里，
// 于是像 gc 那种「dt < 4ms 就不重画」的页会一帧都不画，被读成「画不出来」——
// 是探针的时间不走，不是页面坏了
var RAF_STEP = 1000 / 60;
var rafNow = Date.now();
function pumpRaf(times) {
  for (var k = 0; k < times && rafQueue.length; k++) {
    var batch = rafQueue; rafQueue = [];
    for (var j = 0; j < batch.length; j++) {
      rafNow += RAF_STEP;
      try { batch[j](rafNow); } catch (e) { }
    }
  }
  return rafQueue.length;
}
let runError = null;
// 单段 15 秒对「启动了整套游戏逻辑」的页在机器忙时不够：wild 那种一上来就
// 建地图、铺群系、算遮挡的页，冷启动会顶到 15 秒，报出来的是一行
// 「Script execution timed out」——读起来像页面写错了，其实是探针的预算太紧。
// 页面的自检与超时预算分开：这里给 30 秒，真正的死循环仍会被掐断
for (let i = 0; i < scripts.length; i++) {
  try {
    process.stderr.write('<' + (i + 1));
    new vm.Script(scripts[i], { filename: 'part' + (i + 1) + '.js' }).runInContext(context, { timeout: 30000 });
    results.ran.push(i + 1);
    process.stderr.write('>');
  } catch (e) {
    runError = { part: i + 1, msg: e && e.message };
    process.stderr.write('!');
    break;
  }
}

// 脚本跑完先泵两帧：真机的第一屏就是 rAF 循环画出来的那一帧。
// 只在启动阶段泵，不参与驱动后的计时（驱动仍由 __tick / Clock.tick 决定）。
pumpRaf(2);

// 用页面自己的画布逻辑尺寸做视口，别拿一个页面的尺寸去判另一个页面
try {  const pv = vm.runInContext('(typeof VW==="number")?VW:((typeof W==="number")?W:null)', context, { timeout: 5000 });
  const ph = vm.runInContext('(typeof VH==="number")?VH:((typeof H==="number")?H:null)', context, { timeout: 5000 });
  if (pv > 0 && ph > 0) { VW = pv; VH = ph; }
} catch (e) { }

function call(name) {
  try {
    const fn = sandbox[name];
    if (typeof fn !== 'function') return null;
    return fn.apply(null);
  } catch (e) { return { err: (e && e.message) || String(e) }; }
}

// 可选：跑完脚本后执行一段驱动代码（开局、托管、手动推进逻辑时间）
const drive = process.env.HARNESS_DRIVE;
let driveResult = null;
let stoppedClockForDrive = false;
// 驱动前先留一份「启动画出来的帧」。有的页只在启动时画一次，
// 一旦驱动把它清屏就不再重画，之后什么都数不到——那份帧不能丢
// 取一帧真画出来的画面。两个候选都不是永远对的：
//   cur       是当前这一帧；驱动若停在半途（只画了背景），它就是残缺帧
//   lastFrame 是上一次清屏前那一帧；驱动若刚好画完一帧，它就是「上一帧」（差一帧）
// 所以取内容更全的那一个：残缺帧只可能更少，取多的不会把完整的换成残缺的
// 帧的「信息量」评分：颜色数权重最高，其次渐变，最后调用次数。
// 只比 calls 会把「一格一格画网格」的一帧当成全景，颜色却只有 1 种
function frameScore(s) {
  if (!s) return -1;
  const c = s.colors ? s.colors.size : 0;
  // 一帧里有几种颜色，比它调了几次画笔更能说明「画没画全」：
  // 一格一格画网格能刷出几百次调用却只有 1 种颜色
  return c * 20 + (s.gradients || 0) * 10 + Math.min(s.calls || 0, 400) / 20;
}
function richerFrame() {
  // 候选：当前帧、上一帧、以及每个画布各自最全的那一帧。
  // 多画布的页上，只比 cur / lastFrame 等于「谁最后画谁赢」，
  // 结果常常是角上一块小面板把整幅稿纸挤掉——那不是在挑「最完整的画面」。
  const cands = [cur, lastFrame].concat(Array.from(canvasFrames.values()));
  let best = null;
  for (const f of cands) {
    if (!f || !f.calls) continue;
    if (!best || frameScore(f) >= frameScore(best)) best = f;
  }
  return best;
}

const snapBefore = richerFrame();
const snapBeforeCalls = snapBefore ? snapBefore.calls : 0;
if (drive) {
  // 驱动期间从零开始记帧：驱动前的启动帧另存，只有驱动真的没画时才回退到它
  cur = newStat();
  lastFrame = null;
  // 驱动前先掐掉时钟的异步续跑（看门狗降级成 setInterval 后不回调 rAF 的环境里会被启动）
  // 否则那个 33ms 定时器会和驱动里的同步 update 抢着推进状态，同一份代码两次结论不一致
  try {
    if (context.__kernel && context.__kernel.Clock && context.__kernel.Clock.stop) {
      context.__kernel.Clock.stop();
      stoppedClockForDrive = true;
    }
  } catch (e) { }
  try { driveResult = vm.runInContext(drive, context, { timeout: 120000 }); }
  catch (e) { driveResult = { err: (e && e.message) || String(e) }; }
}

// 取任何一次真画出来的完整帧，并标明它从哪来：
//   after —— 驱动之后画的（最接近「玩起来」的样子）
//   wake  —— 启动和驱动都没画，主动叫了一次 draw()/render()
//   boot  —— 只有启动那一帧（驱动反而把它清空了）
// 三种都不成立才算「这一页在本探针里画不出来」，而不是记成 0 色 0 覆盖当缺陷
let framePick = null;
let frameSource = null;
{
  const after = richerFrame();
  if (after && after.calls > 0) { framePick = after; frameSource = 'after'; }
}
if (!framePick) {
  const WAKE = ['__draw', 'draw', 'render', 'paint', 'redraw', 'compose'];
  for (const fn of WAKE) {
    if (typeof sandbox[fn] !== 'function') continue;
    for (const args of [[], [1.0], [0]]) {
      try {
        vm.runInContext('(typeof ' + fn + ' === "function") && ' + fn + '.apply(null,' + JSON.stringify(args) + ')',
          context, { timeout: 15000 });
      } catch (e) { }
      const s = richerFrame();
      if (s && s.calls > 0) { framePick = s; frameSource = 'wake:' + fn; break; }
    }
    if (framePick) break;
  }
}
if (!framePick && snapBefore && snapBefore.calls > 0) { framePick = snapBefore; frameSource = 'boot'; }
const frame = framePick || richerFrame() || cur;
function summarize(s) {
  // 暗角是这一帧最后一个径向渐变（render 里最后画）；取最后一个，不按半径猜
  let vig = s.grads.length ? s.grads[s.grads.length - 1] : null;
  const vgDist = vig ? Math.round(Math.hypot(vig.x - VW / 2, vig.y - VH / 2)) : null;
  return {
    calls: s.calls, fillRect: s.fillRect, drawImage: s.drawImage, fill: s.fill, stroke: s.stroke, texts: s.texts,
    devBbox: [Math.round(s.minX), Math.round(s.minY), Math.round(s.maxX), Math.round(s.maxY)],
    devW: Math.round(Math.max(0, s.maxX - s.minX)),
    devH: Math.round(Math.max(0, s.maxY - s.minY)),
    viewCover: +(Math.min(1, s.area / (VW * VH))).toFixed(3),
    outsideRatio: +(s.area > 0 ? (s.offscreenArea / (s.area + s.offscreenArea)) : 0).toFixed(3),
    colors: s.colors.size,
    gradients: s.gradients,
    sampleColors: Array.from(s.colors).slice(0, 10),
    badRects: s.badRects,
    vignette: vig,
    vgDist
  };
}

let expectBuild = null;
// build.txt 第一格是 BUILD 徽标，后面可能跟 git HEAD 备查；比对只认第一格
try { expectBuild = fs.readFileSync(path.join(__dirname, 'build.txt'), 'utf8').trim().split(/\s+/)[0]; } catch (e) { }

// 营地内到底有没有物件：直接问页面自己的生成函数，不读源码猜
function probeCamp() {
  const code = '(function(){'
    + 'if (typeof propsNear !== "function" || typeof CAMP_R !== "number") return null;'
    + 'var a = propsNear(0,0,CAMP_R); var inside = 0;'
    + 'for (var i=0;i<a.length;i++){var p=a[i];if (Math.sqrt(p.x*p.x+p.y*p.y) < CAMP_R-1) inside++;}'
    + 'return { around:a.length, inside:inside, campR:CAMP_R };'
    + '})()';
  try { return vm.runInContext(code, context, { timeout: 8000 }); }
  catch (e) { return { err: (e && e.message) || String(e) }; }
}

const out = {
  file, search, scripts: scripts.length, ran: results.ran, runError,
  externalScripts,
  flags: process.argv.slice(3),
  drive: drive || null,
  driveResult: driveResult,
  // 驱动里量的「世界/相机」证据提升到顶层：判据读一处，不用在 judge 里翻两层
  worldCam: (driveResult && driveResult.worldCam) || null,
  build: sandbox.__build || null,
  buildMatch: !!(expectBuild && sandbox.__build === expectBuild),
  expectBuild,
  camp: probeCamp(),
  world: (() => { try { return typeof sandbox.__worldHash === 'function' ? sandbox.__worldHash() : null; } catch (e) { return null; } })(),
  campScene: (() => { try { return typeof sandbox.__camp === 'function' ? sandbox.__camp() : null; } catch (e) { return null; } })(),
  scene: (() => { try { return typeof sandbox.__scene === 'function' ? sandbox.__scene() : null; } catch (e) { return null; } })(),
  hooks: Object.keys(sandbox).filter((k) => /^__/.test(k)),
  audit: call('__audit'),
  auditResult: sandbox.__auditResult || null,
  state: call('__state'),
  trace: sandbox.__trace || null,
  tel: call('__tel'),
  attr: call('__attr'),
  md: call('__md'),
  // 启动帧（boot）不给判据用：它是页面初始化时画的那一屏，不是「驱动之后的样子」。
  // 以前只在 read 里标来源、判据不查，结果是「把画布抹掉之后，判据改读到启动帧，照样绿」——
  // 抓到的正是这一条。现在在出口处就把 boot 帧摘掉，任何判据都拿不到它。
  frame: (/^(after|wake)/.test(String(frameSource || '')) ? summarize(frame) : null),
  // 契约层（有没有画 NaN、有没有出界）看的是「这一页到底画了什么」，与「这一帧能不能当水位证据」是两件事：
  // 前者看 frameStats，后者只看 frame。分开之后，没有受信帧的页既不会被误判 FAIL，也不会拿启动帧冒充证据。
  frameStats: summarize(frame),
  bootFrame: (frameSource === 'boot' ? summarize(frame) : null),
  frameSource,
  frameBootCalls: snapBeforeCalls,
  // 受控反证用：驱动脚本可把「破坏到底打中了没有」写进 window.__cfv，
  // 探针要把它原样带出来，否则「破坏不可及」会被读成「判据照样绿」
  cfv: sandbox.__cfv === undefined ? null : sandbox.__cfv,
  // 现场合成的证据（BASIS §一.4）：真的出声才有振荡器/缓冲源被创建
  audio: { osc: oscCount, bufSrc: bufSrcCount },
  lifetime: summarize(totalS),
  storeKeys: Array.from(store.keys())
};

console.log(JSON.stringify(out, null, 1));
process.exit(0);
