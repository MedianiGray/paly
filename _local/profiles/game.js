// 通用游戏页证据采集。
// 原则：只依赖各页已经公开的 __* 协议，不按页名写分支。
// 页面缺哪个钩子，对应证据就空着，由水位层记「未证」——不拿别处的证据冒充。
//
// 这套协议是这些页的共同语言：
//   __levels() 逐关参数表   __jump(n) 1 基跳关   __probe()/__state() 当前局面
//   __report() 自报（含已完成关数）   __forceEnd() 一键通关
//   __ov(k)/__close() 覆盖层开关   __md/__json/__export 战绩导出   __replay 回放
//   __draw(t) 可拍摄   __tick(dt,n) 推时间   __launch/__tap/__type/__click/__open 动作
//
// 页级只声明「动作叫什么」：cfg.action 是一段在页面上下文里跑的表达式。

function driveFor(action, ovId, jumpExpr, settleSteps) {
  const act = action || '';
  // 结算层取字数的容器：默认 ovEnd，页级可用 cfg.ovId 改（有的页只有一个 #ov）
  const ovSel = JSON.stringify(ovId || 'ovEnd');
  // 跳关入口：默认 __jump(1)。有的页 __jump 是「章, 层」两个参数（清场是 __jump(ch,li)），
  // 用一个参数跳会跳进错层，页级用 cfg.jump 声明自己的写法
  const J = jumpExpr || '__jump(1)';
  // 跳完先走多少步再量：有的页开局有 1 秒起跑仪式，6 步（0.1 秒）里按键是被锁住的，
  // 那时量到的「按了没反应」是仪式造成的，不是手感差。页级用 cfg.settle 声明要等多少步
  const SETTLE = (settleSteps | 0) > 0 ? (settleSteps | 0) : 6;
  const RE = J + ';__tick(1/60,' + SETTLE + ');';
  return '(function(){'
    + 'var o={},e=[];function t(k,f){try{o[k]=f()}catch(x){e.push(k+": "+((x&&x.message)||x))}}'
    + 'function snap(){try{var p=(typeof __probe==="function")?__probe()'
    + ':((typeof __state==="function")?__state():null);'
    // 手感量的是「玩家可控量」，不是钟表：把时钟/计时类字段剔掉，
    // 否则倒计时自己走一格也会被当成「按下去起了作用」
    + 'if(p&&typeof p==="object"&&!Array.isArray(p)){'
    + 'var drop=/^(t|gt|time|clock|elapsed|ticks?|frames?|fps|now|dt|lt|sec|secs|ms|dur|duration|timer|timers|countdown|clockT|worldT|lvT|runT|totalT|sessionT|introFrom|introT|startAt|nextAt|switchAt|spawnAt|bornAt|expireAt|since|deadline|until)$/i;'
    + 'for(var k in p)if(drop.test(k))delete p[k]}'
    + 'return JSON.stringify(p)}catch(x){return ""}}'
    + 't("rite",function(){return (typeof __rite==="string")?__rite:null});'
    + 't("levels",function(){return __levels()});'
    + 't("report0",function(){return (typeof __report==="function")?__report():null});'
    // 开局相位：不许一进来就已经在跑。要的是「先有开场」，不是必须有 3-2-1 那串仪式
    + 't("probe0",function(){return (typeof __probe==="function")?__probe():(typeof __state==="function"?__state():null)});'
    + 't("jump1",function(){return ' + J + '});'
    + 't("probe1",function(){return (typeof __probe==="function")?__probe():null});'
    + 't("state",function(){return (typeof __state==="function")?__state():null});'
    // 手感 = 动作让轨迹与「什么都不按」分叉。
    // 只量「按下去几步后有变化」是不够的：局面本来就随时间在动（倒计时、AI、物理），
    // 那样量到的永远是「1 步」，其实跟按不按没关系。所以同一关跑两遍：
    // 先跑对照组（不按，记 15 步局面），再重开跑实验组（按一下，同样 15 步），
    // 只有当实验组轨迹在对照组还没到的地方先分叉出去，才算动作真起了作用
    + 't("feel",function(){'
    + 'if(typeof __tick!=="function")return {why:"本页没有 __tick，时间推不动"};'
    + 'if(!' + (act ? 'true' : 'false') + ')return {why:"本页未声明动作语义"};'
    // 对照组还必须能「重开回同一状态」，否则两次起点不同，分叉不能归因于按键。
    // 单次比对会被「开门相位」这类时钟细节绊一下（同一页时绿时红），所以重开三次取众数：
    // 真回不到同一处的页，三次全不相同；只是相位飘的页，至少两次一致
    + 'var ids=[];for(var q=0;q<3;q++){' + J + ';__tick(1/60,' + SETTLE + ');ids.push(snap())}'
    + 'var idemOk=(ids[0]===ids[1]||ids[1]===ids[2]||ids[0]===ids[2]);'
    + 'var ctl=[];for(var c=1;c<=15;c++){__tick(1/60,1);ctl.push(snap())}'
    + RE
    + 'var s0=snap();' + act + ';var s1=snap();'
    + 'if(s1!==s0)return {steps:0,ms:0,immediate:true,idem:idemOk,'
    + 'ctlDiv:0,d0:s0.slice(0,90),d1:s1.slice(0,90)};'
    + 'for(var k=1;k<=15;k++){__tick(1/60,1);var s=snap();'
    + 'if(s!==ctl[k-1])return {steps:k,ms:+(k*(1000/60)).toFixed(1),immediate:false,'
    + 'idem:idemOk,ctlDiv:k,d0:s0.slice(0,90),d1:s.slice(0,90)}}'
    + 'return {steps:null,why:"动作发出后 15 个逻辑步内，局面与「什么都没按」的同一段推进一模一样"}'
    + '});'
    + 't("draw1",function(){return (typeof __draw==="function")?__draw(1):null});'
    + 't("forceEnd",function(){if(typeof __forceEnd!=="function")return null;__forceEnd();return true});'
    + 't("reportEnd",function(){return (typeof __report==="function")?__report():null});'
    + 't("ov",function(){if(typeof __ov!=="function")return null;__ov("end");return true});'
    // 假 DOM 常常不解析 innerHTML 源串、也不维护父子，量到 0 只能说明「这个探针环境量不到」，
    // 不能说明页面没写结算内容 → 返回 -1 如实标成未测，不记成 0 字
    + 't("ovHtml",function(){var el=document.getElementById(' + ovSel + ');if(!el)return -1;'
    + 'var h=String(el.innerHTML||"").length;if(h>0)return h;'
    + 'var x=String(el.textContent||"").length;return x>0?x:-1});'
    + 't("close",function(){return (typeof __close==="function")?!!__close():null});'
    + 't("md",function(){return (typeof __md==="function")?String(__md()).length:null});'
    + 't("json",function(){var j=(typeof __json==="function")?__json():null;'
    + 'if(j===null||j===undefined)return null;return (typeof j==="string")?j.length:Object.keys(j).length});'
    + 't("exp",function(){return (typeof __export==="function")?String(__export()).length:null});'
    + 't("replay",function(){return (typeof __replay==="function")?!!__replay(1):null});'
    // 最后一帧必须是「玩起来的那一屏」，不是结算层或标题页：
    // 先跳回第 1 关再拍，否则量到的是结算面板的颜色数
    + 't("shoot",function(){' + J + ';if(typeof __close==="function")__close();'
    + 'if(typeof __tick==="function")__tick(1/60,3);'
    + 'if(typeof __draw==="function")__draw(1);return true});'
    + 'o.errs=e;return o;})()';
}

