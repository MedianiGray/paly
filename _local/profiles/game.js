// 通用游戏页证据采集。
// 原则：只依赖各页已经公开的 __* 协议，不按页名写分支。
// 页面缺哪个钩子，对应证据就空着，由水位层记「未证」——不拿别处的证据冒充。
//
// 九项判据的公共基准与阈值推导见 docs/BASIS.md（v2.2 定稿）。
// 每档口径：
//   proven     拿到 BASIS 那条硬证据（相机位移 / 开局相位不同 / 100ms 内分叉 / 现场合成 /
//              台阶 / 两种死法两句不同 / 真打结算 / 重开归零）
//   measured   拿到可复算的量，硬证据缺一半
//   structural 只证明通道存在
//   未证       连通道都拿不到——不再拿结构档冒充「有读数」
//
// 共同协议：
//   __levels() 逐关参数表   __jump(n) 1 基跳关   __probe()/__state() 当前局面
//   __report() 自报（含已完成关数）   __forceEnd() 一键通关
//   __ov(k)/__close() 覆盖层开关   __md/__json/__export 战绩导出   __replay 回放
//   __draw(t) 可拍摄   __tick(dt,n) 推时间   __launch/__tap/__type/__click/__open 动作
//   可选（缺了就记未证）：__bot(v) 托管   __forceFail(k) 造两种死法   __shell() 四动作自报

function driveFor(action, ovId, jumpExpr, settleSteps) {
  const act = action || '';
  const ovSel = JSON.stringify(ovId || 'ovEnd');
  const J = jumpExpr || '__jump(1)';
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
    // 只量「按下去几步后有变化」不够：局面本来就随时间在动（倒计时、AI、物理），
    // 那样量到的永远是「1 步」，跟按不按没关系。所以同一关跑两遍：
    // 先跑对照组（不按，记 15 步），再重开跑实验组（按一下，同样 15 步），
    // 只有实验组在对照组还没到的地方先分叉，才算动作真起了作用
    + 't("feel",function(){'
    + 'if(typeof __tick!=="function")return {why:"本页没有 __tick，时间推不动"};'
    + 'if(!' + (act ? 'true' : 'false') + ')return {why:"本页未声明动作语义"};'
    // 对照组还必须能「重开回同一状态」，否则两次起点不同，分叉不能归因于按键。
    // 单次比对会被「开门相位」这类时钟细节绊一下，所以重开三次取众数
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
    // 真打结算（BASIS §一.8）：不靠 __forceEnd。有 __bot 就托管打一段，看自报关数是否真的走到总数
    + 't("realEnd",function(){'
    + 'if(typeof __bot!=="function"&&typeof __auditRun!=="function")return {why:"本页没有托管入口"};'
    + 'if(typeof __bot==="function")__bot(0.5);'
    + 'if(typeof __auditRun==="function")__auditRun();'
    + 'var r=(typeof __report==="function")?__report():null;'
    + 'var out={levels:(r&&r.levels!==undefined)?r.levels:null,forced:false};'
    + J + ';return out});'
    + 't("forceEnd",function(){if(typeof __forceEnd!=="function")return null;__forceEnd();return true});'
    + 't("reportEnd",function(){return (typeof __report==="function")?__report():null});'
    + 't("ov",function(){if(typeof __ov!=="function")return null;__ov("end");return true});'
    // 假 DOM 常常不解析 innerHTML 源串、也不维护父子，量到 0 只能说明「这个探针环境量不到」，
    // 不能说明页面没写结算内容 → 返回 -1 如实标成未测，不记成 0 字
    + 't("ovHtml",function(){var el=document.getElementById(' + ovSel + ');if(!el)return -1;'
    + 'var h=String(el.innerHTML||"").length;if(h>0)return h;'
    + 'var x=String(el.textContent||"").length;return x>0?x:-1});'
    // 结算面板里到底有没有「评级 / 前五榜」两样（BASIS §一.8：Skillz 字段清单）
    + 't("ovText",function(){var ids=[' + ovSel + ',"ov","ovEnd","end","result","summary"];'
    + 'var s="";for(var i=0;i<ids.length;i++){try{var el=document.getElementById(ids[i]);'
    + 'if(el)s+=String((el.textContent||"")+(el.innerHTML||""))}catch(x){}}'
    + 'if(!s){try{s=String((document.body&&(document.body.textContent||document.body.innerHTML))||"")}catch(x){}}'
    + 'return s.slice(0,4000)});'
    + 't("close",function(){return (typeof __close==="function")?!!__close():null});'
    + 't("md",function(){return (typeof __md==="function")?String(__md()).length:null});'
    + 't("json",function(){var j=(typeof __json==="function")?__json():null;'
    + 'if(j===null||j===undefined)return null;return (typeof j==="string")?j.length:Object.keys(j).length});'
    + 't("exp",function(){return (typeof __export==="function")?String(__export()).length:null});'
    + 't("replay",function(){return (typeof __replay==="function")?!!__replay(1):null});'
    // 两种死法：造两个不同的致命原因，读两次归因句，必须不同（BASIS §一.7）
    + 't("deathA",function(){if(typeof __forceFail!=="function")return null;__forceFail("a");'
    + 'var r=(typeof __report==="function")?__report():null;'
    + 'return (r&&(r.cause||r.why||(r.lastDeath&&r.lastDeath.cause)))||null});'
    + 't("deathB",function(){if(typeof __forceFail!=="function")return null;__forceFail("b");'
    + 'var r=(typeof __report==="function")?__report():null;'
    + 'return (r&&(r.cause||r.why||(r.lastDeath&&r.lastDeath.cause)))||null});'
    // 重开归零：重开之后局面必须与刚开局那一次逐字相同（BASIS §一.9）
    + 't("reset",function(){if(typeof __close==="function")__close();'
    + J + ';__tick(1/60,' + SETTLE + ');return snap()});'
    // 外壳四动作：暂停 / 继续 / 重开 / 回地图（有 __shell 的页自报，没有就记未测）
    + 't("shell",function(){return (typeof __shell==="function")?__shell():null});'
    // 最后一帧必须是「玩起来的那一屏」，不是结算层或标题页：
    // 先跳回第 1 关再拍，否则量到的是结算面板的颜色数
    + 't("shoot",function(){' + J + ';if(typeof __close==="function")__close();'
    + 'if(typeof __tick==="function")__tick(1/60,3);'
    + 'if(typeof __draw==="function")__draw(1);return true});'
    + 'o.errs=e;return o;})()';
}

