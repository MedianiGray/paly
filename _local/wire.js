// 给「知识演示」页接统一内核入口：__draw / __tick。
// 只在能静态确认「绘制函数」和「按 dt 推进的函数」同时存在时才注入；
// 识别不出来的页如实跳过（保留 FAIL），不为了让闸门变绿塞一个空转的假 tick。
// 用法: node _local/wire.js [--write] [page...]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

const argv = process.argv.slice(2);
const WRITE = argv.includes('--write');
const names = argv.filter((a) => !a.startsWith('--'));

const PAGES = require('./pages.js');
const targets = names.length ? names : Object.keys(PAGES).filter((k) => PAGES[k].genre === 'demo');

const DRAW = ['draw', 'render', 'paint', 'redraw', 'compose'];
const TICK = ['tick', 'update', 'step'];

function findFn(js, name) {
  // 只认「无参」或「一个参数」的顶层函数定义，参数名必须是 dt / t / ts / now / time（时间型）
  const re = new RegExp('function\\s+' + name + '\\s*\\(([^)]*)\\)', 'g');
  let m;
  while ((m = re.exec(js))) {
    const params = (m[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
    return { name, params, index: m.index };
  }
  return null;
}

const rows = [];
// 插在最后一个 IIFE 的收尾之前；找不到就插在 </script> 之前
function write(file, html, snippet, row) {
  const end = html.lastIndexOf('</script>');
  const close = html.lastIndexOf('})();', end);
  const at = close > 0 ? close : end;
  fs.writeFileSync(file, html.slice(0, at) + snippet + html.slice(at));
  row.injected = true;
}
for (const p of targets) {
  const file = path.join(ROOT, 'games', p + '.html');
  const html = fs.readFileSync(file, 'utf8');
  const row = { page: p };
  if (html.includes('window.__draw')) { row.skip = '已有 __draw'; rows.push(row); continue; }
  const draw = DRAW.map((n) => findFn(html, n)).find(Boolean);
  const timeCands = TICK.map((n) => findFn(html, n)).filter(Boolean);
  row.draw = draw ? draw.name + '(' + draw.params.join(',') + ')' : null;
  row.tick = timeCands.length ? timeCands.map((f) => f.name + '(' + f.params.join(',') + ')').join(' / ') : null;

  // 只接受「第一个参数是时间量」的推进函数；增量型（dt）优先于时间戳型（now）
  const dtCand = timeCands.find((f) => f.params.length >= 1 && /^(dt|t|delta|d)$/.test(f.params[0]));
  const stCand = timeCands.find((f) => f.params.length >= 1 && /^(now|ts|time)$/.test(f.params[0]));
  const t = dtCand || stCand;
  row.tickOk = !!t;
  // 时间戳型（tick(now)）与增量型（tick(dt)）语义不同，注入代码要分开写
  row.stamp = !!t && !dtCand;
  if (!draw || !t) {
    // C 路：画面靠自己的 rAF 循环画、时间取 performance.now()。
    // 这类页的「时间推进」= 把内部时钟往前拨、再跑它自己的 loop() 一帧，不是另写一套推进。
    const hasNow = /function\s+now\s*\(\s*\)\s*\{[^}]*performance\.now\s*\(/.test(html);
    const loopFn = findFn(html, 'loop');
    if (draw && hasNow && loopFn) {
      row.ok = true;
      row.tick = 'loop() + now() 时钟偏移';
      if (WRITE) {
        const snippet = [
          '  // ---- 统一内核入口（wire.js 注入）：时间靠拨内部时钟，推进靠跑它自己的 loop() ----',
          '  // 没有另造推进逻辑；只是让探针能把这一页的时间往前拨，同一套判据才量得到它。',
          '  var __clkOff = 0;',
          '  var __nowOrig = now;',
          '  now = function () { return __nowOrig() + __clkOff; };',
          '  window.__draw = function () { try { ' + draw.name + '(); return true; } catch (e) { window.__drawErr = String(e); return false; } };',
          '  window.__tick = function (dt, n) {',
          '    var d = (typeof dt === "number" && dt > 0) ? dt : 1 / 60;',
          '    var c = (n | 0) > 0 ? (n | 0) : 1;',
          '    var raf = window.requestAnimationFrame;',
          '    window.requestAnimationFrame = function () { return 0; };',
          '    try { for (var i = 0; i < c; i++) { __clkOff += d * 1000; loop(); } return c; }',
          '    catch (e) { window.__tickErr = String(e); return 0; }',
          '    finally { window.requestAnimationFrame = raf; }',
          '  };'
        ].join('\n');
        write(file, html, '\n' + snippet + '\n', row);
      }
      rows.push(row);
      continue;
    }
    row.skip = !draw ? '认不出绘制函数' : '认不出按 dt 推进的函数';
    rows.push(row);
    continue;
  }
  row.ok = true;

  if (WRITE) {
    const call = row.stamp
      ? 'CLK += d * 1000; ' + t.name + '(CLK)'
      : t.name + '(d)';
    const snippet = [
      '',
      '  // ---- 统一内核入口（wire.js 注入）：让这一页也能被同一个探针拍帧、推时间 ----',
      '  // 绘制：调页面自己的 ' + draw.name + '()；推进：调自己的 ' + t.name + '(' + t.params[0] + ')。没有另造逻辑。',
      row.stamp ? '  var CLK = 0;' : '',
      '  window.__draw = function () { try { ' + draw.name + '(); return true; } catch (e) { window.__drawErr = String(e); return false; } };',
      '  window.__tick = function (dt, n) {',
      '    var d = (typeof dt === "number" && dt > 0) ? dt : 1 / 60;',
      '    var c = (n | 0) > 0 ? (n | 0) : 1;',
      '    try { for (var i = 0; i < c; i++) { ' + call + '; } return c; } catch (e) { window.__tickErr = String(e); return 0; }',
      '  };',
      ''
    ].filter((s) => s !== '').join('\n');
    write(file, html, '\n' + snippet + '\n', row);
  }
  rows.push(row);
}

for (const r of rows) {
  console.log((r.page + '            ').slice(0, 12)
    + (r.injected ? '注入 ' : (r.ok ? '可注入 ' : '跳过 ')).padEnd(8)
    + 'draw ' + (r.draw || '-').padEnd(12) + ' tick ' + (r.tick || '-').padEnd(20)
    + (r.skip || ''));
}
const okN = rows.filter((r) => r.ok).length;
console.log('\n可注入 ' + okN + ' / ' + rows.length + (WRITE ? '（已写入）' : '（dry-run，加 --write 生效）'));