// 逐关参数有没有真的在变：张力曲线的骨架。只认「同一个字段在 12 关里取值不同」，
// 不猜哪个字段代表难度——猜错就把设计当成 bug
function levelSpread(levels) {
  if (!Array.isArray(levels) || levels.length < 2) return null;
  const nums = {};
  let chs = null;
  const strs = [];
  for (const l of levels) {
    if (!l || typeof l !== 'object') { strs.push(String(l)); continue; }
    if (l.ch !== undefined) { chs = chs || new Set(); chs.add(l.ch); }
    for (const k of Object.keys(l)) {
      const v = l[k];
      if (typeof v === 'number' && isFinite(v)) { nums[k] = nums[k] || []; nums[k].push(v); }
    }
  }
  const varying = [];
  for (const k of Object.keys(nums)) {
    const a = nums[k];
    if (a.length < 2) continue;
    const mn = Math.min.apply(null, a), mx = Math.max.apply(null, a);
    if (mx > mn) varying.push({ key: k, from: +mn.toFixed(3), to: +mx.toFixed(3), rel: +((mx - mn) / (Math.abs(mx) || 1)).toFixed(3) });
  }
  varying.sort((x, y) => y.rel - x.rel);
  // i 是序号，一定会变，不算「设计在变」
  const design = varying.filter((v) => v.key !== 'i');
  const names = levels.map((l) => (l && typeof l === 'object') ? String(l.name || '') : String(l));
  return {
    count: levels.length,
    varying: design,
    chapters: chs ? chs.size : null,
    named: names.filter(Boolean).length,
    uniqNames: new Set(names.filter(Boolean)).size,
    strings: strs.length > 0
  };
}

const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