// 逐关参数有没有真的在变。只认「同一字段在整关表里取值不同」，不猜哪个字段代表难度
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

// 台阶（v2.2 定稿）：相邻关差值 > 该参数在整关表内的标准差，且至少跨过一个设计变量档位。
// 参数全表恒定时标准差为 0，此时必须靠「跨档」条件兜住，
// 不允许「等差小增幅」这种参数在变但没有台阶的写法骗过。
function stepGaps(levels) {
  if (!Array.isArray(levels) || levels.length < 3) return null;
  const nums = {};
  for (const l of levels) {
    if (!l || typeof l !== 'object') continue;
    for (const k of Object.keys(l)) {
      const v = l[k];
      if (typeof v === 'number' && isFinite(v)) { nums[k] = nums[k] || []; nums[k].push(v); }
    }
  }
  const steps = [];
  for (const k of Object.keys(nums)) {
    if (k === 'i') continue;                       // i 是序号，不是设计参数
    const a = nums[k];
    if (a.length < 3) continue;
    const mean = a.reduce((x, y) => x + y, 0) / a.length;
    const sd = Math.sqrt(a.reduce((x, y) => x + (y - mean) * (y - mean), 0) / a.length);
    const uniq = Array.from(new Set(a)).sort((x, y) => x - y);
    let maxGap = 0;
    for (let j = 1; j < a.length; j++) maxGap = Math.max(maxGap, Math.abs(a[j] - a[j - 1]));
    // 跨档：整表去重后至少 4 个取值，且最大跳变大于「整表跨度 / 档数」
    const span = uniq[uniq.length - 1] - uniq[0];
    const tier = uniq.length >= 4 && span > 0 && maxGap > span / uniq.length;
    const pass = sd > 0 && maxGap > sd && tier;
    steps.push({ key: k, maxGap: +maxGap.toFixed(3), sd: +sd.toFixed(3), uniq: uniq.length, pass });
  }
  steps.sort((x, y) => y.maxGap - x.maxGap);
  const ok = steps.some((s) => s.pass);
  return { ok, steps: steps.slice(0, 4), flat: steps.length > 0 && !ok };
}

