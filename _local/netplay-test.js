#!/usr/bin/env node
/* 对局产品层的闸门：观战 · 再来一场 · 断线宽限 · 观战不许报成绩
 *
 *   node _local/netplay-test.js          跑一遍
 *   node _local/netplay-test.js --cf     每条判据配一个破坏，看会不会转红
 *   node _local/netplay-test.js --json   打屏改成 JSON，读数落 _local/netplay.json
 *
 * 纯 Node 跑：给 netplay.js 一套假浏览器（假 window、假 BroadcastChannel、
 * 立即执行的假 setTimeout），然后真开两个实例在同一条假通道上打一局、
 * 再开一局、插进一个观战者、拔掉一个人的线。验的是「房间里的关系」。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const SRC0 = fs.readFileSync(path.join(ROOT, 'assets', 'netplay.js'), 'utf8');

/* ---------------- 假浏览器（每次搭一套，互不串台） ---------------- */
function boot(src) {
  const bus = new Map();
  class FakeBC {
    constructor(name) {
      this.name = name; this.onmessage = null; this.closed = false;
      if (!bus.has(name)) bus.set(name, new Set());
      bus.get(name).add(this);
    }
    postMessage(data) {
      if (this.closed) return;
      for (const ch of bus.get(this.name)) {
        if (ch === this || ch.closed) continue;
        const copy = JSON.parse(JSON.stringify(data));
        if (ch.onmessage) ch.onmessage({ data: copy });
      }
    }
    close() { this.closed = true; bus.get(this.name).delete(this); }
  }
  const sandbox = {
    window: {}, console: { log() {}, warn() {} }, Date, Math, JSON, String, Number, Object, Array,
    performance: { now: () => Date.now() },
    BroadcastChannel: FakeBC,
    setTimeout: (f) => { try { f(); } catch (e) {} return 0; },
    clearTimeout: () => {},
    import: () => Promise.reject(new Error('假环境不加载信令库')),
  };
  sandbox.window.BroadcastChannel = FakeBC;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'netplay.js' });
  return sandbox.window.NetPlay;
}

/* ---------------- 十七条判据 ---------------- */
function suite(NP, o) {
  o = o || {};
  const checks = [];
  const add = (name, cond, read) => checks.push({ name, pass: !!cond, read });

  const host = NP.roundMatch({ id: 'gate', rounds: 5, target: 3, graceMs: 8000 });
  host.host({ rtc: false });
  const guest = NP.roundMatch({ id: 'gate', rounds: 5, target: 3, graceMs: 8000 });
  guest.join(host.code, { rtc: false });

  add('同房同码', host.read().code === guest.read().code && !!host.read().code, host.read().code);
  host.start();
  add('客机收到开局', guest.read().round === 0 && guest.read().over === null);

  const round = (ms) => { host.go(0); host.submit(ms); guest.submit(ms + 100); };
  round(120); round(130); round(140);

  const H1 = host.read(), G1 = guest.read();
  add('比分到终局', H1.over === 'a' && H1.a === 3 && H1.b === 0, `host ${H1.a}:${H1.b} / guest ${G1.a}:${G1.b}`);
  add('两边码一致', H1.seal && H1.seal === G1.seal && G1.agree === true, `${H1.seal} / ${G1.seal}`);

  const codeBefore = host.read().code;
  const rematchOk = host.rematch();
  const H2 = host.read(), G2 = guest.read();
  add('再来一场不换房间', rematchOk && H2.code === codeBefore, codeBefore);
  add('再来一场局数 +1、比分清零', H2.series === 1 && H2.a === 0 && H2.b === 0 && G2.series === 1 && G2.a === 0, `series=${H2.series} ${H2.a}:${H2.b}`);
  add('系列胜场累计', H2.wins.a === 1 && G2.wins.a === 1, `host ${H2.wins.a}:${H2.wins.b} / guest ${G2.wins.a}:${G2.wins.b}`);
  add('换局换种子', H2.seed !== H1.seed, `${H1.seed} -> ${H2.seed}`);

  const watcher = NP.roundMatch({ id: 'gate', rounds: 5, target: 3 });
  watcher.spectate(NP.join(host.code, { rtc: false }));
  add('主机记到观战者', host.read().watchers >= 1, `watchers=${host.read().watchers}`);
  add('观战者身份', watcher.read().spectator === true && watcher.read().role === 'watch', watcher.read().role);
  /* 先让回合真的开起来：否则「不许报成绩」会被「还没开局」这条挡住，判据等于没验 */
  round(150);
  add('观战者收到对局进程', watcher.read().round >= 1, `round=${watcher.read().round}`);
  const beforeW = watcher.read().a + ':' + watcher.read().b;
  const ws = watcher.submit(10);
  add('观战者不许报成绩', ws === false, `submit()=${ws} round=${watcher.read().round}`);
  add('观战者只跟分不改分', watcher.read().a + ':' + watcher.read().b === beforeW, `${beforeW} -> ${watcher.read().a}:${watcher.read().b}`);

  host.net._fire('leave', 'x');
  const P1 = host.read();
  add('掉线即停表（host）', P1.paused === true && P1.graceLeft > 0, `paused=${P1.paused} left=${Math.round(P1.graceLeft)}ms`);
  add('掉线也停表（guest 收到 rm-pause）', guest.read().paused === true, `paused=${guest.read().paused}`);
  const blocked = host.go(0);
  add('停表期间不发令', blocked === null, `go()=${blocked}`);

  host.net._fire('join', 'x');
  add('宽限内回来就接着打', host.read().paused === false && host.read().graceLeft === 0, `paused=${host.read().paused}`);

  host.net._fire('leave', 'y');
  host.graceUntil = Date.now() - 1;
  const exhausted = host.tick();
  add('宽限用尽如实记账', exhausted === true && host.read().paused === true, `tick()=${exhausted}`);

  return checks;
}

