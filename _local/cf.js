// 受控反证：证明水位层的每一条判据「坏掉时会转红」。
//
// 为什么要有这一步：契约层可以靠 0 FAIL 说话，水位层不能。一条判据如果
// 「页面坏成什么样它都说通过」，那它不是证据，只是装饰。结构档（只证入口存在）
// 与量化档（只有数字没有对照）都有这个风险。
//
// 做法：在页面主世界里，只破坏这条判据赖以成立的那一件事（比如把画布绘制抹掉、
// 把关表复制成同一关、把自报里的归因字段删掉），其余全不动，然后拿同一条 probe
// 重新判一次。转红 = 这条判据确实看得见坏掉；照旧绿 = 它在自欺。
//
// 用法: node _local/cf.js [page...]        只做反证，写 _local/cf.json
//       node _local/cf.js --all            全站
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const H = path.join(__dirname, 'harness.js');
const PAGES = require('./pages.js');
const PROF = path.join(__dirname, 'profiles', 'game.js');
const PROF_DEMO = path.join(__dirname, 'profiles', 'demo.js');

// 与 verify.js 同一套哈希：反证结果只对同一版判据有效
const SELF_HASH = crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(__dirname, 'verify.js'))).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'harness.js'))).update('\0')
  .update(fs.readFileSync(path.join(__dirname, 'pages.js'))).update('\0')
  .update(fs.existsSync(PROF) ? fs.readFileSync(PROF) : '').update('\0')
  .update(fs.existsSync(PROF_DEMO) ? fs.readFileSync(PROF_DEMO) : '')
  .digest('hex').slice(0, 16);

// ---- 破坏脚本：每条只动一件事，其余全不碰 ----
// 一屏世界 / 表现与声音：把这一页的画布绘制全抹掉。
// 注意不能走 document.querySelectorAll：探针的假 DOM 里它是空数组，
// 遍历 0 个画布等于什么都没破坏（第一版就栽在这，world 47 页全绿）。
// 必须经 document.querySelector('canvas') 拿到桩元素，再取它那份 ctx。
const BLANK_CANVAS =
  '(function(){var c=document.querySelector("canvas");'
  + 'var x=c&&c.getContext&&c.getContext("2d");if(!x)return "noCanvas";var n=0;'
  + 'var ks=["fillRect","strokeRect","fill","stroke","drawImage","fillText","strokeText","beginPath","arc",'
  + '"moveTo","lineTo","closePath","rect","save","restore","setTransform","clearRect","createLinearGradient",'
  + '"createRadialGradient","createPattern","translate","rotate","scale","ellipse","quadraticCurveTo",'
  + '"bezierCurveTo","clip","roundRect","putImageData"];'
  + 'for(var k=0;k<ks.length;k++){try{if(typeof x[ks[k]]==="function"){x[ks[k]]=function(){};n++}}catch(e){}}'
  + 'return n})()';

const CF_KEYS = ['world', 'polish', 'entry', 'feel', 'tension', 'depth', 'readable', 'settle', 'shell'];

