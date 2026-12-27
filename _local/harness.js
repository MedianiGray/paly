// 无浏览器运行时探针：用 vm 跑页面全部 <script>，提供假 DOM / 假 canvas / 假 fetch，
// 直接拿 __audit、state、渲染调用统计。绕开 Edge headless 在本机卡死的问题。
// 用法: node _local/harness.js games/wild.html "?selftest=1&bot=20"
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const file = process.argv[2] || 'games/wild.html';
const search = process.argv[3] === undefined ? '?selftest=1&bot=20' : process.argv[3];
const html = fs.readFileSync(file, 'utf8');

const scripts = [];
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m;
while ((m = re.exec(html))) {
  const attrs = m[1] || '';
  if (/\bsrc\s*=/.test(attrs)) continue;
  scripts.push(m[2]);
}

// ---------- 渲染统计 ----------
const stats = {
  calls: 0,
  fillRect: 0,
  fillRectArea: 0,
  fill: 0,
  stroke: 0,
  drawImage: 0,
  drawImageArea: 0,
  offscreen: 0,
  texts: 0,
  paths: 0,
  gradients: 0,
  minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity,
  colors: new Set(),
  badRects: 0,
  errors: []
};
function note(x, y, w, h) {
  if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) { stats.badRects++; return; }
  if (x < stats.minX) stats.minX = x;
  if (y < stats.minY) stats.minY = y;
  if (x + w > stats.maxX) stats.maxX = x + w;
  if (y + h > stats.maxY) stats.maxY = y + h;
}

const gradient = { addColorStop() { } };
const baseCtx = {
  save() { }, restore() { }, beginPath() { stats.paths++; }, closePath() { },
  moveTo() { }, lineTo() { }, arc() { }, arcTo() { }, ellipse() { }, rect() { }, roundRect() { },
  quadraticCurveTo() { }, bezierCurveTo() { },
  fill() { stats.calls++; stats.fill++; }, stroke() { stats.calls++; stats.stroke++; },
  clip() { }, resetTransform() { }, setTransform() { },
  translate() { }, rotate() { }, scale() { }, transform() { },
  fillText() { stats.calls++; stats.texts++; }, strokeText() { }, fillRect(x, y, w, h) {
    stats.calls++; stats.fillRect++; note(x, y, w, h);
    stats.fillRectArea += Math.abs(w * h);
  },
  strokeRect(x, y, w, h) { stats.calls++; note(x, y, w, h); },
  clearRect() { },
  drawImage(img, a, b, c, d, e, f, g, h) {
    stats.calls++; stats.drawImage++;
    if (arguments.length >= 9) note(e, f, g, h);
    else if (arguments.length === 5) note(a, b, c, d);
    else note(a, b, img && img.width || 0, img && img.height || 0);
  },
  putImageData() { }, getImageData(x, y, w, h) {
    return { data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w, height: h };
  },
  createImageData(w, h) { return { data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w, height: h }; },
  createLinearGradient() { stats.gradients++; return gradient; },
  createRadialGradient() { stats.gradients++; return gradient; },
  createPattern() { return {}; },
  measureText(t) { return { width: String(t || '').length * 7, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }; }
};
const ctx = new Proxy(baseCtx, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'canvas') return { width: 960, height: 540 };
    const fn = function () { };
    t[k] = fn;
    return fn;
  },
  set(t, k, v) {
    if (k === 'fillStyle' || k === 'strokeStyle' || k === 'shadowColor') {
      try { stats.colors.add(String(v)); } catch (e) { }
    }
    t[k] = v;
    return true;
  }
});

