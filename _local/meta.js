// 每页「形态」提取：title / 描述 / 有无 canvas 与键盘 / 按钮与面板数 / 正文前 160 字。
// 用来给 47 页按「名字承诺的那件事」归类，而不是一律当动作游戏量九项。
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const strip = (s) => s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const files = fs.readdirSync(path.join(ROOT, 'games')).filter(f => /\.html$/i.test(f)).sort();
const out = [];
for (const f of files) {
  const html = fs.readFileSync(path.join(ROOT, 'games', f), 'utf8');
  const title = (html.match(/<title>([\s\S]*?)<\/title>/i) || [, ''])[1].trim();
  const desc = (html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)/i) || [, ''])[1].trim();
  const h = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [, ''])[1];
  const body = strip(html.slice(html.indexOf('<body')));
  out.push({
    name: f.replace(/\.html$/i, ''),
    bytes: Buffer.byteLength(html),
    title,
    h1: strip(h).slice(0, 40),
    desc: desc.slice(0, 80),
    canvas: /<canvas/i.test(html),
    ctx: /getContext\(/.test(html),
    keyboard: /addEventListener\(\s*['"]keydown/.test(html),
    pointer: /addEventListener\(\s*['"](pointerdown|mousedown|click|touchstart)/.test(html),
    buttons: (html.match(/<button/gi) || []).length,
    kernel: /assets\/kernel\.js/.test(html),
    head: body.slice(0, 150),
  });
}
fs.writeFileSync(path.join(__dirname, 'meta.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.map(o => ({ n: o.name, t: o.title, c: o.canvas ? 1 : 0, k: o.keyboard ? 1 : 0, p: o.pointer ? 1 : 0, b: o.buttons, kb: o.kernel ? 1 : 0, sz: o.bytes }))));