const BRK = {
  // 一屏世界：把画布绘制全抹掉，这一屏就不该再被算作「画出了一个世界」
  // 世界证据有两类来源：画面（相机/帧）与页面自报的世界读数。
  // 只抹画布会漏掉第二类——这里两种一起打，判据从哪读都读不到真东西。
  world: '(function(){var out=' + BLANK_CANVAS + ';'
    + 'if(typeof window.__world==="function"){window.__world=function(){return {cols:0,rows:0,cell:0,grid:0,'
    + 'world:{w:0,h:0},view:{w:0,h:0},path:{len:0,x0:0,x1:0,dx:0,span:0},waves:0,enemies:[],leaks:0}};}'
    + 'if(typeof window.__state==="function"){var P=window.__state;window.__state=function(){var o=(P()||{});'
    + 'if(o&&typeof o==="object"){o.pathLen=0;o.enemies=0;o.mode="run"}return o}};'
    + 'return out})()',
  // 表现与声音：同一件事（没有绘制就没有色数与渐变）
  polish: BLANK_CANVAS,
  // 开场即入戏：把开局相位谎报成「已经在跑」，判据必须拒绝
  entry: '(function(){var P=window.__probe;if(typeof P!=="function")return "noProbe";'
    + 'window.__probe=function(){var o=(P()||{});o.mode="run";o.phase="run";o.state="run";return o};return 1})()',
  // 张力曲线：把关表复制成同一关，逐关参数就不再在变
  tension: '(function(){if(typeof __levels!=="function")return "noLevels";var L=__levels();'
    + 'if(!Array.isArray(L)||!L.length)return "empty";var one=L[0],out=[];'
    + 'for(var i=0;i<L.length;i++)out.push(Object.assign({},one));'
    + 'window.__levels=function(){return out};return out.length})()',
  // 系统深度：把提示、导出、回放、关表全抽空，深度就不该还剩三样
  depth: '(function(){var R=window.__report;if(typeof R==="function"){window.__report=function(){'
    + 'var o=R();if(o&&typeof o==="object"){o.tips=0;delete o.tipList}return o}}'
    + 'window.__md=function(){return ""};window.__json=function(){return {}};'
    + 'window.__export=function(){return ""};window.__replay=function(){return false};'
    + 'window.__levels=function(){return []};return 1})()',
  // 失败可读：把自报里的归因字段删掉，再判「读不读得出为什么没成」
  readable: '(function(){var R=window.__report;'
    + 'var KEYS=["rec","miss","deaths","topErr","heat","cause","why","bad","wrong","boom","errs","lives","left"];'
    + 'if(typeof R==="function"){window.__report=function(){var o=R();'
    + 'if(o&&typeof o==="object"){for(var i=0;i<KEYS.length;i++)delete o[KEYS[i]]}return o}}'
    + 'var P=window.__probe;if(typeof P==="function"){window.__probe=function(){var o=P()||{};'
    + 'if(o&&typeof o==="object"){for(var j=0;j<KEYS.length;j++)delete o[KEYS[j]]}return o}}'
    + 'return 1})()',
  // 结算完整：把一键通关废掉，结算就不该还能报出「已完成 = 总数」
  settle: '(function(){if(typeof __forceEnd!=="function")return "noForceEnd";'
    + 'window.__forceEnd=function(){return false};return 1})()',
  // 独立外壳：把覆盖层的关闭弄坏，判据必须拒绝「关完不留死路」
  shell: '(function(){if(typeof __close!=="function")return "noClose";'
    + 'window.__close=function(){return false};return 1})()'
};