// ---------- DOM 桩 ----------
function makeEl(tag) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    nodeType: 1,
    style: new Proxy({}, { get: (t, k) => (k in t ? t[k] : ''), set: (t, k, v) => { t[k] = v; return true; } }),
    classList: {
      _s: new Set(),
      add(...c) { c.forEach((x) => this._s.add(x)); },
      remove(...c) { c.forEach((x) => this._s.delete(x)); },
      toggle(c, f) { const on = f === undefined ? !this._s.has(c) : !!f; on ? this._s.add(c) : this._s.delete(c); return on; },
      contains(c) { return this._s.has(c); }
    },
    dataset: {},
    children: [],
    childNodes: [],
    textContent: '',
    innerHTML: '',
    value: '',
    checked: false,
    disabled: false,
    hidden: false,
    width: 960, height: 540,
    clientWidth: 960, clientHeight: 540,
    offsetWidth: 960, offsetHeight: 540,
    scrollTop: 0, scrollHeight: 540,
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { return c; },
    insertBefore(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this[k] = v; },
    getAttribute(k) { return this[k] === undefined ? null : this[k]; },
    removeAttribute() { },
    addEventListener() { }, removeEventListener() { },
    dispatchEvent() { return true; },
    getBoundingClientRect() { return { left: 0, top: 0, right: 960, bottom: 540, width: 960, height: 540, x: 0, y: 0 }; },
    getContext() { return ctx; },
    toDataURL() { return 'data:image/png;base64,'; },
    toBlob(cb) { cb && cb(null); },
    focus() { }, blur() { }, click() { }, remove() { }, cloneNode() { return makeEl(tag); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getElementsByTagName() { return []; },
    setProperty() { }
  };
  el.style.setProperty = function () { };
  return el;
}

const elCache = new Map();
const root = makeEl('body');
const documentStub = {
  readyState: 'complete',
  hidden: false,
  visibilityState: 'visible',
  body: root,
  documentElement: makeEl('html'),
  head: makeEl('head'),
  createElement: (t) => makeEl(t),
  createTextNode: (t) => ({ nodeType: 3, textContent: t }),
  getElementById(id) {
    if (!elCache.has(id)) elCache.set(id, makeEl(/cv|canvas|stage|field/i.test(id) ? 'canvas' : 'div'));
    return elCache.get(id);
  },
  querySelector(sel) { return this.getElementById('q' + sel); },
  querySelectorAll() { return []; },
  getElementsByClassName() { return []; },
  getElementsByTagName() { return []; },
  addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; }
};

const store = new Map();
const localStorageStub = {
  getItem(k) { return store.has(k) ? store.get(k) : null; },
  setItem(k, v) { store.set(k, String(v)); },
  removeItem(k) { store.delete(k); },
  clear() { store.clear(); },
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
  } catch (e) { stats.errors.push('fetch:' + e.message); }
  return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
}

