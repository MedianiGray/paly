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

function driveFor(action) {
  const act = action || '';
  return '(function(){'
    + 'var o={},e=[];function t(k,f){try{o[k]=f()}catch(x){e.push(k+": "+((x&&x.message)||x))}}'
    + 'function snap(){try{return JSON.stringify((typeof __probe==="function")?__probe()'
    + ':((typeof __state==="function")?__state():null))}catch(x){return ""}}'
    + 't("rite",function(){return (typeof __rite==="string")?__rite:null});'
    + 't("levels",function(){return __levels()});'
    + 't("report0",function(){return (typeof __report==="function")?__report():null});'
    + 't("jump1",function(){return __jump(1)});'
    + 't("probe1",function(){return (typeof __probe==="function")?__probe():null});'
    + 't("state",function(){return (typeof __state==="function")?__state():null});'
    // 手感：动作发出后，第几个逻辑步才在局面上看见变化
    + 't("feel",function(){'
    + 'if(typeof __tick!=="function")return {why:"本页没有 __tick，时间推不动"};'
    + 'if(!' + (act ? 'true' : 'false') + ')return {why:"本页未声明动作语义"};'
    + '__jump(1);__tick(1/60,6);'
    + 'var s0=snap();' + act + ';var s1=snap();'
    + 'if(s1!==s0)return {steps:0,ms:0,immediate:true,d0:s0.slice(0,90),d1:s1.slice(0,90)};'
    + 'for(var k=1;k<=15;k++){__tick(1/60,1);var s=snap();'
    + 'if(s!==s0)return {steps:k,ms:+(k*(1000/60)).toFixed(1),immediate:false,d0:s0.slice(0,90),d1:s.slice(0,90)}}'
    + 'return {steps:null,why:"动作发出后 15 个逻辑步内局面上没有任何变化"}'
    + '});'
    + 't("draw1",function(){return (typeof __draw==="function")?__draw(1):null});'
    + 't("forceEnd",function(){if(typeof __forceEnd!=="function")return null;__forceEnd();return true});'
    + 't("reportEnd",function(){return (typeof __report==="function")?__report():null});'
    + 't("ov",function(){if(typeof __ov!=="function")return null;__ov("end");return true});'
    + 't("ovHtml",function(){var el=document.getElementById("ovEnd");return el?String(el.innerHTML||"").length:-1});'
    + 't("close",function(){return (typeof __close==="function")?!!__close():null});'
    + 't("md",function(){return (typeof __md==="function")?String(__md()).length:null});'
    + 't("json",function(){var j=(typeof __json==="function")?__json():null;'
    + 'if(j===null||j===undefined)return null;return (typeof j==="string")?j.length:Object.keys(j).length});'
    + 't("exp",function(){return (typeof __export==="function")?String(__export()).length:null});'
    + 't("replay",function(){return (typeof __replay==="function")?!!__replay(1):null});'
    // 最后一帧必须是「玩起来的那一屏」，不是结算层或标题页：
    // 先跳回第 1 关再拍，否则量到的是结算面板的颜色数
    + 't("shoot",function(){__jump(1);if(typeof __close==="function")__close();'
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
    uniqNames: new Set(names.filter(Boolean)).size,
    strings: strs.length > 0
  };
}

const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

const water = (cfg) => ({
  world: {
    strength: 'structural',
    why: '这一屏能拍出来，且不是空屏（真画出的帧里有内容）；景别与氛围是否成立仍要人看',
    probe: (b) => !!(b.frame && b.frame.calls >= 5 && b.frame.colors >= 4),
    read: (b) => (b.frame ? (b.frame.calls + ' 次绘制 / ' + b.frame.colors + ' 色 / 来源 ' + (b.frameSource || '?')) : '没拍到帧')
  },
  entry: {
    strength: 'structural',
    why: '开局有仪式串、关表可枚举；「进没进戏」是判断不是测量',
    probe: (b) => {
      const d = b.driveResult || {};
      return (d.rite === '3-2-1-GO') && Array.isArray(d.levels) && d.levels.length >= 2;
    },
    read: (b) => {
      const d = b.driveResult || {};
      return '仪式 ' + (d.rite === undefined ? 'null' : JSON.stringify(d.rite)) + ' / 关表 ' + (Array.isArray(d.levels) ? d.levels.length : '?');
    }
  },
  feel: {
    strength: 'proven',
    why: '动作发出后，局面上第几个逻辑步看见变化（页面没声明动作的，这一项没有证据）',
    probe: (b) => {
      const f = (b.driveResult || {}).feel;
      return !!(f && f.steps !== null && f.steps !== undefined && f.steps <= 12);
    },
    read: (b) => {
      const f = (b.driveResult || {}).feel;
      if (!f) return 'n/a';
      if (f.why) return f.why;
      return f.steps === 0 ? '动作调用同一刻即变（0 步）' : (f.steps + ' 个逻辑步 / 约 ' + f.ms + 'ms');
    }
  },
  polish: {
    strength: 'measured',
    why: '配色层次与渐变在真帧里出现；够不够好看是判断',
    probe: (b) => !!(b.frame && b.frame.colors >= 6 && (b.frame.gradients >= 1 || b.frame.colors >= 10)),
    read: (b) => (b.frame ? (b.frame.colors + ' 色 / 渐变 ' + b.frame.gradients) : '?')
  },
  tension: {
    strength: 'measured',
    why: '逐关参数表在 12 关里真的取值不同（不是同一关复制 12 份）；难度编排好不好是判断',
    probe: (b) => {
      const s = levelSpread((b.driveResult || {}).levels);
      return !!(s && s.count >= 8 && s.varying.length >= 2 && s.uniqNames >= 8);
    },
    read: (b) => {
      const s = levelSpread((b.driveResult || {}).levels);
      if (!s) return 'n/a';
      return s.count + ' 关 / 名字各异 ' + s.uniqNames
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
      return '通关后报 ' + got + '/' + n + ' 关，结算层 ' + (num(d.ovHtml) === null ? '无 __ov' : (d.ovHtml + ' 字'));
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
    drive: o.drive || driveFor(o.action || null),
    shootable: true,
    levelCount: o.levelCount === undefined ? 12 : o.levelCount,
    buildMark: false,
    minColors: o.minColors === undefined ? null : o.minColors,
    minCover: o.minCover === undefined ? null : o.minCover,
    maxOutside: o.maxOutside === undefined ? 0.8 : o.maxOutside,
    maxEntities: o.maxEntities === undefined ? 800 : o.maxEntities,
    counterfactuals: o.counterfactuals || [],
    water: Object.assign(water(o), o.water || {})
  };
}

module.exports = { driveFor, water, page, levelSpread };