// 实验台页（29 页）的破坏：这一层共用 assets/labkit.js，所以破坏可以按内核语义打，
// 不必逐页写。手感/张力/深度三样都靠 __probe 的点差，钉成常量三处就一样了；
// 世界的破坏用 __drawMute（真关绘制）而不是抹 canvas 方法——
// 这类页有的页自建 canvas、有的页走离屏，抹方法常常打偏（打偏就记不可及，不许记绿）。
const LAB_BRK = {
  world: '(function(){var c=null;try{c=document.querySelector("canvas")}catch(e){}'
    + 'if(!c)return "noFRAME";'                       // 本页没有画布：这条反证对它无对象
    + 'if(typeof window.__drawMute==="undefined")return "noMUTE";'
    + 'window.__drawMute=true;if(typeof window.__drawReset==="function")window.__drawReset();return 1})()',
  polish: '(function(){var c=null;try{c=document.querySelector("canvas")}catch(e){}'
    + 'if(!c)return "noFRAME";window.__drawMute=true;if(typeof window.__drawReset==="function")window.__drawReset();return 1})()',
  entry: '(function(){var P=window.__probe,S=window.__state;'
    + 'if(typeof P!=="function"&&typeof S!=="function")return "noPROBE";'
    + 'if(typeof P==="function")window.__probe=function(){var o=(P()||{});o.mode="run";o.phase="run";o.state="run";return o};'
    + 'if(typeof S==="function")window.__state=function(){var o=(S()||{});o.mode="run";o.phase="run";return o};'
    // 实验台页的开场证据还包含「四个任务都写了目标」：一并抽空，只谎报相位是打不红的
    + 'if(typeof window.__labMissions==="function"){var L=window.__labMissions;window.__labMissions=function(){'
    + 'var a=(L()||[]);a.forEach(function(x){if(x)x.goal=""});return a}}return 1})()',
  feel: '(function(){var C={k:1};window.__probe=function(){return Object.assign({},C)};'
    + 'window.__state=function(){return Object.assign({},C)};return 1})()',
  tension: '(function(){var C={k:1};window.__probe=function(){return Object.assign({},C)};'
    + 'window.__state=function(){return Object.assign({},C)};'
    // 台阶来自 A/B/压平三跑：让跑局不看参数、次次返回同一份读数，台阶就不存在了
    + 'if(typeof window.__labRun==="function")window.__labRun=function(){return {m:{score:7,steps:7,keys:7},p:{}}};'
    + 'if(typeof window.__labCompare==="function")window.__labCompare=function(){return {changed:0,diff:{},pa:{},pb:{}}};'
    // 系统层页的台阶读的是关表：把关表全复制成同一关，台阶必须塌。
    // 只钉 __probe/__state 打不到读关表的判据——那是「破坏挑错了地方」，不是判据绿得有理
    + 'if(typeof window.__levels==="function"){var L=window.__levels();if(L&&L.length){var one=L[0],out=[];'
    + 'for(var i=0;i<L.length;i++)out.push(Object.assign({},one));window.__levels=function(){return out}}}'
    + 'return 1})()',
  // 深度靠四件事：章读数有差、任务四档、A/B 换档、跨局累积。四件一起抽空
  depth: '(function(){window.__probe=function(){return {}};window.__state=function(){return {}};'
    + 'window.__labMissions=function(){return []};window.__labProgress=function(){return {done:0,total:0,stars:0,max:0}};'
    + 'window.__labSlots=function(){return {}};window.__labCompare=function(){return {changed:0,diff:{},pa:{},pb:{}}};'
    + 'window.__labRun=function(){return null};window.__labPreset=function(){return null};'
    + 'window.__labPresetNames=function(){return []};window.__labParams=function(){return {}};return 1})()',
  readable: '(function(){var K=["miss","wrong","lost","foul","stalls","over","fail","errs","errors","bad","fatal","timeouts"];'
    + 'var P=window.__probe,S=window.__state;'
    + 'if(typeof P==="function")window.__probe=function(){var o=(P()||{});for(var i=0;i<K.length;i++)delete o[K[i]];return o};'
    + 'if(typeof S==="function")window.__state=function(){var o=(S()||{});for(var i=0;i<K.length;i++)delete o[K[i]];return o};'
    + 'return 1})()',
  settle: '(function(){window.__forceEnd=function(){return false};'
    + 'window.__settle=function(){return {}};window.__report=function(){return {}};'
    // 实验台页的结算证据是「进度累积 + 星级 + 两个存档槽」，这三样不抽掉就还是绿
    + 'if(typeof window.__labProgress==="function")window.__labProgress=function(){return {done:0,total:0,stars:0,max:0}};'
    + 'if(typeof window.__labSlots==="function")window.__labSlots=function(){return []};'
    + 'if(typeof window.__labSave==="function")window.__labSave=function(){return false};'
    + 'return 1})()',
  shell: '(function(){window.__jump=function(){return false};'
    + 'if(typeof window.__shell==="function")window.__shell=function(){return {ok:false}};'
    // 外壳证据是「存档能回读 + 任务表都写了目标」：把回读打断、目标清空
    + 'if(typeof window.__labLoad==="function")window.__labLoad=function(){return {}};'
    + 'if(typeof window.__labMissions==="function"){var L=window.__labMissions;window.__labMissions=function(){'
    + 'var a=(L()||[]);a.forEach(function(x){if(x)x.goal=""});return a}}'
    + 'if(typeof window.__labSlots==="function")window.__labSlots=function(){return []};return 1})()'
};

const BRK_DEMO = {
  // 演示档的张力曲线原本量的是「第 1 步 / 第 2 步 / 末态」三处不同，
  // 把状态读数钉成常量就塌。但装了系统层内核的演示页（事件循环）改读关表压力台阶——
  // 只钉状态打不到它，关表也得一起压平，否则这条反证是「打错地方」而不是「判据站得住」。
  tension: '(function(){var C={mode:"x",k:1};window.__probe=function(){return C};'
    + 'if(typeof window.__levels==="function"){var L=window.__levels();if(L&&L.length){var one=L[0],out=[];'
    + 'for(var i=0;i<L.length;i++)out.push(Object.assign({},one));window.__levels=function(){return out}}}'
    + 'return 1})()',
  // 演示档的深度量的是「状态字段数 + 页面自检断言数」；两样都抽掉
  depth: '(function(){window.__probe=function(){return {}};'
    + 'window.__audit=function(){return {total:0}};return 1})()',
  // 演示档的外壳量的是「到终态还能跳回第 1 步」；把跳关废掉
  shell: '(function(){window.__jump=function(){return false};return 1})()'
};