/* ---------------- 反证：每条关键判据配一个只动一件事的破坏 ---------------- */
const CF = [
  { name: '再来一场直接失败', judge: '再来一场不换房间', patch: s => s.replace('if (M.role !== \'host\') return false;\n      if (!M.over) return false;', 'return false;') },
  { name: '观战者也能报成绩', judge: '观战者不许报成绩', patch: s => s.replace("M.role === 'watch' || M.paused", 'M.paused') },
  { name: '宽限时长改成 0', judge: '掉线即停表（host）', patch: s => s.replace('graceMs: cfg.graceMs == null ? 8000 : cfg.graceMs', 'graceMs: 0') },
  { name: '观战位收不到回合', judge: '观战者收到对局进程', patch: s => s.replace("if (M.role !== 'host') { M.round = m.n;", "if (M.role === 'guest') { M.round = m.n;") },
];

const normal = suite(boot(SRC0));
const pass = normal.filter(c => c.pass).length;
const fail = normal.length - pass;

const cfRows = [];
if (process.argv.includes('--cf')) {
  for (const c of CF) {
    const mutated = c.patch(SRC0);
    const changed = mutated !== SRC0;
    let row;
    if (!changed) {
      row = { name: c.name, judge: c.judge, applied: false, turnedRed: false, note: '破坏没打上（源码已变）' };
    } else {
      const res = suite(boot(mutated));
      const target = res.find(x => x.name === c.judge);
      row = { name: c.name, judge: c.judge, applied: true, turnedRed: !!(target && !target.pass), note: target ? target.read || '' : '判据缺失' };
    }
    cfRows.push(row);
  }
}

const red = cfRows.filter(r => r.turnedRed).length;
const out = {
  at: new Date().toISOString().slice(0, 10),
  version: boot(SRC0).version,
  total: normal.length, pass, fail,
  checks: normal,
  cf: cfRows.length ? { total: cfRows.length, turnedRed: red, stillGreen: cfRows.length - red, rows: cfRows } : null,
};
fs.writeFileSync(path.join(ROOT, '_local', 'netplay.json'), JSON.stringify(out, null, 2));

if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 2)); process.exit(fail ? 1 : 0); }

console.log('');
console.log('对局产品层 · ' + out.at + ' · netplay ' + out.version);
for (const c of normal) console.log('  [' + (c.pass ? 'PASS' : 'FAIL') + '] ' + c.name + (c.read ? '  — ' + c.read : ''));
console.log('');
console.log('通过 ' + pass + ' / 失败 ' + fail);
if (cfRows.length) {
  console.log('');
  for (const r of cfRows) console.log('  [' + (r.turnedRed ? 'RED' : 'GREEN?!') + '] 破坏「' + r.name + '」→ ' + r.judge + (r.note ? '  — ' + r.note : ''));
  console.log('  反证 ' + cfRows.length + ' 条：转红 ' + red + ' / 照样绿 ' + (cfRows.length - red));
}
console.log('读数 _local/netplay.json');
process.exit(fail || (cfRows.length && red !== cfRows.length) ? 1 : 0);
