// 联机层闸门：证明「房间码两个人真能进同一局」这件事，而不是只证明源码里有 netplay.js。
//
// 为什么单开一道闸：契约层与水位层量的都是「一个人玩得怎么样」。联机坏了不会让
// 任何一条单机判据转红——它能坏得静悄悄（码给出去没人应答、对账算不一样、断网了
// 还显示「已连接」）。所以联机的每一条都必须有自己的机器读数。
//
// 判据四条，逐页判：
//   码      host 给出的房间码是 5 位且 guest 拿到的是同一个
//   上行下行 host 真收到了对方的输入，guest 真收到了 host 的快照
//   对账    两边拿同一份数据各自算码，算出来一致
//   降级    开不了通道时必须如实记 off + 说清原因，不许假装 on
//
// 用法: node _local/net.js            写 _local/net.json
//       node _local/net.js --cf       带反证（每条判据配一个只动一件事的破坏）
//       node _local/net.js --json     打到标准输出
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');

const LABKIT_PAGES = ['btree',
  'bytecode',
  'frames',
  'gc',
  'git',
  'hooks',
  'incparse',
  'invert',
  'jupyter',
  'layout',
  'lru',
  'merge',
  'nginx',
  'orbit',
  'ownership',
  'pg',
  'raster',
  'redis',
  'sched',
  'ssl',
  'vim',
  'cli',
  'delay',
  'dsh',
  'gesture',
  'gezi',
  'parallax',
  'react',
  'scrcpy'];