// 各页的钩子名并不统一（`ascent` 没有 `__probe`，只有 `__state`；`__close` 在多数页叫 `__shell`）。
// 原来按统一钩子名写破坏，结果一半页的破坏直接落空（记成「不可及」），
// 另一半盲赋值造出假红。现在按页面真实存在的钩子选名字。
const HOOKS_OF = {
  // 每页入口名不同，候选按「这一页真的挂了哪个」挑；顺序按判据实际读取的那个钩子排
  entry: ['__entryAll', '__probe', '__state'],
  depth: ['__deep', '__md', '__diag', '__state', '__report'],
  tension: ['__levels', '__curve', '__bot'],
  readable: ['__attr', '__report', '__diag', '__state'],
  settle: ['__settle', '__forceEnd'],
  shell: ['__shell', '__close', '__ov'],
  feel: ['__feel'],
  world: ['__world', '__state']
};

function hookNames(file) {
  const set = new Set();       // 页面自有（严格 window.__X）
  const all = new Set();       // 加上外链里内核开的（别名 w.__X）
  // 页面自己的源码只认 window.__X（严格）；引入的内核脚本额外认别名（w.__settle = ...）。
  // 为什么分开：对全站一律放宽，会让本来靠 window.__X 定位的老页选到别的钩子，
  // 破坏打偏、判据照样绿——自欺反而更多。这一条是量出来的，不是猜的。
  const grab = (text, loose) => {
    const re = loose
      ? /[A-Za-z_$][\w$.]*\.(__[A-Za-z0-9_]+)\s*=/g
      : /window\.(__[A-Za-z0-9_]+)\s*=/g;
    let m; while ((m = re.exec(text))) set.add(m[1]);
  };
  try {
    const full = path.join(ROOT, file);
    grab(fs.readFileSync(full, 'utf8'), false);
    for (const x of set) all.add(x);
    // 页面引入的内核脚本里也开着钩子（syskit 的 __settle/__shell/__modes…）。
    // 只扫页面源码会把「内核开的读数口」当成不存在，反证于是无处可打，
    // 判据看着绿、其实是自欺——所以外链脚本要一起扫。
    const re2 = /<script\b[^>]*src\s*=\s*["']([^"']+)["']/g;
    let m2;
    const html = fs.readFileSync(full, 'utf8');
    while ((m2 = re2.exec(html))) {
      const p2 = path.resolve(path.dirname(full), m2[1].split('?')[0].split('#')[0]);
      if (fs.existsSync(p2)) { const before = new Set(all); grabMore(fs.readFileSync(p2, 'utf8'), all); }
    }
  } catch (e) { }
  all.own = set;          // 页面自有集合挂上去：破坏要不要走内核那套，取决于这个
  return all;
}

// 外链脚本：只加进 all（不打进页面自有集合），避免把老页的破坏目标换掉
function grabMore(text, target) {
  const re = /[A-Za-z_$][\w$.]*\.(__[A-Za-z0-9_]+)\s*=/g;
  let m; while ((m = re.exec(text))) target.add(m[1]);
}

function pickHook(key, set) {
  for (const c of (HOOKS_OF[key] || [])) if (set.has(c)) return c;
  return null;
}

// 内核（assets/syskit.js）开的钩子有固定语义，破坏要按语义打，不能靠「数值清零」——
// 比如 __deep 返回的是 arms 数组，清零数值对它毫无作用，判据会照样绿（自欺）。
const SYS_HOOKS = new Set(['__modes', '__modesCur', '__pickMode', '__talents', '__buy', '__souls',
  '__ach', '__codex', '__settle', '__forceEnd', '__shell', '__levels', '__attr', '__deep',
  '__feel', '__state', '__pos', '__press', '__jump', '__bot', '__tick', '__draw', '__report', '__entryAll']);