function audioNode() {
  const n = {
    connect() { return n; }, disconnect() { },
    start() { }, stop() { },
    gain: { value: 1, setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, setTargetAtTime() { }, cancelScheduledValues() { } },
    frequency: { value: 440, setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, cancelScheduledValues() { } },
    Q: { value: 1, setValueAtTime() { } },
    type: 'sine', buffer: null,
    onended: null
  };
  return n;
}
class AudioContextStub {
  constructor() { this.state = 'running'; this.currentTime = 0; this.destination = audioNode(); this.sampleRate = 48000; }
  createGain() { return audioNode(); }
  createOscillator() { return audioNode(); }
  createBiquadFilter() { return audioNode(); }
  createDynamicsCompressor() { const n = audioNode(); n.threshold = { value: 0 }; n.knee = { value: 0 }; n.ratio = { value: 1 }; n.attack = { value: 0 }; n.release = { value: 0 }; return n; }
  createBuffer(ch, len, rate) { return { length: len, sampleRate: rate, numberOfChannels: ch, getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return audioNode(); }
  createStereoPanner() { return audioNode(); }
  createWaveShaper() { return audioNode(); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

const sandbox = {
  console: { log: () => { }, warn: () => { }, error: (...a) => stats.errors.push(a.map(String).join(' ')), info: () => { } },
  document: documentStub,
  localStorage: localStorageStub,
  sessionStorage: localStorageStub,
  navigator: { userAgent: 'harness', maxTouchPoints: 0, hardwareConcurrency: 8, platform: 'Win32', vibrate() { return true; } },
  location: { search, href: 'http://127.0.0.1:8803/' + file + search, host: '127.0.0.1:8803', protocol: 'http:', pathname: '/' + file, reload() { }, assign() { } },
  fetch: fetchStub,
  performance: { now: () => Date.now() },
  requestAnimationFrame(cb) { return 1; },
  cancelAnimationFrame() { },
  setTimeout: (fn, ms) => setTimeout(fn, 0),
  clearTimeout: (h) => clearTimeout(h),
  setInterval: () => 0,
  clearInterval: () => { },
  matchMedia: () => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } }),
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  AudioContext: AudioContextStub,
  webkitAudioContext: AudioContextStub,
  devicePixelRatio: 1,
  innerWidth: 1000,
  innerHeight: 900,
  scrollX: 0, scrollY: 0,
  addEventListener() { }, removeEventListener() { }, dispatchEvent() { return true; },
  alert() { }, confirm() { return true; }, prompt() { return null; },
  navigator_clipboard: null,
  Image: function () { this.width = 0; this.height = 0; this.onload = null; this.src = ''; },
  Path2D: function () { },
  btoa: (s) => Buffer.from(String(s), 'binary').toString('base64'),
  atob: (s) => Buffer.from(String(s), 'base64').toString('binary'),
  URL: URL,
  URLSearchParams: URLSearchParams,
  Blob: function () { },
  queueMicrotask: (f) => f(),
  __payloads: payloads
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
sandbox.top = sandbox;
sandbox.parent = sandbox;
sandbox.frameElement = null;
sandbox.document.defaultView = sandbox;

const context = vm.createContext(sandbox);
const results = { file, search, scripts: scripts.length, ran: [], errors: [] };

let runError = null;
for (let i = 0; i < scripts.length; i++) {
  try {
    process.stderr.write('<' + (i + 1));
    const s = new vm.Script(scripts[i], { filename: 'part' + (i + 1) + '.js' });
    s.runInContext(context, { timeout: 15000 });
    results.ran.push(i + 1);
    process.stderr.write('>');
  } catch (e) {
    runError = { part: i + 1, msg: e && e.message, stack: (e && e.stack || '').split('\n').slice(0, 6).join(' | ') };
    process.stderr.write('!');
    break;
  }
}

function call(name, ...args) {
  try {
    const fn = sandbox[name];
    if (typeof fn !== 'function') return { err: 'no hook ' + name };
    return { value: fn.apply(null, args) };
  } catch (e) { return { err: (e && e.message) || String(e) }; }
}

const out = {
  file, search, scripts: scripts.length, ran: results.ran, runError,
  hooks: Object.keys(sandbox).filter((k) => /^__/.test(k)),
  marks: sandbox.__bootMarks || null,
  auditMarks: sandbox.__auditMarks || null,
  audit: call('__audit').value || call('__audit').err,
  auditResult: sandbox.__auditResult || null,
  state: call('__state').value || call('__state').err,
  trace: sandbox.__trace || null,
  payload: payloads[0] || null,
  tel: call('__tel').value || null,
  attr: call('__attr').value || call('__attr').err || null,
  render: {
    calls: stats.calls, fillRect: stats.fillRect, fill: stats.fill,
    stroke: stats.stroke, drawImage: stats.drawImage, texts: stats.texts,
    paths: stats.paths, gradients: stats.gradients,
    bbox: [stats.minX, stats.minY, stats.maxX, stats.maxY],
    fillRectArea: Math.round(stats.fillRectArea),
    drawImageArea: Math.round(stats.drawImageArea),
    colors: stats.colors.size,
    sampleColors: Array.from(stats.colors).slice(0, 12),
    badRects: stats.badRects
  },
  errors: stats.errors.slice(0, 10),
  storeKeys: Array.from(store.keys())
};

console.log(JSON.stringify(out, null, 1));
process.exit(0);