const PAGES = [
  {
    page: 'snake',
    file: 'games/snake.html',
    qs: '?selftest=1',
    probe: '(function(){var a=__duel.selftest(),b=__duel.offcase(),m=__duel.matchtest(),f=__duel.fogtest();return {st:a,off:b,rm:(m||{}).again,wt:(m||{}).watch,gr:(m||{}).grace,fg:f}})()',
    brk: {
      code: '(function(){var H=NetPlay.host;NetPlay.host=function(o){var n=H(o||{});n.code="";return n}})();',
      updown: '(function(){var J=NetPlay.join;NetPlay.join=function(c,o){var n=J(c,o);if(n._bc){try{n._bc.close()}catch(e){}n._bc=null}return n}})();',
      seal: '(function(){var i=0;NetPlay.seal=function(){return "X"+(++i)}})();',
      honest: '(function(){var H=NetPlay.host;NetPlay.host=function(o){var n=H(o||{});n.info.note="";return n}})();',
      // 蛇页的这三样长在页面自己身上，破坏点就落在按钮真正调用的那个口上
      rematch: '(function(){window.__duel.again=function(){return false}})();',
      watch: '(function(){window.__duel.watch=function(){return false}})();',
      grace: '(function(){window.__duel.D.graceMs=0})();',
      // 报点局：把视野半径抬到 999 就等于没有雾，远点立刻「看得见」
      fog: '(function(){window.__duel.D.viewR=999})();'
    }
  },
  {
    page: 'reaction',
    file: 'games/reaction.html',
    qs: '?selftest=1',
    probe: '(function(){var a=__rv.selftest(),b=__rv.offcase(),d=__rv.rvb.dualtest();return {st:a,off:b,rm:a.rematch,wt:a.watch,gr:a.grace,rb:d}})()',
    brk: {
      code: '(function(){var H=NetPlay.host;NetPlay.host=function(o){var n=H(o||{});n.code="";return n}})();',
      updown: '(function(){var J=NetPlay.join;NetPlay.join=function(c,o){var n=J(c,o);if(n._bc){try{n._bc.close()}catch(e){}n._bc=null}return n}})();',
      // 这一页的对账走 roundMatch 内部：破坏点要落在「客机拿到的规则」上，
      // 换掉两边的目标分（同一批数据按不同规则算），两枚码必须不一样
      // 客机算出来的码被钉死成常量：它不再「自己算一遍」，对账必须当场翻脸
      seal: '(function(){var R=NetPlay.roundMatch;NetPlay.roundMatch=function(c){var m=R(c);var AT=m.attach;m.attach=function(n){var r=AT(n);if(r.role==="guest"){try{Object.defineProperty(r,"seal",{get:function(){return "X"},"set":function(){}})}catch(e){}}return r};return m}})();',
      honest: '(function(){var H=NetPlay.host;NetPlay.host=function(o){var n=H(o||{});n.info.note="";return n}})();',
      /* 对局产品三条：再来一场 / 观战 / 宽限——各自打一件事 */
      rematch: '(function(){var R=NetPlay.roundMatch;NetPlay.roundMatch=function(c){var m=R(c);m.rematch=function(){return false};return m}})();',
      watch: '(function(){var R=NetPlay.roundMatch;NetPlay.roundMatch=function(c){var m=R(c);var S=m.spectate;m.spectate=function(n){var r=S(n);r.role="guest";return r};return m}})();',
      grace: '(function(){var R=NetPlay.roundMatch;NetPlay.roundMatch=function(c){var o={};for(var k in (c||{}))o[k]=c[k];o.graceMs=0;var m=R(o);return m}})();',
      // 盲按局：把「我该看得见信号」钉成永远 true，手那边就不再是黑的——判据必须红
      // 「分割根本没开」：on 永远是 false，手那边就会把信号灯亮出来 —— 判据必须红
      dualview: '(function(){var d=__rv.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'g2048',
    file: 'games/g2048.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__gz.dualtest();return {du:d.du||d, gzn:d.next, gzr:__gz.dv()}})()',
    brk: {
      // 分割没开：手那边的右上角也会写出「下一块 4」
      dualview: '(function(){var d=__gz.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'sweep',
    file: 'games/sweep.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__swd.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：手那边立刻又看得见敌人
      dualview: '(function(){var d=__swd.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'wild',
    file: 'games/wild.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__wld.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：守夜的人那边敌人立刻浮出来
      dualview: '(function(){var d=__wld.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'typing',
    file: 'games/typing.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__tyv.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：盲打的人那边原文立刻浮出来
      dualview: '(function(){var d=__tyv.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'ascent',
    file: 'games/ascent.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__asc.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：盲跳的人那边平台立刻浮出来
      dualview: '(function(){var d=__asc.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'eventloop',
    file: 'games/eventloop.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__elv.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：放牌的人那边牌面立刻露出来
      dualview: '(function(){var d=__elv.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'memory',
    file: 'games/memory.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__mem.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：翻牌的人那边也看得见底牌
      dualview: '(function(){var d=__mem.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'tower',
    file: 'games/tower.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__twv.dualtest();return {du:d.du||d}})()',
    brk: {
      // 分割没开：指挥那边立刻又看得见波次表
      dualview: '(function(){var d=__twv.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'find',
    file: 'games/find.html',
    qs: '',
    onlyJudges: ['dualview'],
    probe: '(function(){var f=__find.fdv.dualtest();return {fb:f,fr:__find.dv()}})()',
    brk: {
      // 同样是「分割没开」：手那边的任务单立刻不再是空的
      dualview: '(function(){var d=__find.dvinst();d.on=function(){return false}})();'
    }
  },
  {
    page: 'minesweeper',
    file: 'games/minesweeper.html',
    qs: '?selftest=1',
    /* 这一页只声明「信息分割」一条，别的判据在这儿没有对象，记 N/A */
    onlyJudges: ['dualview'],
    probe: '(function(){var d=__ms.dualtest(),w=__ms.wiretest();return {dv:d,w:w,r:__ms.dv()}})()',
    brk: {
      // 把内核「我该看得见藏起来的那半」钉成永远 false：眼的雷就没了，必须红
      // 页面加载时就把实例建好了，破坏点必须落在「活着的那一个」上：
      // 让它永远说自己看不见藏起来的那半，眼里的雷就没了
      dualview: '(function(){var d=window.__ms.inst();d.seesHidden=function(){return false}})();'
    }
  }
];

// 判据（读的是页面自报的联机读数，与真机上走的是同一条消息路径）
const JUDGES = {
  code: {
    why: '房间码是 5 位、且两个人手上是同一个（这就是「进同一个房」的全部含义）',
    test: (r) => {
      const s = (r && r.st) || {};
      return !!(/^[A-Z0-9]{5}$/.test(String(s.code || '')) && s.sameCode === true);
    },
    read: (r) => { const s = (r && r.st) || {}; return '码 ' + (s.code || '空') + ' · 双方同码 ' + (s.sameCode === true); }
  },
  updown: {
    why: 'host 收到对方的输入、guest 收到 host 的快照——两个方向都通，才叫同一局',
    test: (r) => { const s = (r && r.st) || {}; return !!((s.up | 0) >= 1 && (s.down | 0) >= 1); },
    read: (r) => { const s = (r && r.st) || {}; return '上行 ' + (s.up | 0) + ' 条 · 下行 ' + (s.down | 0) + ' 条'; }
  },
  seal: {
    why: '两边拿同一份数据各自算一枚码，算出来必须一样；不一样说明两边的局不是同一局',
    test: (r) => { const s = (r && r.st) || {}; return !!(s.agree === true && s.guestSeal && s.guestSeal === s.hostSeal); },
    read: (r) => { const s = (r && r.st) || {}; return '本机 ' + (s.guestSeal || '—') + ' / 对面 ' + (s.hostSeal || '—'); }
  },
  honest: {
    why: '开不了通道时必须如实记 off 并说明原因（不许显示「已连接」骗人）',
    test: (r) => { const o = (r && r.off) || {}; return !!(o.ok === true && o.transport === 'off' && String(o.note || '').length > 0); },
    read: (r) => { const o = (r && r.off) || {}; return '通道 ' + (o.transport || '?') + ' · 说明 ' + ((o.note || '').slice(0, 24) || '无'); }
  },
  /* —— 座位分家：实验台上一屏两个座位，各管一半参数 —— */
  split: {
    only: LABKIT_PAGES,
    why: '一个屏两个座位要真分权：自己那半推得动、别人那半推不动（拦一次记一次）、抬闸后整排又能动——缺一条就是假分座',
    test: (r) => {
      const sp = (r && r.sp) || {};
      return !!(sp.ok === true && sp.aMoved === true && sp.bMoved === true
        && sp.otherBlocked === true && sp.freeAfterOff === true);
    },
    read: (r) => {
      const sp = (r && r.sp) || {};
      return 'A 推进 ' + (sp.aMoved === true) + ' · B 推进 ' + (sp.bMoved === true)
        + ' · 越界被拦 ' + (sp.otherBlocked === true) + (sp.denied ? '（' + sp.denied + '）' : '')
        + ' · 抬闸可动 ' + (sp.freeAfterOff === true);
    }
  },
  /* —— 对局产品层：只有提供了这几样读数的页才判，别的页记 N/A —— */
  rematch: {
    only: ['reaction', 'snake'],
    why: '一局打完能接着打：房间不清空、局数 +1、比分清零——这才叫对局产品，不是一次性演示',
    test: (r) => { const m = (r && r.rm) || {}; return !!(m.ok === true && m.series === 1 && m.codeSame === true && m.reset === true); },
    read: (r) => { const m = (r && r.rm) || {}; return '再来一场 局数 ' + (m.series | 0) + ' · 同房 ' + (m.codeSame === true) + ' · 清零 ' + (m.reset === true) + ' · 换种子 ' + (m.seedChanged === true); }
  },
  watch: {
    only: ['reaction', 'snake'],
    why: '第三个人能看：观战要收到回合推进，且不许报成绩（能看不能打）',
    test: (r) => {
      const w = (r && r.wt) || {};
      const seen = (w.round | 0) + (w.rounds | 0);
      const blocked = (w.canSubmit === false) || (w.canPress === false);
      return !!(seen >= 1 && blocked);
    },
    read: (r) => {
      const w = (r && r.wt) || {};
      const seen = (w.round | 0) + (w.rounds | 0);
      const blocked = (w.canSubmit === false) || (w.canPress === false);
      return '观战看到进程 ' + seen + ' · 看得到按不动 ' + blocked + ' · 身份 ' + (w.role || (w.watch ? 'watch' : '?'));
    }
  },
  fog: {
    only: ['snake'],
    why: '报点局要真有信息分割：视野半径之外的格与食物看不见、关掉就全可见、单机一律完整视野（降级）、观战/指挥按不动——否则「互相报点」只是文案',
    test: (r) => {
      const f = (r && r.fg) || {};
      return !!(f.ok === true && f.near === true && f.far === false && f.noFog === true
        && f.cmdBlocked === true && (f.radius | 0) >= 3 && (f.foodsHidden | 0) > 0 && f.soloFog === false);
    },
    read: (r) => {
      const f = (r && r.fg) || {};
      return '视野半径 ' + (f.radius | 0) + ' · 身边可见 ' + (f.near === true) + ' · 远点可见 ' + (f.far === true)
        + ' · 关掉全可见 ' + (f.noFog === true) + ' · 藏住食物 ' + (f.foodsHidden | 0) + ' 份 · 指挥按不动 ' + (f.cmdBlocked === true);
    }
  },
  dualview: {
    only: ['minesweeper', 'reaction', 'find', 'g2048', 'sweep', 'tower', 'memory', 'eventloop', 'ascent', 'typing', 'wild', 'dodge'],
    why: '信息分割要真分：眼看得见雷、按不动（按一次记一次拦），手看不见雷但点得动，单机回普通——缺一条就是假分割',
    test: (r) => {
      const u = (r && r.du) || {};
      if (u.kind === 'dualview') {
        return !!(u.ok === true && u.handHidden === true && u.eyeSees === true
          && u.eyeBlocked === true && u.soloPlain === true);
      }
      const f = (r && r.fb) || {};
      if (f.ok !== undefined) {
        return !!(f.ok === true && f.handMasked === true && f.handHidden === true
          && f.eyeSeesTask === true && f.eyeBlocked === true && f.soloPlain === true);
      }
      const b = (r && r.rb) || {};
      if (b.ok !== undefined) {
        return !!(b.ok === true && b.handHidden === true && b.handScored === true
          && b.eyeSees === true && b.eyeBlocked === true && b.soloPlain === true);
      }
      const d = (r && r.dv) || {};
      const w = (r && r.w) || {};
      return !!(d.ok === true && d.eyeSees === true && d.eyeSawMine === true && d.eyeBlocked === true
        && d.handSees === true && d.handHidMine === true && d.handOpened === true && d.soloPlain === true
        && w.ok === true && w.sameBoard === true && w.eyeSaw === true && w.followed === true);
    },
    read: (r) => {
      const u = (r && r.du) || {};
      if (u.kind === 'dualview') {
        // 名字跟着页面自己说：页面给了 labels 就用页面的，没给就用通用三问
        var L = (u && u.labels) || (r && r.labels) || {};
        var s1 = L.hand || '手看不见藏的那半', s2 = L.eye || '另一边看得见', s3 = L.now || '';
        return s1 + ' ' + (u.handHidden === true) + ' · ' + s2 + ' ' + (u.eyeSees === true)
          + ' · ' + (L.blocked || '另一边按不动') + ' ' + (u.eyeBlocked === true)
          + (s3 ? ' · ' + s3 : '') + ' · 退出回普通 ' + (u.soloPlain === true);
      }
      const f = (r && r.fb) || {};
      if (f.ok !== undefined) {
        return '手的单子是空的 ' + (f.handMasked === true) + ' · 客户看得见单子 ' + (f.eyeSeesTask === true)
          + ' · 客户按不动 ' + (f.eyeBlocked === true) + ' · 退出回普通 ' + (f.soloPlain === true);
      }
      const b = (r && r.rb) || {};
      if (b.ok !== undefined) {
        return '手没信号灯 ' + (b.handHidden === true) + ' · 手按得出数 ' + (b.handScored === true)
          + ' · 眼看得见灯 ' + (b.eyeSees === true) + ' · 眼按不动 ' + (b.eyeBlocked === true)
          + ' · 退出回普通 ' + (b.soloPlain === true);
      }
      const d = (r && r.dv) || {};
      const w = (r && r.w) || {};
      return '眼看到雷 ' + (d.eyeSawMine === true) + ' · 眼按不动 ' + (d.eyeBlocked === true)
        + ' · 手看不到雷 ' + (d.handHidMine === true) + ' · 手点得动 ' + (d.handOpened === true)
        + ' · 单机还原 ' + (d.soloPlain === true) + ' · 拦 ' + (d.blocked | 0) + ' 次'
        + ' · 同种子同盘 ' + (w.sameBoard === true) + ' · 对面点了跟着开 ' + (w.followed === true);
    }
  },
  grace: {
    only: ['reaction', 'snake'],
    why: '掉线先停表等人（有宽限、回来能接着打），不是一掉线就判负',
    test: (r) => { const g = (r && r.gr) || {}; return !!(g.paused === true && g.resumed === true && (g.left | 0) > 0); },
    read: (r) => { const g = (r && r.gr) || {}; return '停表 ' + (g.paused === true) + ' · 宽限 ' + (g.left | 0) + 'ms · 回来接着打 ' + (g.resumed === true); }
  }
};

PAGES.push({
  page: 'dodge',
  file: 'games/dodge.html',
  qs: '',
  onlyJudges: ['dualview'],     // 这页还没有联机层，只判分割这一条
  probe: '(function(){return {du:window.__dge.dvtest()}})()',
  // 破坏点落在「分割还开着吗」：关掉分割，缝就回到画面上，手位那条必须当场翻脸
  brk: { dualview: '(function(){var d=window.__dge.dv();d.on=function(){return false}})();' }
});

LABKIT_PAGES.forEach((name) => {
  PAGES.push({
    page: name,
    file: 'games/' + name + '.html',
    qs: '',
    onlyJudges: ['split'],     // 这页不是联机页，只判「座位分家」这一条
    probe: '(function(){return {sp:window.__labSplitTest()}})()',
    // 破坏点落在「切开」这个动作本身：切开没发生 → 两个座位都够得着整排 → 越界那一条必须当场翻脸
    brk: { split: '(function(){var L=window.__labObj();L.split=function(){return L.splitState()}})();' }
  });
});

function run(cfg, drive) {
  const env = Object.assign({}, process.env);
  env.HARNESS_DRIVE = drive;
  const out = execFileSync(process.execPath, [H, path.join(ROOT, cfg.file), cfg.qs], {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024, env
  });
  return JSON.parse(out);
}

function judgePage(cfg, breakKey) {
  const brk = breakKey ? (cfg.brk[breakKey] || '') : '';
  const drive = brk ? '(function(){' + brk + 'return ' + cfg.probe + '})()' : cfg.probe;
  let harness = null, res = null;
  try { harness = run(cfg, drive); res = harness.driveResult; } catch (e) { res = null; }
  const row = { page: cfg.page, runError: harness ? harness.runError : String('harness 出错'), results: {} };
  Object.keys(JUDGES).forEach((k) => {
    const J = JUDGES[k];
    if (cfg.onlyJudges && cfg.onlyJudges.indexOf(k) < 0) { row.results[k] = { ok: null, na: true, read: '本页不判这条' }; return; }
    if (J.only && J.only.indexOf(cfg.page) < 0) { row.results[k] = { ok: null, na: true, read: '本页不声明这条' }; return; }
    let ok = false, read = 'n/a';
    try { ok = !!J.test(res); read = J.read(res); } catch (e) { ok = false; read = '读数失败'; }
    row.results[k] = { ok, read };
  });
  return row;
}

const argv = process.argv.slice(2);
const withCf = argv.includes('--cf');
const asJson = argv.includes('--json');

const selfHash = crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(__dirname, 'net.js'))).update('\0')
  .update(fs.readFileSync(path.join(ROOT, 'assets', 'netplay.js')))
  .digest('hex').slice(0, 16);

const out = { hash: selfHash, pages: [], pass: 0, fail: 0, na: 0, cf: null };

PAGES.forEach((cfg) => {
  const row = judgePage(cfg, null);
  out.pages.push(row);
  Object.keys(row.results).forEach((k) => {
    if (row.results[k].na) { out.na = (out.na || 0) + 1; return; }
    if (row.results[k].ok) out.pass++; else out.fail++;
  });
});

if (withCf) {
  const cfRows = [];
  PAGES.forEach((cfg) => {
    Object.keys(JUDGES).forEach((k) => {
      if (cfg.onlyJudges && cfg.onlyJudges.indexOf(k) < 0) return;
      if (JUDGES[k].only && JUDGES[k].only.indexOf(cfg.page) < 0) return;
      const r = judgePage(cfg, k);
      const judged = r.results[k];
      cfRows.push({
        page: cfg.page, judge: k,
        red: judged ? judged.ok === false : false,     // 破坏了该判据赖以成立的那件事，它必须转红
        read: judged ? judged.read : 'n/a',
        others: Object.keys(r.results).filter((j) => j !== k).map((j) => [j, r.results[j].ok])
      });
    });
  });
  out.cf = {
    total: cfRows.length,
    red: cfRows.filter((x) => x.red).length,
    green: cfRows.filter((x) => !x.red).length,
    rows: cfRows
  };
}

if (asJson) {
  console.log(JSON.stringify(out, null, 1));
} else {
  console.log('联机闸门 · 版本 ' + selfHash);
  out.pages.forEach((r) => {
    const line = Object.keys(r.results).map((k) => k + (r.results[k].na ? '—' : (r.results[k].ok ? '✓' : '✗')) + '(' + r.results[k].read + ')').join(' · ');
    console.log('  ' + r.page + '  ' + line);
  });
  console.log('合计 ' + out.pass + ' 通过 / ' + out.fail + ' 失败');
  if (out.cf) {
    console.log('反证 ' + out.cf.total + ' 条：转红 ' + out.cf.red + ' · 照样绿 ' + out.cf.green);
    out.cf.rows.filter((x) => !x.red).forEach((x) => console.log('  ⚠ 自欺: ' + x.page + ' 的 ' + x.judge + ' 破坏了还绿'));
  }
  fs.writeFileSync(path.join(__dirname, 'net.json'), JSON.stringify(out, null, 1));
  console.log('→ _local/net.json');
}