const SYS_BRK = {
  // 四臂压平：四种模式返回同一份推进 —— 深度判据不许再成立
  depth: '(function(){var D=window.__deep;window.__deep=function(){var r=D&&D();'
    + 'var a=(r&&r.arms)||[];if(!a.length)return{arms:[]};'
    + 'var flat=a.map(function(){return Object.assign({},a[0])});return {arms:flat}};return 1})()',
  // 开局相位谎报成「已经在跑」，并且把位置钩子钉死（按了也不动）——开场锁与手感都必须判红
  // 判据读的是内核的 __entryAll，所以必须把它也打掉：只钉 __pos/__state 的话，
  // entry 判据根本不看位置，破坏后照样绿（waste 就是这么暴露出来的）
  entry: '(function(){var P=window.__pos;window.__pos=function(){var o=(P&&P())||{};o.x=0;o.y=0;o.mode="run";o.rite=0;return o};'
    + 'var S=window.__state;window.__state=function(){var o=(S&&S())||{};o.mode="run";o.phase="run";return o};'
    + 'var E=window.__entryAll;if(typeof E==="function"){window.__entryAll=function(){var o=(E()||{});o.shown=false;o.locked=false;o.firstAct=null;o.moved=99;return o}}'
    // 有的页 probe0 走 __probe 而不是 __state，只打 __state 会把这条反证打成假绿
    + 'var Q=window.__probe;if(typeof Q==="function"){window.__probe=function(){var o=(Q()||{});o.mode="run";o.phase="run";o.state="run";return o}}'
    + 'return 1})()',
  feel: '(function(){var P=window.__pos;if(typeof P==="function")window.__pos=function(){var o=(P&&P())||{};o.x=0;o.y=0;return o};'
    // 手感证据有两类：位置真的动了（__pos）与点差真的变了（__probe）。
    // 只钉位置，靠点差判手感的页（事件循环）照样绿。
    + 'var C={k:1};window.__probe=function(){return Object.assign({},C)};'
    + 'var S=window.__state;if(typeof S==="function")window.__state=function(){return Object.assign({},C)};'
    + 'return 1})()',
  // 结算与失败可读：把「按死因收一次」这条路废掉
  settle: '(function(){window.__forceEnd=function(){return null};return 1})()',
  readable: '(function(){window.__forceEnd=function(){return null};return 1})()',
  shell: '(function(){window.__shell=function(){return {ok:false,modes:0,panels:0,growth:0,achs:0,codex:0}};return 1})()',
  // 张力：把关表复制成同一关
  tension: '(function(){var L=window.__levels&&window.__levels();if(!L||!L.length)return "noLevels";'
    + 'var one=L[0],out=[];for(var i=0;i<L.length;i++)out.push(Object.assign({},one));'
    + 'window.__levels=function(){return out};return 1})()'
};