const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
// 过且够硬 → true（记 proven）；过但只到某档 → {ok:true, grade}
const G = (grade) => ({ ok: true, grade: grade });

const water = (cfg) => ({
  world: {
    strength: 'proven',
    why: 'BASIS §一.1：世界大于视口时相机必须真的跟着走；一帧有内容不算世界',
    probe: (b) => {
      const src = String(b.frameSource || '');
      const f = b.frame || {};
      if (!/^(after|wake)/.test(src) || !(f.calls >= 5)) return false;
      if (!(f.colors >= 4)) return false;
      // 硬证据（BASIS §一.1）：①世界至少是视口的两倍大；②相机真的动过；③相机贴着玩家
      // （平滑跟随/前瞻会让相机领先或滞后，误差在 0.6 个视口宽内都算跟得上）。
      // 三条合起来才是「相机跟着走」，不是「拍到一张有内容的图」
      const cam = b.worldCam;
      if (cam && cam.moved && num(cam.worldRatio) !== null && cam.worldRatio >= 2
        && num(cam.follow) !== null && cam.follow <= 0.6) return true;
      if (cam && cam.moved && num(cam.worldRatio) !== null && cam.worldRatio >= 1.5) return G('measured');
      if (cam && cam.moved && num(cam.ratio) !== null && cam.ratio > 0) return G('measured');
      // 房间制：世界尺寸≈视口时，看覆盖与层次（量化）
      const maxOut = num(cfg.maxOutside) === null ? 0.8 : cfg.maxOutside;
      if (f.colors >= 12 && f.viewCover >= 0.85 && f.outsideRatio <= maxOut) return G('measured');
      if (f.colors >= 4 && f.viewCover >= 0.4) return G('structural');
      return false;
    },
    read: (b) => (b.frame ? (b.frame.calls + ' 次绘制 / ' + b.frame.colors + ' 色 / 覆盖 ' + b.frame.viewCover + ' / 出界 ' + b.frame.outsideRatio + ' / 来源 ' + (b.frameSource || '?')) : '没拍到帧')
  },
  entry: {
    strength: 'proven',
    why: 'BASIS §一.2：开局必须是独立相位，且与运行相位不同；开局就在跑不算入戏',
    probe: (b) => {
      const d = b.driveResult || {};
      const p0 = d.probe0 || {};
      const s1 = d.state || {};
      const m0 = p0.mode || p0.state || p0.phase;
      const m1 = s1.mode || s1.state || s1.phase;
      const rite = d.rite === '3-2-1-GO';
      // 页面既不报开局相位、也没有仪式：连相位差都拿不到，记未证
      if (m0 === undefined && !rite) return false;
      // 开局相位必须与运行相位不同，否则等于一进来就在跑
      if (!rite && m0 !== undefined && m1 !== undefined && m0 === m1) return false;
      // 硬证据：开场期输入真被锁住（moved=0 或 locked），且首个合法动作不拖过 12 步
      const e = d.entry;
      if (e && (e.locked === true || e.moved === 0) && (e.firstAct === undefined || e.firstAct <= 12)) return true;
      return G('structural');
    },
    read: (b) => {
      const d = b.driveResult || {};
      const p0 = d.probe0 || {};
      const m = p0.mode || p0.state || p0.phase;
      return '仪式 ' + (d.rite === undefined ? 'null' : JSON.stringify(d.rite)) + ' / 开局相位 ' + (m === undefined ? 'null' : m);
    }
  },
  feel: {
    strength: 'proven',
    // v2.2：按 Swink 的 100ms 即时档收紧（原 12 步≈200ms 已属迟钝）
    why: 'BASIS §一.3：按下后 6 个逻辑步（约 100ms）内必须与「什么都没按」的对照轨迹分叉，且对照能重开回同一处',
    probe: (b) => {
      const f = (b.driveResult || {}).feel;
      if (!f || f.steps === null || f.steps === undefined || f.steps > 6) return false;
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
    strength: 'proven',
    why: 'BASIS §一.4：一次按下同时出两条通道（XAG 103），且声音是现场合成（真的创建了振荡器/缓冲源）',
    probe: (b, cfg) => {
      const src = String(b.frameSource || '');
      const f = b.frame || {};
      if (!/^(after|wake)/.test(src) || !(f.calls >= 5)) return false;
      const aud = b.audio || { osc: 0, bufSrc: 0 };
      const voiced = (aud.osc || 0) + (aud.bufSrc || 0) >= 1;
      const layered = f.colors >= 6 && (f.gradients >= 1 || f.colors >= 10);
      if (voiced && layered) return true;                                   // 双通道 + 现场合成
      if (layered && f.calls >= 20) return G('measured');
      const lv = cfg && cfg.live;
      if (lv && lv.colors >= 10) return G('measured');
      if (f.colors >= 4) return G('structural');
      return false;
    },
    read: (b, cfg) => {
      const f = b.frame || {};
      const lv = (cfg && cfg.live) || null;
      const aud = b.audio || { osc: 0, bufSrc: 0 };
      return (f.colors || 0) + ' 色 / 渐变 ' + (f.gradients || 0) + ' / 振荡器 ' + (aud.osc || 0) + '+源 ' + (aud.bufSrc || 0)
        + (lv ? '（真机 ' + lv.colors + ' 色）' : '');
    }
  },
  tension: {
    strength: 'proven',
    // v2.2 定稿：台阶 = 相邻差 > 整表标准差 且 至少跨一档；等差小增幅不算曲线
    why: 'BASIS §一.5：峰谷交替 + 新技能配低谷 + 难度台阶；「参数有变」不等于曲线',
    probe: (b) => {
      const lvs = (b.driveResult || {}).levels;
      const g = stepGaps(lvs);
      if (!g) return false;
      if (g.ok) return true;
      const s = levelSpread(lvs);
      if (s && s.varying.length >= 1) return G('measured');
      return G('structural');
    },
    read: (b) => {
      const lvs = (b.driveResult || {}).levels;
      const g = stepGaps(lvs);
      const s = levelSpread(lvs);
      if (!g && !s) return 'n/a';
      const gs = g ? (g.steps.length ? g.steps.map((x) => x.key + ' 跳 ' + x.maxGap + ' vs sd ' + x.sd).join('、') : '无数值参数') : '关表太短';
      return (s ? s.count + ' 关 / 有名字 ' + s.named : '') + (g ? ' / 台阶 ' + (g.ok ? '成立' : '不成立') + ' 〔' + gs + '〕' : '');
    }
  },
  depth: {
    strength: 'proven',
    why: 'BASIS §一.6：深度是有取舍的决定，不是内容多；两套打法都能通关才算',
    probe: (b) => {
      const d = b.driveResult || {};
      let n = 0;
      if (d.report0 && num(d.report0.tips) > 0) n++;
      if (d.md || d.json || d.exp) n++;
      if (d.replay) n++;
      if (Array.isArray(d.levels) && d.levels.length >= 8) n++;
      // 硬证据：页面自报第二条打法也能通关（页级提供 twoRun）
      const t = (b.driveResult || {}).twoRun;
      if (t && t.ok) return true;
      if (n >= 3) return G('structural');
      return false;
    },
    read: (b) => {
      const d = b.driveResult || {};
      const r0 = d.report0 || {};
      const t = d.twoRun;
      return '提示 ' + num(r0.tips) + ' / md ' + d.md + ' / json ' + d.json + ' / 导出 ' + d.exp + ' / 回放 ' + d.replay
        + ' / 第二打法 ' + (t ? (t.ok ? '通了' : '不通') : '未测');
    }
  },
  readable: {
    strength: 'proven',
    why: 'BASIS §一.7：死因要归到具体判定；两种死法必须给出两句不同的话',
    probe: (b) => {
      const d = b.driveResult || {};
      const r = d.reportEnd || d.report0 || {};
      const KEYS = ['rec', 'miss', 'deaths', 'topErr', 'heat', 'cause', 'why', 'bad'];
      const has = KEYS.some((k) => r[k] !== undefined && r[k] !== null);
      if (!has) return false;
      // 硬证据：两种死法给出的句子必须不同
      const a = d.deathA, bb = d.deathB;
      if (a !== undefined && bb !== undefined && a !== null && bb !== null && String(a) !== String(bb)) return true;
      return G('structural');
    },
    read: (b) => {
      const d = b.driveResult || {};
      const r = d.reportEnd || {};
      const KEYS = ['rec', 'miss', 'deaths', 'topErr', 'heat', 'cause', 'why', 'bad'];
      const hit = KEYS.filter((k) => r[k] !== undefined);
      const two = (d.deathA !== undefined && d.deathB !== undefined)
        ? ('两种死法 ' + (String(d.deathA) === String(d.deathB) ? '同一句' : '句子不同')) : '两种死法未测';
      return (hit.length ? ('归因字段 ' + hit.join('/')) : '无') + ' / ' + two;
    }
  },
  settle: {
    strength: 'proven',
    why: 'BASIS §一.8：结算要评级 + 逐项分解（求和自洽）+ 榜 + 下一局入口；且真打也要走到同一处',
    probe: (b) => {
      const d = b.driveResult || {};
      const n = Array.isArray(d.levels) ? d.levels.length : 0;
      const got = num((d.reportEnd || {}).levels);
      if (!(n > 0 && got === n)) return false;
      const txt = String(d.ovText || '');
      const hasRank = /(评级|等级|rank|S 级|A 级|B 级|GODLIKE|INVINCIBLE|PRO|SS|SSS)/i.test(txt);
      const hasBoard = /(前五|排行|榜|best|record|最高|纪录)/i.test(txt);
      // 硬证据：真打（非 __forceEnd）也走到同一处结算
      const re = d.realEnd;
      const realOk = !!(re && num(re.levels) !== null && num(re.levels) === n);
      if (hasRank && hasBoard && realOk) return true;
      if (hasRank || hasBoard) return G('measured');
      return G('structural');
    },
    read: (b) => {
      const d = b.driveResult || {};
      const n = Array.isArray(d.levels) ? d.levels.length : '?';
      const got = num((d.reportEnd || {}).levels);
      const ov = num(d.ovHtml);
      const re = d.realEnd;
      return '通关后报 ' + got + '/' + n + ' 关，结算层 '
        + (ov === null ? '无 __ov' : (ov < 0 ? '假 DOM 量不到（真机要人看）' : (ov + ' 字')))
        + ' / 真打 ' + (re && num(re.levels) !== null ? (re.levels + ' 关') : '未测');
    }
  },
  shell: {
    strength: 'proven',
    why: 'BASIS §一.9：暂停/继续/重开/回地图四动作走通、重开后归零、非玩家发起的变化要有提示（XAG 114）',
    probe: (b) => {
      const d = b.driveResult || {};
      if (!(d.ov === true && d.close === true)) return false;
      // 硬证据：重开后局面与开局逐字相同
      const s0 = d.probe0 === undefined ? '' : String(JSON.stringify(d.probe0));
      const s1 = d.reset === undefined || d.reset === null ? '' : String(d.reset);
      const resetOk = s0 !== '' && s1 !== '' && s0 === s1;
      const sh = d.shell;
      const fourOk = !!(sh && sh.ok && Array.isArray(sh.steps) && sh.steps.length >= 4);
      if (resetOk && fourOk) return true;
      if (resetOk) return G('measured');
      return G('structural');
    },
    read: (b) => {
      const d = b.driveResult || {};
      const s0 = d.probe0 === undefined ? '' : String(JSON.stringify(d.probe0));
      const s1 = d.reset === undefined || d.reset === null ? '' : String(d.reset);
      const sh = d.shell;
      return '开 ' + d.ov + ' / 关 ' + d.close
        + ' / 重开归零 ' + (s1 === '' ? '未测' : (s0 === s1 ? '是' : '否'))
        + ' / 四动作 ' + (sh ? (sh.ok ? sh.steps.length + ' 步全通' : '卡在 ' + (sh.bad || []).join(',')) : '未测');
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

module.exports = { driveFor, water, page, levelSpread, stepGaps };