const water = (cfg) => ({
  world: {
    strength: 'structural',
    why: '这一屏能拍出来，且不是空屏（真画出的帧里有内容）；景别与氛围是否成立仍要人看',
    probe: (b) => {
      // 帧必须是「驱动之后那一屏」（after）或主动叫画出来的那一帧（wake）。
      // 只认「画过一帧」是不够的：抹掉画布之后，探针会退回启动那一帧，
      // 于是页面坏成什么样都还能交出一张好帧——那不是这一屏的证据
      const src = String(b.frameSource || '');
      if (!/^(after|wake)/.test(src)) return false;
      return !!(b.frame && b.frame.calls >= 5 && b.frame.colors >= 4);
    },
    read: (b) => (b.frame ? (b.frame.calls + ' 次绘制 / ' + b.frame.colors + ' 色 / 来源 ' + (b.frameSource || '?')) : '没拍到帧')
  },
  entry: {
    strength: 'structural',
    why: '开局不许一进来就在跑：有起跑仪式，或开局相位本身是 brief/intro/title 这类开场；「进没进戏」是判断',
    probe: (b) => {
      const d = b.driveResult || {};
      if (d.rite === '3-2-1-GO') return true;
      const p = d.probe0 || {};
      const m = p.mode || p.state || p.phase;
      return ['brief', 'intro', 'title', 'ready', 'menu', 'idle'].includes(m);
    },
    read: (b) => {
      const d = b.driveResult || {};
      const p = d.probe0 || {};
      const m = p.mode || p.state || p.phase;
      return '仪式 ' + (d.rite === undefined ? 'null' : JSON.stringify(d.rite)) + ' / 开局相位 ' + (m === undefined ? 'null' : m);
    }
  },
  feel: {
    strength: 'proven',
    why: '按下之后，同一关的局面必须在「什么都没按」的对照轨迹还没到的地方先分叉出去；只证明「有变化」不算，因为倒计时、AI、物理自己也会让画面变',
    probe: (b) => {
      const f = (b.driveResult || {}).feel;
      if (!f || f.steps === null || f.steps === undefined || f.steps > 12) return false;
      // 对照组必须能重开回同一状态，否则分叉不能归因于按键
      if (f.idem === false) return false;
      return true;
    },
    read: (b) => {
      const f = (b.driveResult || {}).feel;
      if (!f) return 'n/a';
      if (f.why) return f.why;
      const main = f.steps === 0 ? '按下同一刻即变（0 步）' : (f.steps + ' 个逻辑步 / 约 ' + f.ms + 'ms');
      const idem = f.idem === false ? '（重开不回同一状态，对照不可归因）' : '（对照可重开）';
      const div = (f.ctlDiv === 0) ? '与空动作轨迹第 0 步就分开' : ('与空动作轨迹第 ' + f.ctlDiv + ' 步分开');
      return main + '，' + div + idem;
    }
  },
  polish: {
    strength: 'measured',
    why: '配色层次与渐变在真帧里出现；探针单帧对多画布页会低估，低估时以真机像素（cdp-live）实测色数为准；够不够好看仍是判断',
    probe: (b, cfg) => {
      // 色数只有在「驱动后真画过」的前提下才算画面：
      // 破坏把所有绘制方法抹成空函数后，探针会退回启动那一帧（来源 boot），
      // 它照样有几十次调用和十几种颜色——但那是刚加载时的旧屏，不是现在这一屏
      const src = String(b.frameSource || '');
      const drawn = /^(after|wake)/.test(src) && b.frame && b.frame.calls >= 5;
      if (drawn && b.frame.colors >= 6 && (b.frame.gradients >= 1 || b.frame.colors >= 10)) return true;
      const lv = cfg && cfg.live;
      return !!(lv && lv.colors >= 10);
    },
    read: (b, cfg) => {
      const f = b.frame || {};
      const lv = (cfg && cfg.live) || null;
      const a = (f.colors || 0) + ' 色 / 渐变 ' + (f.gradients || 0);
      return lv ? (a + '（探针帧） · 真机 ' + lv.colors + ' 色') : a;
    }
  },
  tension: {
    strength: 'measured',
    why: '逐关参数表真的取值不同（不是同一关复制 N 份）——12 关制看「12 关里至少两维在变」，三章制看「章内参数在变」；难度编排好不好是判断',
    probe: (b) => {
      const s = levelSpread((b.driveResult || {}).levels);
      if (!s) return false;
      // 大关表：要「关多、名字各异、至少两维在变」
      if (s.count >= 8) {
        const namesOk = s.named === 0 ? s.varying.length >= 3 : s.uniqNames >= Math.min(8, s.named);
        return s.varying.length >= 2 && namesOk;
      }
      // 三章制：关表天生短，只要章内参数确实在变，就不该判它「没有张力曲线」
      return s.count >= 3 && s.varying.length >= 1;
    },
    read: (b) => {
      const s = levelSpread((b.driveResult || {}).levels);
      if (!s) return 'n/a';
      return s.count + ' 关 / 有名字 ' + s.named + '（各异 ' + s.uniqNames + '）'
        + (s.chapters ? ' / 章 ' + s.chapters : '')
        + (s.varying.length ? ' / 设计变动 ' + s.varying.slice(0, 3).map((v) => v.key + ' ' + v.from + '→' + v.to).join('、') : ' / 设计参数全同');
    }
  },
  depth: {
    strength: 'structural',
    why: '攻略提示、战绩导出、回放里至少三样在位（第二遍能玩出别的）；实际厚度是判断',
    probe: (b) => {
      const d = b.driveResult || {};
      let n = 0;
      if (d.report0 && num(d.report0.tips) > 0) n++;
      if (d.md || d.json || d.exp) n++;
      if (d.replay) n++;
      if (Array.isArray(d.levels) && d.levels.length >= 8) n++;
      return n >= 3;
    },
    read: (b) => {
      const d = b.driveResult || {};
      const r0 = d.report0 || {};
      return '提示 ' + num(r0.tips) + ' / md ' + d.md + ' / json ' + d.json + ' / 导出 ' + d.exp + ' / 回放 ' + d.replay;
    }
  },
  readable: {
    strength: 'structural',
    why: '自报里带失败归因字段（失误/死亡/错误统计）；那句话能不能读出「下次改什么」是判断',
    probe: (b) => {
      const d = b.driveResult || {};
      const r = d.reportEnd || d.report0 || {};
      const KEYS = ['rec', 'miss', 'deaths', 'topErr', 'heat', 'cause', 'why', 'bad'];
      return KEYS.some((k) => r[k] !== undefined && r[k] !== null);
    },
    read: (b) => {
      const d = b.driveResult || {};
      const r = d.reportEnd || {};
      const KEYS = ['rec', 'miss', 'deaths', 'topErr', 'heat', 'cause', 'why', 'bad'];
      const hit = KEYS.filter((k) => r[k] !== undefined);
      return hit.length ? ('归因字段 ' + hit.join('/')) : '无';
    }
  },
  settle: {
    strength: 'measured',
    why: '一键通关后自报的「已完成关数」真的走到关表总数（结算路径可复算）；面板布局仍要人看',
    probe: (b) => {
      const d = b.driveResult || {};
      const n = Array.isArray(d.levels) ? d.levels.length : 0;
      const got = num((d.reportEnd || {}).levels);
      return !!(n > 0 && got === n);
    },
    read: (b) => {
      const d = b.driveResult || {};
      const n = Array.isArray(d.levels) ? d.levels.length : '?';
      const got = num((d.reportEnd || {}).levels);
      return '通关后报 ' + got + '/' + n + ' 关，结算层 '
        + (num(d.ovHtml) === null ? '无 __ov' : (d.ovHtml < 0 ? '假 DOM 量不到（真机要人看）' : (d.ovHtml + ' 字')));
    }
  },
  shell: {
    strength: 'structural',
    why: '覆盖层能开、能关（关完不留死路）；菜单/暂停/重开的一致性仍要人走一遍',
    probe: (b) => {
      const d = b.driveResult || {};
      return d.ov === true && d.close === true;
    },
    read: (b) => {
      const d = b.driveResult || {};
      return '开 ' + d.ov + ' / 关 ' + d.close;
    }
  }
});

// 造一页配置：页级只写差异，通则全从这里出
function page(name, title, over) {
  const o = over || {};
  return {
    title: title,
    file: 'games/' + name + '.html',
    qs: o.qs || '',
    action: o.action || null,
    ovId: o.ovId || 'ovEnd',
    jump: o.jump || '__jump(1)',
    settle: o.settle || 6,
    drive: o.drive || driveFor(o.action || null, o.ovId || 'ovEnd', o.jump || '__jump(1)', o.settle || 6),
    shootable: true,
    levelCount: o.levelCount === undefined ? 12 : o.levelCount,
    buildMark: false,
    live: o.live || null,
    minColors: o.minColors === undefined ? null : o.minColors,
    minCover: o.minCover === undefined ? null : o.minCover,
    maxOutside: o.maxOutside === undefined ? 0.8 : o.maxOutside,
    maxEntities: o.maxEntities === undefined ? 800 : o.maxEntities,
    counterfactuals: o.counterfactuals || [],
    water: Object.assign(water(o), o.water || {})
  };
}

module.exports = { driveFor, water, page, levelSpread };