// 破坏脚本按「这一页真实存在的钩子名」生成；拿不到钩子就返回 null，由调用方记「不可及」
function brkFor(key, hook, own, isLab, isSys) {
  // 实验台页有自己那套内核语义，先走 LAB_BRK；没有对应键再落到通用逻辑
  if (isLab && LAB_BRK[key]) return LAB_BRK[key];
  // 只有「这个钩子是内核开的」才用内核那套破坏；页面自己也有同名钩子时仍走原逻辑，
  // 否则老页（snake 等自带 __settle/__feel）会被打偏，判据反而变自欺
  // 位置/手感/结算这三类，破坏的是「钩子返回的内容」而不是「钩子在哪定义的」：
  // 页面自带的 __pos/__feel/__forceEnd 也返回同样的东西，一律走语义破坏，否则钉死位置打不到、判据照样绿
  // 六项判据的破坏语义与「钩子归谁」无关：打的是钩子返回的内容。
  // 这里不再按 own 分流——按 own 分流会让页面自带同名钩子的页永远破坏不到（entry 自欺就是这么来的）
  // 「按语义破坏」这套只对装了系统层内核的页成立：它的读数口是内核开的。
  // 对自带内核的页（原野/上行/塔防/瓶中蛇）套内核破坏，打的是别的钩子，
  // 判据照样绿——那不是判据自欺，是破坏打偏。这类页走下面的通用 guard。
  const SEMANTIC_ANYWAY = { entry: 1, feel: 1, settle: 1, readable: 1, depth: 1, tension: 1 };
  if (SYS_BRK[key] && SEMANTIC_ANYWAY[key] && isSys) return SYS_BRK[key];
  if (SYS_HOOKS.has(hook) && SYS_BRK[key] && !own) return SYS_BRK[key];
  if (key === 'world') return BRK.world;      // 抹画布之外，连页面的世界读数口一起打
  if (key === 'polish') return BLANK_CANVAS;
  if (!hook) return null;
  const H = JSON.stringify(hook);
  const guard = (code) => '(function(){var N=' + H + ';if(typeof window[N]!=="function")return "no' + key.toUpperCase() + '";' + code + 'return 1})()';
  switch (key) {
    case 'entry':
      if (hook === '__entryAll') {
        // 读数式证据：把「有横幅 / 锁输入 / 首个动作几步」三件一起打掉
        return guard('var P=window[N];window[N]=function(){var o=(P()||{});'
          + 'o.shown=false;o.locked=false;o.firstAct=null;o.moved=99;return o};');
      }
      // 相位式证据：把开局相位谎报成「已经在跑」，判据必须拒绝
      return guard('var P=window[N];window[N]=function(){var o=(P()||{});'
        + 'o.mode="run";o.phase="run";o.state="run";o.started=true;return o};');
    case 'tension':
      if (hook === '__bot') {
        // 张力从跑局里采：让托管不推进，峰谷就采不到
        return guard('window[N]=function(){return 0};');
      }
      // 把关表复制成同一关：逐关参数就不再在变
      return guard('var L=window[N]();if(!Array.isArray(L)||!L.length)return "noLevels";'
        + 'var one=L[0],out=[];for(var i=0;i<L.length;i++)out.push(Object.assign({},one));'
        + 'window[N]=function(){return out};');
    case 'depth':
      // 把内容目录、说明、导出、回放一并抽空；钩子返回的计数对象里，数值字段一律清零
      return guard('var P=window[N];window[N]=function(){var o=(P()||{});'
        + 'if(o&&typeof o==="object"){for(var k in o){if(typeof o[k]==="number")o[k]=0;'
        + 'if(typeof o[k]==="boolean")o[k]=false}'
        + 'if(o.runs){for(var kk in o.runs){o.runs[kk].win=false;o.runs[kk].waves=0;o.runs[kk].score=0}}'
        + 'o.twoWin=false;o.wins=[];o.bothWin=false}'
        + 'var K=["ach","achTotal","codex","codexTotal","lvCount","tiers","deep","tips"];'
        + 'for(var i=0;i<K.length;i++){if(K[i] in o)o[K[i]]=0}return o};'
        + 'window.__md=function(){return ""};window.__json=function(){return {}};'
        + 'window.__export=function(){return ""};window.__replay=function(){return false};'
        + 'if(typeof window.__levels==="function")window.__levels=function(){return []};');
    case 'readable':
      // 把自报里的归因字段删掉，再判「读不读得出为什么没成」
      return guard('var P=window[N];window[N]=function(){var o=(P()||{});'
        + 'if(o&&typeof o==="object"){var K=["rec","miss","deaths","topErr","heat","cause","why","bad","wrong",'
        + '"boom","errs","lives","left","sentence","attr","last","diag"];'
        + 'for(var i=0;i<K.length;i++)delete o[K[i]]}return o};'
        + 'var R=window.__report;if(typeof R==="function"){window.__report=function(){var q=R()||{};'
        + 'for(var j=0;j<["cause","why","sentence","attr","deaths"].length;j++)delete q[["cause","why","sentence","attr","deaths"][j]];return q}};');
    case 'feel':
      // 把「按下之后几步内真的动了」这条自报废掉：手感判据必须拒绝
      return guard('var P=window[N];window[N]=function(){var o=(P()||{});'
        + 'if(o&&typeof o==="object"){o.moved=false;o.ms=999;o.steps=99;o.dy=0}return o};');
    case 'settle':
      if (hook === '__settle') {
        // 读数式结算面板：等级 / 数据 / 死因 / 战绩码 / 榜单一起清空
        return guard('var P=window[N];window[N]=function(){var o=(P()||{});'
          + 'if(o&&typeof o==="object"){var K=["open","hasLevel","hasScore","hasCause","hasCode","board","grade","cause"];'
          + 'for(var i=0;i<K.length;i++){if(K[i] in o)o[K[i]]=(K[i]==="board"?[]:false)}}return o};');
      }
      // 把一键通关废掉；若这一页的结算证据是从外壳自检里读的，就把结算那几步扣掉
      return guard('window[N]=function(){return false};'
        + 'var S=window.__shell;if(typeof S==="function"){window.__shell=function(){var o=(S()||{});'
        + 'if(o&&o.steps)o.steps=o.steps.filter(function(x){return !/结算|通关|下一关|再来|回地图/.test(String(x.n))});'
        + 'if(o)o.ok=false;return o}};');
    case 'shell':
      // 把外壳自检/关闭弄坏，判据必须拒绝
      return guard('window[N]=function(){return false};');
    default:
      return null;
  }
}

const HOOK_OF = {
  entry: '__probe', depth: '__md', tension: '__levels',
  readable: '__report', settle: '__forceEnd', shell: '__close'
};

function run(flags, drive, qs, cfg) {  const env = Object.assign({}, process.env);
  if (drive) env.HARNESS_DRIVE = drive; else delete env.HARNESS_DRIVE;
  const args = [H, path.join(ROOT, cfg.file), qs !== undefined ? qs : (cfg.qs || '')].concat(flags || []);
  const out = execFileSync(process.execPath, args, {
    cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024, env
  });
  return JSON.parse(out);
}

const argv = process.argv.slice(2);
const all = argv.includes('--all');
const names = all ? Object.keys(PAGES).filter((k) => !k.startsWith('_')) : argv.filter((a) => !a.startsWith('--'));
if (!names.length) {
  console.log('用法: node _local/cf.js [--all] [page...]');
  process.exit(2);
}

const outFile = path.join(__dirname, 'cf.json');
let store = { hash: SELF_HASH, pages: {} };
if (fs.existsSync(outFile)) {
  try {
    const old = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    if (old.hash === SELF_HASH) store = old;   // 判据没变就增量更新
  } catch (e) { }
}
store.hash = SELF_HASH;
store.whys = store.whys || {};

// 破坏前的档位基线：直接取闸门那一份读数，避免再跑一次无破坏的驱动
const GATE_BASE = (() => {
  try {
    const g = JSON.parse(fs.readFileSync(path.join(__dirname, 'gate-all.json'), 'utf8'));
    const m = {};
    for (const r of g) {
      m[r.page] = {};
      for (const it of ((r.detail && r.detail.water) || [])) m[r.page][it.key] = it.strength;
    }
    return m;
  } catch (e) { return {}; }
})();
const rows = [];
const HOOK_CACHE = {};
function namesOf(name) {
  if (!HOOK_CACHE[name]) HOOK_CACHE[name] = hookNames((PAGES[name] || {}).file || '');
  return HOOK_CACHE[name];
}
for (const name of names) {
  const cfg = PAGES[name];
  if (!cfg) { rows.push({ page: name, key: '-', verdict: 'err', why: '未登记' }); continue; }
  const W = cfg.water || {};
  const isDemo = cfg.genre === 'demo';
  const rec = store.pages[name] = store.pages[name] || {};
  // 九项一项不漏地进反证：原来遍历的是破坏表 BRK 的键，手感（feel）没在里面，
  // 结果「手感已证」这一项从来没被打过——而它恰恰是最容易被做假的一项。
  for (const key of CF_KEYS) {
    const w = W[key];
    if (!w || typeof w.probe !== 'function' || w.strength === 'manual') continue;
    // 已证项必须反证：一条判据自称「已证」却没被打破过，就只是自证。
    // 这里原来把 proven 跳过，等于把最该打的项放过去了。
    // 演示档的判据不是同一套量法，破坏要用它自己的那套；
    // 游戏页按这一页真实存在的钩子名生成破坏，拿不到钩子就如实记「不可及」
    const names = namesOf(name);
    const hook = pickHook(key, names);
    const own = !!(names.own && names.own.has(hook));
    const isLab = !!(names.has('__labRun') || (names.own && names.own.has('__labRun')));
    // 装了系统层内核的页：文件里引了 syskit.js
    const isSys = (() => { try { return /syskit\.js/.test(fs.readFileSync(path.join(ROOT, cfg.file), 'utf8')); } catch (e) { return false; } })();
    // 不画 canvas 的页（显式 noCanvas）世界/表现两条读数来自真机实测，探针里改不动：
    // 如实记「不可及」，不许记绿——绿的意思是「破坏了它照样成立」。
    if (cfg.noCanvas && (key === 'world' || key === 'polish')) {
      rec[key] = 'na(不可及)';
      rows.push({ page: name, key, verdict: 'na', why: '这一页的读数来自真机（cdp-live）实测，探针内无法破坏' });
      continue;
    }
    const brk = (!isLab && isDemo && BRK_DEMO[key]) ? BRK_DEMO[key] : brkFor(key, hook, own, isLab, isSys);
    if (!brk) {
      rec[key] = 'na(不可及)';
      rows.push({ page: name, key, verdict: 'na', why: '本页没有这条判据赖以成立的钩子（' + (HOOKS_OF[key] || []).join(' / ') + '），反证做不了' });
      continue;
    }
    let base = null;
    try { base = run([], 'window.__cfv=(' + brk + ');' + cfg.drive, cfg.qs, cfg); }
    catch (e) { rec[key] = 'err'; rows.push({ page: name, key, verdict: 'err', why: e.message.slice(0, 60) }); continue; }
    let ok = null, na = false, grade = null;
    // 判据在破坏后抛错，等于「这条判据经不起这一次破坏」——记红，不记绿（以前 ok=null 会落进绿）
    try {
      const r = w.probe(base, cfg);
      if (r === null) na = true;
      else if (r === false) { ok = false; }
      else if (r && typeof r === 'object') { ok = !!r.ok; grade = r.grade || 'proven'; }
      else { ok = true; grade = 'proven'; }
    } catch (e) { ok = false; }
    if (na) { rec[key] = 'na'; rows.push({ page: name, key, verdict: 'na', why: '破坏后判据记体裁不适，无法反证' }); continue; }
    // 破坏脚本自己没打成（页面上根本没有那个钩子）：这不是「判据自欺」，
    // 是「这一条反证对这类页做不了」，必须单列，不能混进绿里
    const dr = base && base.cfv;
    if (typeof dr === 'string' && /^no[A-Z]/.test(dr)) {
      rec[key] = 'na(不可及)';
      rows.push({ page: name, key, verdict: 'na', why: '破坏不可及：本页没有该钩子（' + dr + '），这条反证对它做不了' });
      continue;
    }
    // 「档位掉下来」本身就是判据看见了破坏：proven 掉到 measured / structural 记红（降级），不算绿。
    // 原来只看布尔，等于要求「破坏必须把它打到不成证据」，把真实降级读成了判据自欺。
    const RANK = { structural: 1, measured: 2, proven: 3 };
    const baseG = ((GATE_BASE[name] || {})[key]) || w.strength;
    if (ok === false) { rec[key] = 'red'; rows.push({ page: name, key, verdict: 'red', why: '破坏后判据不成立，看得见坏掉' }); }
    else if (grade && (RANK[grade] || 0) < (RANK[baseG] || 3)) {
      rec[key] = 'red';
      rows.push({ page: name, key, verdict: 'red', why: '破坏后档位从 ' + baseG + ' 掉到 ' + grade + '，判据看得见降级' });
    }
    else {
      // 照样绿必须三分，且三分都进台账：只有「判据自欺」是判据的错，
      // 「钩子双份」「破坏打不到」是反证本身没打成——后者既不能算证据，也不能算判据过关。
      const lv = (cfg && cfg.live) || null;
      const hookName = hook;
      let kind = 'self';
      let why = '绿·判据自欺：破坏已生效，这条判据还是看不见（不能算证据）';
      let split = null;
      if (hookName) {
        try {
          const pr = run([], 'window.__cfv=(function(){if(typeof ' + hookName + '!=="function")return "none";'
            + 'return window.' + hookName + '===' + hookName + '?"same":"split"})()', cfg.qs, cfg);
          split = pr.cfv;
        } catch (e) { }
      }
      if (split === 'split') { kind = 'split'; why = '绿·钩子双份：' + hookName + ' 同时写成 const 与 window，破坏只改得到 window 那份（反证不可及）'; }
      else if (split === 'none') { kind = 'untouched'; why = '绿·打不到：本页没有 ' + hookName + '，破坏落空（反证不可及）'; }
      else if (key === 'polish' && lv && lv.colors >= 10) { kind = 'untouched'; why = '绿·打不到：真机实测 ' + lv.colors + ' 色属独立证据，抹画布抹不掉'; }
      rec[key] = 'green:' + kind;
      store.whys = store.whys || {};
      store.whys[name] = store.whys[name] || {};
      store.whys[name][key] = why;
      rows.push({ page: name, key, verdict: 'green', kind: kind, why: why });
    }
  }
  process.stderr.write('.');
}
fs.writeFileSync(outFile, JSON.stringify(store, null, 1));

const by = { red: [], green: [], err: [], na: [] };
for (const r of rows) by[r.verdict].push(r);
const selfN = rows.filter((r) => r.verdict === 'green' && r.kind === 'self').length;
const splitN = rows.filter((r) => r.verdict === 'green' && r.kind === 'split').length;
const unN = rows.filter((r) => r.verdict === 'green' && r.kind === 'untouched').length;
console.log('\n反证 ' + rows.length + ' 条：转红 ' + by.red.length + ' · 照样绿 ' + by.green.length
  + '（判据自欺 ' + selfN + ' / 钩子双份 ' + splitN + ' / 打不到 ' + unN + '）· 记不适 ' + by.na.length
  + ' · 出错 ' + by.err.length + '  → ' + path.relative(ROOT, outFile));
if (by.green.length) {
  console.log('\n[WARN] 破坏之后判据照样绿（这些项不能升格为已证，或者判据本身要看一眼）：');
  for (const r of by.green) console.log('  ' + r.page + ' · ' + r.key);
}
if (by.err.length) {
  console.log('\n出错：');
  for (const r of by.err) console.log('  ' + r.page + ' · ' + r.key + ' — ' + r.why);
}
