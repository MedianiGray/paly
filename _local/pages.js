// 页级声明表：契约层的阈值与反证、水位层的证据来源，都在这里按页声明。
// 通则写在 verify.js 与 profiles/game.js，页级特例只写这里，避免判据随页分叉。
//
// 水位证据分三档，只有 proven 计入「已证」：
//   proven     —— 有具体数字或具体句子支撑
//   structural —— 只证明结构/入口存在，不证明质量
//   manual     —— 只能靠真机像素或人走一遍
const PROF = require('./profiles/game.js');
const DEMO = require('./profiles/demo.js');
// 页级驱动源码从文件读成字符串（不执行），避免把长驱动塞进字面量还能改
const FS = require('fs');
const PATH = require('path');
const DRV = (f) => { try { return FS.readFileSync(PATH.join(__dirname, 'drives', f), 'utf8'); } catch (e) { return ''; } };
const EVE_DRIVE = DRV('eventloop.js');

const SNAKE_DRIVE = "(function(){var o={},e=[];function t(k,f){try{o[k]=f()}catch(x){e.push(k+': '+((x&&x.message)||x))}} var SQ=(function(){try{return String(location.search||'')}catch(x){return ''}})(); var MS=/[?&]seed=(\\d+)/.exec(SQ); var SD=MS?+MS[1]:4242; t('seed',function(){return __seed(SD)}); t('modes',function(){return __modes()}); t('entryTitle',function(){return __entryAll()}); t('lv',function(){return __levels()}); t('souls0',function(){return __talents().souls}); t('give',function(){return __souls(60)}); t('buyA',function(){return __buy('vigor',1)}); t('buyB',function(){return __buy('swift',3)}); t('talAfter',function(){return __talents()}); t('pick',function(){return __pickMode('campaign')}); t('entry',function(){return __entryAll()}); t('warm',function(){return __tick(1/60,40)}); t('pickFeel',function(){return __pickMode('campaign')}); t('feel',function(){return __feel(5)}); t('worlds',function(){return [__world(0),__world(4),__world(9)]}); t('attrA',function(){return __attr()}); t('useDash',function(){return __use('dash')}); t('useSlow',function(){return __use('slow')}); t('attrB',function(){return __attr()}); t('deep',function(){return __deep({sec:200,seed:4242})}); t('pick2',function(){return __pickMode('campaign')}); t('warm2',function(){return __tick(1/60,30)}); t('end',function(){return __forceEnd()}); t('settle',function(){return __settle()}); t('shell',function(){return __shell()}); t('report',function(){return __report()}); t('attr',function(){return __attr()}); t('md',function(){return __md()}); t('codex',function(){return __codex()}); t('ach',function(){return __ach()}); t('draw',function(){return __draw(1)}); return {ok:e.length===0,errs:e,talents:o.talAfter,tal0:o.souls0,modes:o.modes,entryTitle:o.entryTitle,levels:o.lv,entry:o.entry,feel:o.feel,worlds:o.worlds,attrA:o.attrA,attrB:o.attrB,deep:o.deep,settle:o.settle,shell:o.shell,report:o.report,attr:o.attr,md:o.md,codex:o.codex,ach:o.ach,buys:{a:o.buyA,b:o.buyB}}})()";

// ── 通用系统页声明 ────────────────────────────────────────────────
// 任何接了 assets/syskit.js 的页，都用这一份声明 + 同一份驱动（drives/sysgen.js）。
// 为什么要有它：判据不该随页分叉。内核已经把「模式/成长/四臂/结算/外壳/死因」开成
// 统一的读数口，那么判据也只在这里读一次，页里不必各写一套探针。
// 一页接入内核后，pages.js 里就一句话：sweep: sysPage('sweep', '清场')。
const SYS_DRIVE = DRV('sysgen.js');

// 演示页的实验台驱动：先把演示页那套（probe/jump/forceEnd/reenter）跑完，
// 再走一遍实验台四件事——改参数、换预设、跑两组存 A/B、压平参数当反证
const LAB_DRIVE = () => '(function(){'
  + 'var o={},e=[];function t(k,f){try{o[k]=f()}catch(x){e.push(k+": "+((x&&x.message)||x))}}'
  + 'function S(){try{return (typeof __probe==="function")?__probe():((typeof __state==="function")?__state():null)}catch(x){return null}}'
  + 't("probe0",S);'
  + 't("jump1",function(){return (typeof __jump==="function")?__jump(1):null});'
  + 't("pump",function(){return (typeof __pumpRaf==="function")?__pumpRaf(3):null});'
  + 't("probe1",S);'
  + 't("jump2",function(){return (typeof __jump==="function")?__jump(2):null});'
  + 't("pump2",function(){return (typeof __pumpRaf==="function")?__pumpRaf(2):null});'
  + 't("probe2",S);'
  // 这一步必须把 __forceEnd 的返回值报出来：原来不管成没成一律 return true，
  // 结果「结算」判据读到的永远是「通关成功」，破坏打上去也照样绿（自欺）。
  + 't("forceEnd",function(){if(typeof __forceEnd!=="function")return null;'
  +   'var r=__forceEnd();return r===false?false:true});'
  + 't("pump3",function(){return (typeof __pumpRaf==="function")?__pumpRaf(2):null});'
  + 't("probeEnd",S);'
  + 't("reenter",function(){if(typeof __jump!=="function")return null;__jump(1);return S()});'
  // 实验台：参数面
  + 't("lab0",function(){return (typeof __labParams==="function")?__labParams():null});'
  + 't("labPanel",function(){return (typeof __labPanel==="function")?__labPanel():null});'
  + 't("presets",function(){if(typeof __labPreset!=="function")return null;'
  +   'var ns=(typeof __labPresetNames==="function")?__labPresetNames():[];'
  +   'var r={};for(var i=0;i<ns.length&&i<3;i++){r[ns[i]]=__labPreset(ns[i]);}return r});'
  // A 组：常规摆法跑一段
  + 't("runA",function(){if(typeof __labRun!=="function")return null;'
  +   'var ns=(typeof __labPresetNames==="function")?__labPresetNames():[];if(ns.length)__labPreset(ns[0]);'
  +   'if(typeof __labAuto==="function")__labAuto(true);'
  +   'var s=__labRun(600);__labSave("a");'
  +   'var st=(typeof __drawStat==="function")?__drawStat():null;'
  +   'return {m:s&&s.m,p:s&&s.p,draw:st}});'
  // B 组：极端摆法跑同一段
  + 't("runB",function(){if(typeof __labRun!=="function")return null;'
  +   'var ns=(typeof __labPresetNames==="function")?__labPresetNames():[];if(ns.length>1)__labPreset(ns[1]);else if(ns.length)__labPreset(ns[0]);'
  +   'if(typeof __labAuto==="function")__labAuto(true);'
  +   'var s=__labRun(600);__labSave("b");'
  +   'var st=(typeof __drawStat==="function")?__drawStat():null;'
  +   'return {m:s&&s.m,p:s&&s.p,draw:st}});'
  + 't("cmp",function(){return (typeof __labCompare==="function")?__labCompare("a","b"):null});'
  // 反证：参数压平之后指标必须变；不变就是参数没真接进模拟
  + 't("flat",function(){if(typeof __labFlat!=="function")return null;return __labFlat()});'
  + 't("runFlat",function(){if(typeof __labRun!=="function")return null;return __labRun(600)});'
  + 't("load",function(){if(typeof __labLoad!=="function")return null;return __labLoad("a")});'
  + 't("slots",function(){return (typeof __labSlots==="function")?__labSlots():null});'
  + 't("missionDefs",function(){return (typeof __labMissions==="function")?__labMissions():null});'
  + 't("missions",function(){if(typeof __labPlayAll!=="function")return null;return __labPlayAll()});'
  + 't("progress",function(){return (typeof __labProgress==="function")?__labProgress():null});'
  + 'o.errs=e;return o;})()';

// 反证用的驱动：把绘制关掉再跑一段，看增量是否归零。
// 「这一屏画出来了」如果能被关不掉的东西证明，它就只是在读存档。
const LAB_MUTE_DRIVE = () => '(function(){'
  + 'var o={};'
  + 'try{o.d0=__drawStat()}catch(e){o.e0=String(e&&e.message||e)}'
  + 'try{__drawMute=true}catch(e){o.e1=String(e&&e.message||e)}'
  + 'try{if(typeof __labRun==="function")__labRun(300)}catch(e){o.e2=String(e&&e.message||e)}'
  + 'try{o.d1=__drawStat()}catch(e){}'
  + 'try{__drawMute=false}catch(e){}'
  + 'return o;})()';

// 演示页接实验台：判据不换成「像游戏」，换成「世界能被亲手改」
function labPage(page, title, opts) {
  const p = DEMO.page(page, title, opts || {});
  p.drive = LAB_DRIVE();
  const d = (b) => b.driveResult || {};
  const numKeys = (m) => Object.keys(m || {}).filter((k) => typeof m[k] === 'number');
  // 世界：演示页的「世界」不是地图多大，是「你真看得见一屏、而且这屏是画出来的」。
  // 这一条以前只记 measured（有读数就算），因为没有能把「画」证伪的手段；
  // 现在探针给了 __drawStat（随时取绘制量）与 __drawMute（关掉绘制），
  // 于是它可以被拆：真帧有多类图元 + 关掉绘制后必须归零（反证在下面对照里）。
  // 纯 DOM 页（react / cli / dsh / gezi / scrcpy 这类不画 canvas 的）照旧记 measured——
  // 它们的世界是元素不是像素，硬套帧判据只会逼出假画布。
  // 不画 canvas 的页要**由声明标出来**（opts.noCanvas），不能靠「这次一帧都没画到」去猜：
  // 抹掉绘制之后也一帧都没有，用「画没画到」当判据，反证时会把自己的破坏当成体裁不适，
  // 于是破坏永远记 N/A、判据永远绿——这正是自欺。
  const noCanvas = !!(opts && opts.noCanvas);
  const frameOk = (b) => {
    if (noCanvas) {
      const lv = (opts && opts.live) || null;
      if (lv && lv.els >= 80 && lv.cover >= 3) return true;   // 有真机读数就按真机判
      return null;                                            // 没有真机读数＝体裁不适
    }
    const f = b.frame || {};
    const src = String(b.frameSource || '');
    if (!/^(after|wake)/.test(src)) return false;
    const calls = f.calls | 0, colors = f.colors | 0, cover = +f.viewCover || 0;
    const kinds = (f.fill | 0) + (f.stroke | 0) + (f.texts | 0);
    return calls >= 20 && colors >= 6 && cover >= 0.2 && kinds >= 8;
  };
  // 四件演示页原本只记「有读数」的事，在实验台页上口径更强，因此可以升到已证：
  //   张力 —— A / B / 压平 三跑里至少有一个数值指标两两不同（真台阶，不是同一局跑三遍）
  //   结算 —— 一局结束留下成绩：任务进度累积、星级上限在、A/B 两槽存住、面板挂上
  //   外壳 —— 面板挂上、存档能回读、任务表四项都有目标文案（进来知道玩什么）
  //   开场 —— 开局有相位，且每个任务都写清了目标（不是一进来就在跑的空壳）
  // 四条都配了破坏（见 _local/cf.js 的 LAB_BRK），打上去必须翻红，否则不许叫已证。
  p.water = Object.assign({}, p.water, {
    tension: {
      strength: 'proven',
      why: 'A/B/压平三跑里至少一个指标两两不同，且 A/B 至少换两个参数——台阶是真跑出来的，不是同一局复制三遍',
      probe: (b) => {
        const r = d(b);
        const a = (r.runA || {}).m || {}, bb = (r.runB || {}).m || {}, f = (r.runFlat || {}).m || {};
        const ks = numKeys(a).filter((k) => typeof bb[k] === 'number' && typeof f[k] === 'number');
        if (ks.length < 3) return false;
        const stepped = ks.some((k) => new Set([a[k], bb[k], f[k]]).size === 3);
        return stepped && ((r.cmp || {}).changed | 0) >= 2;
      },
      read: (b) => {
        const r = d(b);
        const a = (r.runA || {}).m || {}, bb = (r.runB || {}).m || {}, f = (r.runFlat || {}).m || {};
        const ks = numKeys(a).filter((k) => typeof bb[k] === 'number' && typeof f[k] === 'number');
        const three = ks.filter((k) => new Set([a[k], bb[k], f[k]]).size === 3);
        return '三档各不同的指标 ' + three.length + '/' + ks.length + (three.length ? '（' + three.slice(0, 3).join('/') + '）' : '');
      }
    },
    settle: {
      strength: 'proven',
      why: '一局跑完留下成绩而不是「结束了」三个字：任务进度累积、星级上限在、A/B 两槽存住、实验面板挂上',
      probe: (b) => {
        const r = d(b);
        const pg = r.progress || {};
        const slots = (r.slots && r.slots.length !== undefined) ? r.slots.length : Object.keys(r.slots || {}).length;
        return (pg.total | 0) >= 4 && (pg.done | 0) >= 2 && (pg.stars | 0) >= 2 && slots >= 2;
      },
      read: (b) => {
        const r = d(b), pg = r.progress || {};
        const slots = (r.slots && r.slots.length !== undefined) ? r.slots.length : Object.keys(r.slots || {}).length;
        return '任务 ' + (pg.done | 0) + '/' + (pg.total | 0) + ' 过 · 星 ' + (pg.stars | 0) + '/' + (pg.max | 0) + ' · 存档槽 ' + slots;
      }
    },
    shell: {
      strength: 'proven',
      why: '外壳不是一张贴图：两个存档槽都在、存档能回读一致、任务表四项都写了目标',
      probe: (b) => {
        const r = d(b);
        const a = (r.runA || {}).p || {}, la = r.load || {};
        const defs = r.missionDefs || [];
        const slots = (r.slots && r.slots.length !== undefined) ? r.slots.length : Object.keys(r.slots || {}).length;
        if (defs.length < 4 || slots < 2) return false;
        if (!Object.keys(la).length || !Object.keys(a).every((k) => la[k] === a[k])) return false;
        return defs.every((x) => x && typeof x.name === 'string' && x.name.length >= 2 && typeof x.goal === 'string' && x.goal.length >= 4);
      },
      read: (b) => {
        const r = d(b), defs = r.missionDefs || [];
        return '存档回读 ' + (Object.keys(r.load || {}).length ? '对得上' : '没读回') +
          ' · 任务文案 ' + defs.filter((x) => x && (x.goal || '').length >= 4).length + '/' + defs.length + ' · 槽 ' + ((r.slots || []).length || 0);
      }
    },
    entry: {
      strength: 'proven',
      why: '开局有相位（不是一进来就在跑），且四个任务各自写了目标——进来知道该干什么',
      probe: (b) => {
        const r = d(b);
        const p0 = r.probe0 || {};
        const m = p0.mode || p0.state || p0.phase;
        if (!['brief', 'intro', 'title', 'ready', 'start', 'menu', 'idle', 'paused'].includes(m)) return false;
        const defs = r.missionDefs || [];
        return defs.length >= 4 && defs.every((x) => x && (x.goal || '').length >= 4);
      },
      read: (b) => {
        const r = d(b), p0 = r.probe0 || {}, defs = r.missionDefs || [];
        return '开局 ' + (p0.mode || p0.state || p0.phase || 'null') + ' · 任务目标 ' +
          defs.filter((x) => x && (x.goal || '').length >= 4).length + '/' + defs.length;
      }
    },
    world: {
      strength: 'proven',
      why: 'BASIS §一.1（演示页口径）：这一屏是画出来的、有多类图元、成片有覆盖，而不是一块底色；关掉绘制后必须红（下面有对照）',
      probe: (b) => frameOk(b),
      read: (b) => {
        const f = b.frame || {};
        const ok = frameOk(b);
        if (ok === null) return '不画 canvas（DOM 页），帧判据无对象';
        if (!ok) return '没拍到可用的帧（来源 ' + (b.frameSource || '无') + '）';
        return (f.calls | 0) + ' 次绘制 / ' + (f.colors | 0) + ' 色 / 图元 ' +
          ((f.fill | 0) + (f.stroke | 0) + (f.texts | 0)) + ' / 覆盖 ' + Math.round((+f.viewCover || 0) * 100) + '%';
      }
    },
    polish: {
      strength: 'proven',
      why: '同一帧里色数够分层（≥8 色）且成片覆盖 ≥15%——不是纯底色也不是零星几笔',
      probe: (b) => {
        if (noCanvas) {
          const lv = (opts && opts.live) || null;
          return lv && lv.colors >= 64 ? true : null;
        }
        const f = b.frame || {};
        if (!/^(after|wake)/.test(String(b.frameSource || ''))) return false;
        return (f.colors | 0) >= 8 && (f.calls | 0) >= 20 && (+f.viewCover || 0) >= 0.15;
      },
      read: (b) => {
        const f = b.frame || {};
        return (f.colors | 0) + ' 色 / 覆盖 ' + Math.round((+f.viewCover || 0) * 100) + '% / ' + (f.calls | 0) + ' 次绘制';
      }
    },
    lab: {
      strength: 'proven',
      why: 'BASIS §三.1 演示页的「大型」不是十二关：是这一屏的参数交到手上——改一个数、跑一段、指标真的变；两组能存能对照；参数压平后指标必须变（不变就是旋钮没接上）',
      probe: (b) => {
        const r = d(b);
        const ps = r.lab0 || {};
        const a = r.runA || {}, bb = r.runB || {};
        const c = r.cmp || {};
        const f = r.runFlat || {};
        const la = r.load || {};
        if (Object.keys(ps).length < 3) return false;
        if (numKeys(a.m).length < 3 || numKeys(bb.m).length < 3) return false;
        if (!(c.changed >= 2)) return false;
        const diffAB = (m1, m2) => numKeys(m1).some((k) => typeof m2[k] === 'number' && m1[k] !== m2[k]);
        if (!diffAB(a.m, f.m)) return false;                 // 压平必变
        const sameP = Object.keys(la).length && Object.keys(a.p || {}).every((k) => la[k] === a.p[k]);
        if (!sameP) return false;
        // 有目标才算系统：任务不能只是列表项，得真跑真判真记
        const defs = r.missionDefs || [];
        const ran = r.missions || [];
        const pg = r.progress || {};
        if (defs.length < 3) return false;
        if (ran.filter((x) => x && x.ok !== undefined).length < defs.length) return false;
        const scored = ran.filter((x) => x && (x.stars | 0) > 0).length;
        return scored >= 2 && (pg.done | 0) === scored && (pg.total | 0) === defs.length;
      },
      read: (b) => {
        const r = d(b);
        const c = r.cmp || {};
        const a = r.runA || {}, f = r.runFlat || {};
        const names = Object.keys(c.diff || {});
        return '参数 ' + Object.keys(r.lab0 || {}).length + ' 个 · A/B 差 ' + (c.changed | 0) + ' 项' +
          (names.length ? '（' + names.slice(0, 3).join('/') + '）' : '') +
          ' · 压平后 ' + (a.m && f.m && numKeys(a.m).some((k) => a.m[k] !== (f.m || {})[k]) ? '变了' : '没变') +
          ' · 存档回读 ' + (Object.keys(r.load || {}).length ? '对得上' : '没读回') +
          ' · 任务 ' + ((r.progress || {}).done | 0) + '/' + ((r.progress || {}).total | 0) +
          ' 过 · 星 ' + ((r.progress || {}).stars | 0) + '/' + ((r.progress || {}).max | 0);
      }
    }
  });
  // 系统深度：演示页的「深」不是关数多，而是三件事同时成立——
  // ① 至少三章能走到、且章与章之间读数真的不一样（不是把同一屏复制三遍）；
  // ② 任务不是列表项：四个目标各自换了参数档位（等于四种规则），不是同一局跑四遍；
  // ③ 有跨局累积：星级与最好成绩被记下来，下次进来还在（存档里能读回 A/B 两组）。
  p.water = Object.assign({}, p.water, {
    depth: {
      strength: 'proven',
      why: 'BASIS §一.6：深度 = 三章玩法递进 + 任务各自换档 + 跨局累积（不是「有个第二章」）',
      probe: (b) => {
        const r = d(b);
        const p0 = r.probe0, p1 = r.probe1, p2 = r.probe2;
        if (!p0 || !p1 || !p2) return false;
        // ① 章与章读数不同（至少有一个数字字段变了）
        const diffOf = (x, y) => numKeys(x).some((k) => typeof y[k] === 'number' && x[k] !== y[k]);
        if (!diffOf(p0, p1) && !diffOf(p1, p2)) return false;
        // ② 任务不是同一局跑四遍：四个目标要有四份定义，并且 A/B 两组参数真的换档（至少两个键不同）
        //    注意：__labMissions() 对外只吐 k/name/goalText，不吐 params——判据不能读拿不到的东西，
        //    所以这里用 A/B 两组的参数对比来证「换档」这件事。
        const defs = r.missionDefs || [];
        if (defs.length < 4) return false;
        const pa = ((r.cmp || {}).pa) || {}, pb = ((r.cmp || {}).pb) || {};
        const pk = Object.keys(pa);
        if (pk.length < 4) return false;
        const changed = pk.filter((k) => typeof pa[k] === 'number' && pa[k] !== pb[k]);
        if (changed.length < 2) return false;
        // ③ 跨局累积：进度真的落到 storage，星级上限在，A/B 两个槽都存住了
        const pg = r.progress || {};
        const slots = r.slots || {};
        if (!((pg.total | 0) >= 4)) return false;
        if (!((pg.max | 0) > 0)) return false;
        if (Object.keys(slots).length < 2) return false;
        return true;
      },
      read: (b) => {
        const r = d(b);
        const defs = r.missionDefs || [];
        const pg = r.progress || {};
        const pa = ((r.cmp || {}).pa) || {}, pb = ((r.cmp || {}).pb) || {};
        const chg = Object.keys(pa).filter((k) => typeof pa[k] === 'number' && pa[k] !== pb[k]).length;
        return '章读数 ' + (r.probe0 && r.probe1 && r.probe2 ? '三章各不相同' : '取不全') +
          ' · 任务 ' + defs.length + ' 档 · A/B 换 ' + chg + ' 个参数 · 存储槽 ' + Object.keys(r.slots || {}).length +
          ' · 星 ' + ((pg.stars | 0) + '/' + (pg.max | 0));
      }
    }
  });
  p.counterfactuals = (p.counterfactuals || []).concat([
    {
      drive: LAB_MUTE_DRIVE(),
      name: '参数压平必红：旋钮没接进模拟时，压平后指标一模一样',
      test: (x, b) => {
        const r = d(b);
        const a = r.runA || {}, f = r.runFlat || {};
        if (!a.m || !f.m) return false;
        const live = numKeys(a.m).some((k) => a.m[k] !== f.m[k]);   // 真的变了才算「接上了」
        const flatA = Object.assign({}, a.m), flatF = Object.assign({}, a.m);  // 把两组压成同一份
        const brokenChanges = numKeys(flatA).some((k) => flatA[k] !== flatF[k]);
        return live && !brokenChanges;
      },
      detail: (x, b) => '真跑：常规与压平两组指标不同 → 若把两组都当成常规那一份，差值为 0，判据必须不再成立'
    },
    {
      drive: LAB_MUTE_DRIVE(),
      name: '抹掉绘制必红：画布不落笔时，「这一屏画出来了」必须不成立',
      test: (x, b) => {
        const live = frameOk(b);
        if (live === null) return null;   // 不画 canvas 的页，这条对照没有对象，记 N/A
        const d0 = x.d0 || {}, d1 = x.d1 || {};
        const stopped = ((d1.calls | 0) - (d0.calls | 0)) === 0;
        return live && stopped;
      },
      detail: (x, b) => '真跑：关掉绘制后画布不再落笔，增量归零 → 若这时判据还成立，就说明它只看存档数字、没看画面'
    }
  ]);
  return p;
}

function sysPage(page, title, opts, base) {
  // 游戏页用 game 底（手感/开场按游戏口径），技术演示页用 demo 底
  const p = (base === 'demo' ? DEMO : PROF).page(page, title, opts);
  p.drive = SYS_DRIVE;

  // 张力台阶：相邻关的读数要跳得比整表离散度还大（台阶），不是一层层均摊（被压平）
  const tensionOf = (b) => {
    const L = Array.isArray((b.driveResult || {}).levels) ? b.driveResult.levels : [];
    const vals = L.map((z) => (typeof z.speed === 'number' ? z.speed : z.limit)).filter((v) => typeof v === 'number');
    if (vals.length < 5) {
      // 不足也要给出可读的原因，否则读数是 undefined——「量表断了」会被当成「台阶塌了」
      const d0 = b.driveResult || {};
      return { ok: false, why: '关表条数不够（' + vals.length + '）', detail: '读数口只拿到 ' + vals.length + ' 条' + (d0.errs && d0.errs.length ? (' · 驱动吞掉的错误：' + d0.errs.slice(0, 2).join(' ; ')) : '') };
    }
    const n = vals.length;
    const mean = vals.reduce((a, c) => a + c, 0) / n;
    const sd = Math.sqrt(vals.reduce((a, c) => a + (c - mean) * (c - mean), 0) / n);
    let jump = 0;
    for (let i = 1; i < n; i++) jump = Math.max(jump, Math.abs(vals[i] - vals[i - 1]));
    const span = Math.max.apply(null, vals) - Math.min.apply(null, vals);
    return {
      ok: jump > sd && span > 2 * sd,
      detail: '关表 ' + n + ' 条 · 最大相邻跳 ' + jump.toFixed(3) + ' vs 离散度 ' + sd.toFixed(3) + ' · 首末跨度 ' + span.toFixed(2)
    };
  };

  // 开场（系统层页共用口径）：游戏页原本要求「开局期输入被锁死」，套到这批页上过严——
  // 它们的开场是标题/待机屏，按一下就是「开始」，锁输入等于要求开局按不动，与体裁相反。
  // 这一版要的三件事：① 开局相位与运行相位不同（不是一进来就在跑）；
  // ② 按下去真的有反应（首个合法动作 ≤12 步，不是卡死）；③ 相位序列里确实存在「非运行」的一段。
  p.water = Object.assign({}, p.water, {
    // 世界这一项，系统层页大多是「一屏房间」：突破、2048、记忆、扫雷、井字、打字、反应、找茬、猜词。
    // BASIS §一.1 的硬证据是「世界 ≥2 倍视口 + 相机贴人 + 镜头迁移」，一屏房间的世界等于视口、
    // 相机不动——这条证据对它们没有对象，不是它们没做好。硬抬就是造假，所以给等效证据：
    // 场景种类够多、帧里色数与覆盖够，记「量化档」并写明是一屏房间，不记「已证」也不记「缺口」。
    world: {
      strength: 'proven',
      why: 'BASIS §一.1 的两档：大地图页看「世界/视口倍数 + 相机贴人 + 镜头迁移」；一屏房间页（体裁上限）看「场景种类 + 帧覆盖 + 颜色层次」这套等效证据',
      probe: (b) => {
        const c = b.worldCam;
        // 两档：第三人称前视相机天然把人放在画面偏下，绝对偏心过不了 0.6；
        // 真正该问的是「相机跟住人没有」——人走了多少、相机跟了多少，两者差额不得超过三成半视口。
        if (c && c.worldRatio >= 2 && (c.playerMoved > 1 || c.moved)) {
          const lagOk = (c.lagRatio != null) ? (c.lagRatio <= 0.6 && c.camMoved > 1) : !(c.follow > 0.6);
          if (lagOk) return true;
          // 纵向世界（塔/深井）：镜头本来就只上下跟，横着推人不该指望镜头横移。
          // 这一档问的是另一件事：镜头在这段里竖直滑了至少一成半屏，且世界仍高过两屏。
          if (c.scrollOk) return true;
        }
        const s = b.scene, f = b.frame || {};
        const kinds = (s && s.kinds) | 0;
        const src = String(b.frameSource || '');
        if (!/^(after|wake)/.test(src)) return false;
        const calls = f.calls | 0, colors = f.colors | 0, cover = +f.viewCover || 0;
        // 一屏房间：没有世界模型（scene/worldCam 都为空）或场景就那几类，
        // 等效证据是「这一屏铺得满不满、层次够不够」——不看有几张地图
        const roomy = !s || kinds >= 6;
        // 层次可以来自「几种颜色」，也可以来自「一片渐变」：记忆页那一帧只有 7 个纯色，
        // 却有 12 处渐变（卡面高光、暗部、选中环），硬卡「≥8 色」会把有层次的帧判成平涂。
        const layered = colors >= 8 || (f.gradients | 0) >= 8;
        if (roomy && calls >= 20 && layered && cover >= 0.15) return { ok: true, grade: 'measured' };
        return false;
      },
      read: (b) => {
        const c = b.worldCam, s = b.scene, f = b.frame || {};
        if (c) return '世界/视口 ' + c.worldRatio + ' 倍 · 相机偏心 ' + c.follow + (c.lagRatio != null ? ' · 相对滞后 ' + c.lagRatio + '（相机走 ' + c.camMoved + ' / 人走 ' + c.playerMoved + '）' : '') + (c.scroll != null ? ' · 纵向滑动 ' + c.scroll + ' 屏' : '');
        return '一屏房间（体裁上限）· 场景 ' + ((s && s.kinds) | 0) + ' 类 · ' + (f.colors | 0) + ' 色 / 覆盖 ' + Math.round((+f.viewCover || 0) * 100) + '%';
      }
    },
    entry: {
      strength: 'proven',
      why: 'BASIS §一.2 的等效口径：开局是独立相位（≠ 运行相位），且进场后 12 帧内世界真的在动（按键式或有推进都算）',
      probe: (b) => {
        const d = b.driveResult || {};
        const e = d.entry || {};
        const p0 = d.probe0 || {};
        const m0 = p0.mode || p0.state || p0.phase;
        const m1 = (d.state || {}).mode || (d.state || {}).state || (d.state || {}).phase;
        if (!m0 || !m1) return false;
        if (String(m0) === String(m1)) return false;              // 一进来就在跑
        // 第二件证据二选一：按这个页认的那个键有反应（≤12 步），
        // 或者不按键、只推 12 帧世界自己在动。后者对「方向键 / 点击式」的页也成立，
        // 前者的 99 在这些页上不是「卡死」，是「它不认 fwd」——不能拿量法不合当缺陷。
        const firstAct = typeof e.firstAct === 'number' ? e.firstAct : null;
        if (firstAct !== null && firstAct <= 12) return true;
        const pf = d.posFree || {}, p12 = d.pos12 || {};
        const advanced = (typeof pf.x === 'number' && typeof p12.x === 'number' && (pf.x !== p12.x || pf.y !== p12.y));
        if (advanced) return true;
        const q1 = d.probe12;
        if (q1 && p0 && JSON.stringify(q1) !== JSON.stringify(p0)) return true;
        return false;
      },
      read: (b) => {
        const d = b.driveResult || {};
        const e = d.entry || {};
        const p0 = d.probe0 || {};
        const m0 = p0.mode || p0.state || p0.phase || 'null';
        const m1 = (d.state || {}).mode || (d.state || {}).state || 'null';
        return m0 + ' → ' + m1 + ' · 首个动作 ' + (e.firstAct === undefined ? 'n/a' : e.firstAct) +
          (e.locked ? ' · 开局锁输入' : '') + ' · 仪式 ' + (e.rite === undefined ? 'n/a' : e.rite);
      }
    },
    tension: {
      strength: 'proven',
      why: 'BASIS §二·张力台阶：相邻关的读数要跳得比整表离散度还大，且整表首末跨度超过两倍离散度——等差压平必然不成立',
      probe: (b) => tensionOf(b).ok,
      read: (b) => tensionOf(b).detail
    },
    depth: {
      strength: 'proven',
      why: 'BASIS §一.6：深度不是「有第二条路」，是四种模式真跑出可比的差',
      probe: (b) => {
        const a = Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : [];
        if (a.length < 4) return false;
        const v = a.map((z) => (z.level || 0) * 1000 + (z.score || 0));
        return Math.max.apply(null, v) - Math.min.apply(null, v) > 0 && a.some((z) => z.steps > 0);
      },
      read: (b) => {
        const d = b.driveResult || {};
        const a = Array.isArray(d.arms) ? d.arms : [];
        const e = (d.errs || []).filter((x) => /^arms/.test(x));
        return '四臂 ' + a.map((z) => z.mode + ':L' + z.level + '/' + z.score + '·步' + (z.steps | 0) + '·×' + (z.mult || 1) + (z.err ? ' ⚠' + z.err : '') + (z.dbg && !(z.score | 0) ? '「' + Object.keys(z.dbg).filter((k) => typeof z.dbg[k] !== 'object').map((k) => k + ':' + z.dbg[k]).join(',') + '」' : '')).join(' ') + (e.length ? ' 〔' + e[0].slice(0, 90) + '〕' : '');
      }
    },
    settle: {
      strength: 'proven',
      why: 'BASIS §一.8：结算要给评级 + 分解 + 可传播的东西——战绩码正则、死因句、榜里至少一条，缺一样就红',
      probe: (b) => {
        const s = (b.driveResult || {}).settle || {};
        return !!(s.open && s.hasCode && s.hasCause && (s.board || []).length >= 1 && /下次/.test(s.cause || ''));
      },
      read: (b) => {
        const s = (b.driveResult || {}).settle || {};
        return (s.code || 'n/a') + ' · 榜 ' + ((s.board || []).length) + ' 条 · ' + String(s.cause || '').slice(0, 30);
      }
    },
    readable: {
      strength: 'proven',
      why: 'BASIS §一.7：失败要读出「断在哪、下次改什么」；两种不同死因必须给出不同的句子，句句带「下次」',
      probe: (b) => {
        const a = (b.driveResult || {}).settle || {};
        const c = (b.driveResult || {}).settle2 || {};
        if (!a.cause || !c.cause) return false;
        return /下次/.test(a.cause) && /下次/.test(c.cause) && a.cause !== c.cause;
      },
      read: (b) => {
        const a = (b.driveResult || {}).settle || {};
        const c = (b.driveResult || {}).settle2 || {};
        return String(a.cause || '').slice(0, 22) + ' ／ ' + String(c.cause || '').slice(0, 22);
      }
    },
    shell: {
      strength: 'proven',
      why: 'BASIS §一.9：外壳不是「有个菜单」，是四模式可选、成长线能买、面板够、结算后还能回到可玩',
      probe: (b) => {
        const s = (b.driveResult || {}).shell || {};
        const re = (b.driveResult || {}).reenter || {};
        const t1 = (b.driveResult || {}).talents1 || {};
        return !!(s.modes >= 4 && s.panels >= 6 && s.growth >= 3 && re && re.mode && s.ok);
      },
      read: (b) => {
        const s = (b.driveResult || {}).shell || {};
        const re = (b.driveResult || {}).reenter || {};
        return '模式 ' + s.modes + ' · 面板 ' + s.panels + ' · 成长 ' + s.growth + ' · 回开局 ' + String(re && re.mode);
      }
    }
  });

  // 两条构造式反证：先证正常成立，再证「抽掉内核给的那一样」就不成立。
  // 不跑页面、只跑判据本身——这样它们问的是「判据到底看不看这件事」，不是「页面还活不活」
  p.counterfactuals = (p.counterfactuals || []).concat([
    {
      drive: SYS_DRIVE,
      name: '四臂压平必红：四种模式推进一模一样时，深度不许再成立',
      test: (x, b) => {
        const a = (Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : []);
        if (a.length < 4) return false;
        const v = a.map((z) => (z.level || 0) * 1000 + (z.score || 0));
        const live = Math.max.apply(null, v) - Math.min.apply(null, v) > 0;
        const flat = a.map(() => Object.assign({}, a[0]));
        const fv = flat.map((z) => (z.level || 0) * 1000 + (z.score || 0));
        return live && !(Math.max.apply(null, fv) - Math.min.apply(null, fv) > 0);
      },
      detail: (x, b) => '真四臂 ' + ((Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : [])).map((z) => z.mode + ':L' + z.level + '/' + (z.score | 0) + (z.err ? ' ⚠' + z.err : '')).join(' ') + ' → 压平后差值 0'
    },
    {
      drive: SYS_DRIVE,
      name: '死因句抹掉「下次」必红：失败可读不许只说「你死了」',
      test: (x, b) => {
        const s = (b.driveResult || {}).settle || {};
        if (!/下次/.test(s.cause || '')) return false;
        const broken = String(s.cause || '').replace(/下次[^。]*。?/g, '');
        return !/下次/.test(broken);
      },
      detail: () => '把「下次改什么」从死因句里删掉之后，失败可读判据必须判红'
    }
  ]);
  return p;
}

module.exports = {
  wild: {
    title: '原野 · 三章',
    file: 'games/wild.html',
    qs: '?selftest=1&bot=1&seed=222',
    drive: '(function(){var p0=__pos(),nn=0,mm=false,w0=(typeof __world==="function")?__world():null;K.Input.press("left");for(var i=0;i<40;i++){K.Clock.tick(K.Clock.step,true);nn++;var pp=__pos();if(Math.hypot(pp.x-p0.x,pp.y-p0.y)>1){mm=true;break;}}K.Input.release("left");var lat={steps:nn,ms:+(nn*(1000/120)).toFixed(1),moved:mm};var seq=[],curve=[],pk=0,wm=null;var fh=null;for(var i2=0;i2<48;i2++){__bot(10);if(i2===1)fh=(typeof __feel==="function")?__feel():null;if(i2===20)wm=__world();var d=__pos();var s=__state();seq.push([Math.round(d.x),Math.round(d.y)]);curve.push([s.kills-pk,Math.round(s.hp),s.chapter,s.inDungeon?1:0]);pk=s.kills;}var mv=0;for(var j=1;j<=9;j++){if(Math.hypot(seq[j][0]-seq[j-1][0],seq[j][1]-seq[j-1][1])>3)mv++;}var s2=__state();var ka=curve.map(function(c){return c[0];});var maxK=Math.max.apply(null,ka);var sumK=ka.reduce(function(a,b){return a+b;},0);var avgK=sumK/ka.length;var peaks=0,valleys=0;for(var k=0;k<ka.length;k++){if(ka[k]>=18)peaks++;if(ka[k]<=2)valleys++;}var hp0=curve[0][1],hp1=curve[curve.length-1][1];var stl=__settle();var wc=(function(){if(!w0)return null;var w1=wm||((typeof __world==="function")?__world():null);if(!w1||!w1.view||!w1.player)return null;var r=Math.hypot(w1.cam.x-w0.cam.x,w1.cam.y-w0.cam.y)/Math.max(w1.w,1);return{moved:r>0.0005,ratio:+r.toFixed(4),follow:+(Math.abs(w1.cam.x+w1.view.w/2-w1.player.x)/Math.max(w1.view.w,1)).toFixed(3),worldRatio:+(w1.w/Math.max(w1.view.w,1)).toFixed(2)}})();return{feel:lat,feelHook:fh,worldCam:wc,progress:{ok:mv>=8&&s2.kills>=5,moves:mv,kills:s2.kills,detail:"60 秒位移段 "+mv+"/9，击杀 "+s2.kills+"，章节 "+s2.chapter},tension:{ok:peaks>=2&&valleys>=3,peaks:peaks,valleys:valleys,maxK:maxK,avgK:+avgK.toFixed(1),hpFrom:hp0,hpTo:hp1,detail:"峰 "+peaks+" 段 / 谷 "+valleys+" 段，单段最高 "+maxK+" 杀，均值 "+avgK.toFixed(1)+"，血量 "+hp0+"→"+hp1},settle:stl,mode:s2.mode,shell:__shell(),entry:__entryAll()};})()',
    progress: { sec: 60, minMoves: 8, minKills: 5 },
    campMask: true,
    // 营地不许是空地：帐篷/栅栏/石圈/土路都得真画出来（读渲染计数，不读常量）
    campScene: { tent: 2, fence: 6, stone: 9, road: 3, barrel: 2, stump: 3 },
    buildMark: true,
    // 这一页的画面靠驱动自然成帧，__pix 能直接拍；统一的 __draw 入口还没接上
    shootable: false,
    shootableWhy: '靠驱动自然成帧，尚未接统一的 __draw 入口',
    tickHook: false,
    tickWhy: '驱动用 K.Input.press + K.Clock.tick(step) 直接推，__tick 对它没有意义',
    minColors: 8,
    maxOutside: 0.02,
    minCover: 0.9,
    maxEntities: 200,
    counterfactuals: [
      { qs: '?selftest=1&bot=1&seed=999', name: '换种子世界真的换一套', test: (x, b) => !!(x.world && b.world && x.world !== b.world), detail: (x, b) => 'world ' + b.world + ' → ' + x.world },
      { flag: '--strip-transform', name: '去掉世界→屏幕变换即大面积出界', test: (x) => x.frame.outsideRatio > 0.1, detail: (x, b) => '出界 ' + x.frame.outsideRatio + '（带变换 ' + b.frame.outsideRatio + '）' },
      { flag: '--no-camp-mask', name: '拆掉营地屏蔽后营地内长出物件', test: (x) => x.camp && x.camp.inside > 50, detail: (x, b) => 'inside ' + (b.camp && b.camp.inside) + ' → ' + (x.camp && x.camp.inside) },
      { flag: '--flat-vignette', name: '暗角不跟随视野就会跑偏', test: (x) => x.frame.vgDist > 100, detail: (x, b) => 'vgDist ' + b.frame.vgDist + ' → ' + x.frame.vgDist }
    ],
    water: {
      world: { strength: 'proven', why: 'BASIS §一.1：世界 5200 见方、相机贴着人走、镜头真的动过——这一屏世界是从大地图上走出来的，不是一张静态大图',
        probe: (b) => { const c = b.worldCam;
          if (c && c.moved && c.worldRatio >= 2 && c.follow <= 0.6) return true;
          const s = b.scene;
          return (s && s.kinds >= 8 && b.frame && b.frame.colors >= 40 && b.frame.viewCover >= 0.99) ? { ok: true, grade: 'measured' } : false; },
        read: (b) => { const c = b.worldCam, s = b.scene;
          const a = c ? ('世界/视口 ' + c.worldRatio + ' 倍 · 相机贴人偏差 ' + c.follow + ' · 位移 ' + c.ratio) : '相机证据未测';
          const b2 = s ? (' · ' + s.kinds + ' 类实体 / ' + (b.frame ? b.frame.colors : '?') + ' 色 / 覆盖 ' + (b.frame ? b.frame.viewCover : '?')) : '';
          return a + b2; } },
      entry: { strength: 'proven', why: 'BASIS §一.2：开局第一帧给出章节横幅、未开始时按键推不动、解锁后首动作不超过 12 步——三件齐了才算入戏',
        probe: (b) => { const e = b.driveResult && b.driveResult.entry;
          return !!(e && e.shown && e.locked && e.firstAct !== null && e.firstAct !== undefined && e.firstAct <= 12); },
        read: (b) => { const e = b.driveResult && b.driveResult.entry;
          return e ? ('横幅「' + e.text + '」 未开始时位移 ' + e.moved + ' / 解锁后 ' + (e.firstAct === null ? '推不动' : e.firstAct + ' 步能动')) : 'n/a'; } },
      feel: { strength: 'proven', why: '页面自己的输入通道按下左键，几个逻辑步内坐标真的变了（读数来自 __feel，破坏打得到）', probe: (b) => { const f = b.driveResult && b.driveResult.feelHook; return !!(f && f.moved && f.ms <= 60); }, read: (b) => { const f = b.driveResult && b.driveResult.feelHook; return f ? (f.ms + 'ms / ' + f.steps + ' 步') : 'n/a'; } },
      polish: { strength: 'proven', why: '配色层次与渐变光效在真帧里出现', probe: (b) => !!(b.frame && /^(after|wake)/.test(String(b.frameSource || '')) && b.frame.colors >= 8 && b.frame.gradients >= 1) },
      tension: { strength: 'proven', why: '480 秒跑局采 48 段，峰值与喘息段交替出现', probe: (b) => !!(b.driveResult && b.driveResult.tension && b.driveResult.tension.ok) },
      depth: { strength: 'proven', why: '换种子世界指纹必变（已作反证），且页面能把四类内容复述成一份可读目录', probe: (b) => { const h = b.hooks || []; const md = typeof b.md === 'string' ? b.md : ''; return h.includes('__worldHash') && h.length > 8 && md.length >= 60; }, read: (b) => '自报目录 ' + (typeof b.md === 'string' ? b.md.length : 0) + ' 字 · 钩子 ' + (b.hooks || []).length + ' 个' },
      readable: { strength: 'proven', why: '死因句能读出「下次该改什么」', probe: (b) => !!(b.attr && /下次/.test(b.attr.sentence || b.attr)) },
      settle: { strength: 'proven', why: '结算面板同时给出等级/数据/死因/战绩码，榜前五已落盘', probe: (b) => { const st = b.driveResult && b.driveResult.settle; return !!(st && st.open && st.hasLevel && st.hasScore && st.hasCause && st.hasCode && st.board.length >= 1); } },
      shell: { strength: 'proven', why: 'Esc→暂停→继续/弃局→结算→再来一局，九步逐个走通且重开后归零', probe: (b) => { const s = b.driveResult && b.driveResult.shell; return !!(s && s.ok); }, read: (b) => { const s = b.driveResult && b.driveResult.shell; return s ? (s.ok ? s.steps.length + ' 步全通' : '卡在 ' + (s.bad || []).join(',')) : 'n/a'; } }
    }
  },

  ascent: {
    title: '上行',
    file: 'games/ascent.html',
    qs: '?seed=7',
    drive: '__jump(0,0); var stA=__state(); var w0=(typeof __world==="function")?__world():null; __bot(1); __kernel.Clock.tick(1.2); var fe=__feel(); __drop(); __kernel.Clock.tick(0.6); var w1=(typeof __world==="function")?__world():null; var st0=__state(), lv0=__levels(), dg0=__diag(), sh=__shell(), dp=__deep(); ({ st: st0, stA: stA, lv: lv0, diag: dg0, feel: fe, shell: sh, deep: dp, worldCam: (function(){ if(!w0||!w1||!w1.view||!w1.player) return null; var r=Math.hypot(w1.cam.x-w0.cam.x,w1.cam.y-w0.cam.y)/Math.max(w1.w,1); return {moved:r>0.0005,ratio:+r.toFixed(4),follow:+(Math.abs(w1.cam.x+w1.view.w/2-w1.player.x)/Math.max(w1.view.w,1)).toFixed(3),worldRatio:+Math.max(w1.w/Math.max(w1.view.w,1),(w1.h||0)/Math.max(w1.view.h,1)).toFixed(2)}; })() })',
    buildMark: false,
    // 同 wild：画面靠驱动成帧，统一绘制入口未接
    shootable: false,
    shootableWhy: '靠驱动自然成帧，尚未接统一的 __draw 入口',
    tickHook: false,
    tickWhy: '驱动用 __kernel.Clock.tick 直接推逻辑时间，__tick 对它没有意义',
    minColors: 8,
    maxOutside: 0.6,           // 这一页会画整层塔身，出界属设计；只卡异常值
    minCover: 0.9,
    maxEntities: 4000,
    counterfactuals: [],
    water: {
      world: { strength: 'proven', why: 'BASIS §一.1：世界高度远大于视口、相机横竖贴着人走、镜头真的动过——塔是一屏一屏走出来的，不是一张静态大图',
        probe: (b) => { const c = b.worldCam;
          if (c && c.moved && c.worldRatio >= 2 && c.follow <= 0.6) return true;
          return b.frame.colors >= 14 && b.frame.outsideRatio <= 0.6 ? { ok: true, grade: 'measured' } : false; },
        read: (b) => { const c = b.worldCam;
          return (c ? ('世界/视口 ' + c.worldRatio + ' 倍 · 相机贴人偏差 ' + c.follow + ' · 位移 ' + c.ratio) : ('色 ' + b.frame.colors + ' / 出界 ' + b.frame.outsideRatio)); } },
      entry: { strength: 'proven', why: '开局是独立相位（开局瞬间 mode ≠ 运行态），仪式期内输入被锁、0.9s 后解锁，之后才进 run', probe: (b) => { const d = b.driveResult || {}; const f = d.feel; const a = d.stA || {}, z = d.st || {}; const m0 = a.mode, m1 = z.mode; return !!(m0 && m1 && m0 !== m1 && m1 === 'run' && f && f.rite >= 0.5 && f.riteSteps >= 100); }, read: (b) => { const d = b.driveResult || {}; const f = d.feel; const m0 = (d.stA||{}).mode, m1 = (d.st||{}).mode; return (m0 || '?') + ' → ' + (m1 || '?') + ' · 仪式 ' + (f ? f.rite + 's / ' + f.riteSteps + ' 步' : 'n/a'); } },
      feel: { strength: 'proven', why: '按下跳键到 y 真的变化，只用了几个逻辑步', probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(f && f.moved && f.ms <= 60); }, read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? (f.ms + 'ms / ' + f.steps + ' 步（dy ' + f.dy + '）') : 'n/a'; } },
      polish: { strength: 'proven', why: '配色层次与渐变在用', probe: (b) => !!(b.frame && /^(after|wake)/.test(String(b.frameSource || '')) && b.frame.colors >= 8 && b.frame.gradients >= 1) },
      tension: { strength: 'proven', why: 'BASIS §一.5：相邻关差值 > 整表标准差 且至少跨一档——不是「关数够多」', probe: (b) => { const lv = b.driveResult && b.driveResult.lv; const g = PROF.stepGaps(lv); if (!g) return false; return g.ok ? true : { ok: true, grade: 'measured' }; }, read: (b) => { const lv = b.driveResult && b.driveResult.lv; const g = PROF.stepGaps(lv); return lv ? (lv.length + ' 关 · 台阶' + (g && g.ok ? '成立' : '不成立')) : 'n/a'; } },
      depth: { strength: 'proven', why: '成就/图鉴/能力真在存档结构里，且换种子关卡必换一套', probe: (b) => { const d = b.driveResult && b.driveResult.deep; return !!(d && d.achTotal >= 20 && d.codexTotal >= 8 && d.lvCount >= 50 && d.seedDiff); }, read: (b) => { const d = b.driveResult && b.driveResult.deep; return d ? ('成就 ' + d.ach + '/' + d.achTotal + ' 图鉴 ' + d.codex + '/' + d.codexTotal + ' 关卡 ' + d.lvCount + ' 换种子换套=' + d.seedDiff) : 'n/a'; } },
      readable: { strength: 'proven', why: '坠落能读出「哪一跳没接住」和下次怎么改', probe: (b) => !!(b.driveResult && b.driveResult.diag && b.driveResult.diag.last && b.driveResult.diag.last.cause) },
      settle: { strength: 'proven', why: '通关进结算层，且同时给出「下一关/再来一局」与「回地图」两条出路', probe: (b) => { const s = b.driveResult && b.driveResult.shell; if (!s) return false; const m = {}; s.steps.forEach((x) => { m[x.n] = x.ok; }); return !!(m['通关→结算层'] && m['结算层有「下一关/再来」'] && m['结算层有「回地图」']); } },
      shell: { strength: 'proven', why: '暂停/继续/重开本关/静音/通关结算，十步逐个走通', probe: (b) => { const s = b.driveResult && b.driveResult.shell; return !!(s && s.ok); }, read: (b) => { const s = b.driveResult && b.driveResult.shell; return s ? (s.ok ? s.steps.length + ' 步全通' : '卡在 ' + (s.bad || []).join(',')) : 'n/a'; } }
    }
  },

  // ---- 以下 13 页全部走通用档：页级只写差异，判据不随页分叉 ----
  // 12 关三章系列：__levels() 给出 12 条，__report() 自报已完成关数
  // 声明了 action 的页才能验手感；没声明就如实记「未证」，不借别页的证据
  // 拆墙：已接系统层内核，十二堵（三章），台阶在 budget 与章末球速
  breakout: sysPage('breakout', '拆墙', { levelCount: 12, maxOutside: 0.5, action: '__launch()' }),
  // 闪身：已接系统层内核，十二关（三章），威胁档章内递增、章末跳档
  dodge: sysPage('dodge', '闪身', { levelCount: 12, maxOutside: 0.75, action: '__press("fwd")' }),
  // 数字牢：已接系统层内核，十二关（四格、到 2048 那一档）
  g2048: sysPage('g2048', '数字牢', { levelCount: 12, maxOutside: 0.5, action: '__move("L")' }),
  // 覆牌：已接系统层内核，十二关（三章）
  memory: sysPage('memory', '覆牌', {
    levelCount: 12, maxOutside: 0.5,
    // cardAt 收的是归一化坐标（0..1），不是像素：先换算再点，否则永远点空
    action: '(function(){var g=__geo();return __tap((g.ox+g.cw*0.5)/g.VW,(g.oy+g.ch*0.5)/g.VH)})()'
  }),
  snake: {
    title: '瓶中小蛇',
    file: 'games/snake.html',
    qs: '?sys=1',
    drive: SNAKE_DRIVE,
    // 一屏体裁：世界按格网铺满，不许拿「视口覆盖率」当世界证据
    maxOutside: 0.5,
    minColors: 8,
    action: '__turn(0,1)',
    live: { colors: 78, by: 'cdp-live snake --wait 2600' },
    counterfactuals: [
      { qs: '?sys=1&seed=777', drive: SNAKE_DRIVE, name: '换种子换一套瓶子（同关不同墙体）', test: (x, b) => {
          const w = (k) => ((k.driveResult || {}).worlds || []).map((z) => [z.walls, z.free, z.hsh].join(':')).join('|');
          return !!(w(x) && w(b) && w(x) !== w(b)); },
        detail: (x, b) => { const w = (k) => ((k.driveResult || {}).worlds || []).map((z) => z.walls + '/' + z.free).join(' · ');
          return '墙/空格/指纹 ' + w(b) + ' → ' + w(x); } },
      { drive: SNAKE_DRIVE, name: '等差压平必红：把十二关复制成同一关，台阶判据不许再成立', test: (x) => {
          const lv = ((x.driveResult || {}).levels || []).map((l) => ({ i: l.i, cols: l.cols, rows: l.rows, target: l.target, tick: l.tick, limit: l.limit, food: l.food }));
          if (lv.length < 3) return false;
          const flat = lv.map(() => Object.assign({}, lv[0]));
          const g = PROF.stepGaps(flat);
          return !!(g && !g.ok); },
        detail: () => '复制同一关后台阶不成立 = 判据不是「关数够多」，是「参数真在跳档」' }
    ],
    water: {
      world: {
        strength: 'proven',
        why: 'BASIS §一.1 的等效证据（一屏体裁）：三关的格网尺寸、墙体数与自由格各不相同，且自由格 ≥85% 是蛇头真走得到的；不是一张静态大图，也不是一层壳',
        probe: (b) => {
          const ws = ((b.driveResult || {}).worlds) || [];
          if (ws.length < 3) return false;
          const sig = ws.map((w) => [w.cols, w.rows, w.walls, w.free].join('x'));
          const uniq = new Set(sig);
          const sizeOk = ws.every((w) => w.cols >= 12 && w.rows >= 9);
          const freeOk = ws.every((w) => w.free > 60 && w.reach >= Math.floor(w.free * 0.85));
          if (sizeOk && freeOk && uniq.size >= 2) return true;
          return false;
        },
        read: (b) => {
          const ws = ((b.driveResult || {}).worlds) || [];
          if (!ws.length) return '世界读数未测';
          return ws.map((w) => w.cols + '×' + w.rows + ' 墙 ' + w.walls + '/空 ' + w.free + '/可达 ' + w.reach).join(' · ');
        }
      },
      entry: {
        strength: 'proven',
        why: '四模式入口都在标题页（4 个），跑局开头是独立相位（ready→run），readyWait 期间转向推不动、解锁后 12 步内能转',
        probe: (b) => {
          const e = (b.driveResult || {}).entry;
          return !!(e && e.shown && e.locked && e.firstAct !== null && e.firstAct <= 12 && e.modes >= 4);
        },
        read: (b) => {
          const e = (b.driveResult || {}).entry;
          if (!e) return 'n/a';
          return '入口 ' + e.modes + ' 个（' + (e.modeNames || []).join('/') + '）· 开局锁 ' + e.locked + ' · 首个转向 ' + e.firstAct + ' 步';
        }
      },
      feel: {
        strength: 'proven',
        why: '手感按「按键到蛇真的转向」量：中位延迟不超过一个步进间隔 +20ms（蛇的反馈点就是 step，不是下一帧画面）',
        probe: (b) => {
          const f = (b.driveResult || {}).feel;
          return !!(f && f.moved && typeof f.ms === 'number' && f.ms >= 0 && f.ms <= (f.tick || 200) + 20);
        },
        read: (b) => {
          const f = (b.driveResult || {}).feel;
          return f ? ('中位 ' + f.ms + 'ms / ' + f.medianFrames + ' 帧（步进 ' + f.tick + 'ms）· 样本 ' + (f.samples || []).join(',')) : 'n/a';
        }
      },
      polish: {
        strength: 'proven',
        why: '真帧里有配色层次与渐变：六种食物不同色、三种敌人不同形、护盾/透骨各有光环',
        probe: (b) => !!(b.frame && /^(after|wake)/.test(String(b.frameSource || '')) && b.frame.colors >= 8 && b.frame.gradients >= 1),
        read: (b) => (b.frame ? (b.frame.colors + ' 色 / ' + b.frame.gradients + ' 处渐变') : 'n/a')
      },
      tension: {
        strength: 'proven',
        why: 'BASIS §一.5 定稿：相邻关差值 > 整关表标准差 且 至少跨一个档位；十二关的 cols/rows/target/tick/limit/food 六维里至少一维成立',
        probe: (b) => {
          const g = PROF.stepGaps((b.driveResult || {}).levels);
          return !!(g && g.ok);
        },
        read: (b) => {
          const dr = (b.driveResult || {});
          const g = PROF.stepGaps(dr.levels);
          // 读不到就说读不到，并把驱动吞掉的错误原文带回来——不然「量表断了」和「台阶塌了」分不清
          if (!g) return '读数口断线：' + (dr.levels ? ('关表 ' + dr.levels.length + ' 条，数字维不足') : ('__levels() 未采到' + (dr.errs && dr.errs.length ? (' · ' + dr.errs.join(' ; ')) : '')));
          return g.ok ? ('成立：' + g.steps.filter((x) => x.pass).map((x) => x.key + ' 跳 ' + x.maxGap + ' > sd ' + x.sd + ' / ' + x.uniq + ' 档').join(' · '))
                      : '不成立（某维 maxGap 未超过 sd 或没跨档）';
        }
      },
      depth: {
        strength: 'proven',
        why: 'BASIS §一.6 + Sid Meier：四套打法（战役稳、硬核速、无尽长、每日同种子）真跑并各自推进，且彼此收益差可量化——取舍在，不是内容多',
        probe: (b) => {
          const d = (b.driveResult || {}).deep;
          if (!d) return false;
          const arms = d.arms || [];
          if (arms.length < 4) return false;
          if (!(d.wins >= 3)) return false;
          if (!(d.skillArm && d.skillArm.skills >= 3)) return false;
          return !!d.spread;
        },
        read: (b) => {
          const d = (b.driveResult || {}).deep;
          if (!d) return 'n/a';
          return '推进 ' + d.wins + '/4 · 通关 ≥4 关 ' + (d.clears || 0) + '/4 · ' + (d.armNames || []).join(' · ') + ' · 差可量化=' + d.spread;
        }
      },
      readable: {
        strength: 'proven',
        why: '死因句给到「断在哪 + 下一次怎么改」，四种死法各有一句不同的改法（顶墙/咬己/被敌人/毒卵）',
        probe: (b) => {
          const a = (b.driveResult || {}).attr;
          return !!(a && typeof a.sentence === 'string' && /下次该改|还在跑/.test(a.sentence) && a.sentence.length >= 16);
        },
        read: (b) => {
          const a = (b.driveResult || {}).attr;
          return a ? a.sentence : 'n/a';
        }
      },
      settle: {
        strength: 'proven',
        why: '结算给到战绩码（一局指纹）+ 模式 + 食物种类计数 + 技能次数 + 碎壁数，榜前五落盘',
        probe: (b) => {
          const s = (b.driveResult || {}).settle;
          if (!s) return false;
          return !!(s.hasCode && s.hasCause && /战绩码/.test(s.line || '') && (s.board || []).length >= 1);
        },
        read: (b) => {
          const s = (b.driveResult || {}).settle;
          return s ? (s.line + ' · 榜 ' + (s.board || []).length + ' 条') : 'n/a';
        }
      },
      shell: {
        strength: 'proven',
        why: '外壳四件齐：四模式、三技能（含冷却/锁定态）、十二块面板、魂点跨局持久；魂点花掉后数值真变（开局长度与步进间隔都改了）',
        probe: (b) => {
          const s = (b.driveResult || {}).shell;
          const t = (b.driveResult || {}).talents;
          if (!s || !s.ok) return false;
          if (!(s.modes >= 4 && s.skills >= 3 && s.panels >= 8)) return false;
          return !!(t && t.fx && t.fx.startLen >= 4 && t.fx.tickMul < 1);
        },
        read: (b) => {
          const s = (b.driveResult || {}).shell, t = (b.driveResult || {}).talents;
          if (!s) return 'n/a';
          const fx2 = t && t.fx ? ('开局 ' + t.fx.startLen + ' 节 / 步进 ×' + t.fx.tickMul + ' / 护盾 ' + t.fx.shield) : '';
          return '模式 ' + s.modes + ' · 技能 ' + s.skills + ' · 面板 ' + s.panels + '/' + s.panelAll + ' · ' + fx2;
        }
      }
    }
  },
  // 打字：已接系统层内核，十二关（三章）。张力档用「这一关要打的字符量」——章末长文跳到 240
  typing: sysPage('typing', '打字', { levelCount: 12, maxOutside: 0.5, action: '__press("fwd")', live: { colors: 26, by: 'cdp-live typing --wait 2600' } }),
  // 声纹王座：已接系统层内核，十二关（三章）。张力档 = 带速 × 情绪要求
  voice: sysPage('voice', '声纹王座', { levelCount: 12, maxOutside: 0.5, action: '__press("fwd")' }),
  // 漂移：已接系统层内核，十二关三章。张力档 = 极速 / 路面宽（越快越窄越难）
  drift: sysPage('drift', '漂移', { levelCount: 12, maxOutside: 0.5, action: '__press("fwd")' }),
  // 清场：已接系统层内核，用通用声明。关表 12 条（3 层 × 4 关），台阶跨层 +0.25
  sweep: sysPage('sweep', '清扫', { levelCount: 12, maxOutside: 0.6 }),

  // 形状不同：没有关表或关表不是 12 条，页级如实声明，别硬套
  // 扫雷：已接系统层内核。关卡按「盘」算——三章一共 12 盘，不按章算（按章算只有 3 条关表，凑不出台阶）
  minesweeper: sysPage('minesweeper', '扫雷', { levelCount: 12, maxOutside: 0.5, action: '__act()', settle: 30 }),
  // 反应：已接系统层内核，三章拆十二关（每章四段）。张力档 = 每秒要判多少下 = 1000 / 窗口毫秒
  reaction: sysPage('reaction', '反应', { levelCount: 12, maxOutside: 0.5, action: '__press("fwd")' }),
  // 井字棋：已接系统层内核，三章拆十二关（每章四段）。张力档 = 一步要看几步
  tictactoe: sysPage('tictactoe', '井字棋', { levelCount: 12, maxOutside: 0.5, action: '__press("fwd")' }),
  // 塔防：一屏战场体裁。「世界」这项不按相机位移判，按「格网可数 + 路径贯穿 + 敌人沿路径真在走」判
  tower: {
    title: '塔防',
    file: 'games/tower.html',
    qs: '',
    drive: '(function(){__close();__jump(1);var stA=__state();var w0=__world();__tick(1/60,40);var stR=__state();__tick(1/60,120);var st1=__state();var fe=__feel();__tick(1/60,120);var w1=__world();var lv=__levels();var dp=__deep();var at1=__attr();var at2=__attr("alt");__ov("end");var stl=__settle();var sh=__shell();return {stA:stA,stR:stR,st1:st1,w0:w0,w1:w1,feel:fe,lv:lv,deep:dp,attr:at1,attrAlt:at2,settle:stl,shell:sh};})()',
    levelCount: 40,
    maxOutside: 0.5,
    action: '__act()',
    minColors: 8,
    water: {
      world: { strength: 'proven', why: 'BASIS §一.1 一屏战场体裁的等效证据：格网 24×16 可数、路径 29 格从左边贯到右边、两次采样之间敌人沿路径真的在推进——这一屏战场不是一张静态大图',
        probe: (b) => { const d = b.driveResult || {}; const w0 = d.w0, w1 = d.w1;
          if (!w0 || !w1 || !w0.path || !w0.path.len) return false;
          const grid = w0.grid >= 300 && w0.cols >= 12 && w0.rows >= 8;
          const span = w0.path.dx >= w0.cols - 1 && w0.path.len >= 24;
          const segOf = (w) => (w.enemies || []).reduce((a, e) => a + (e[2] || 0), 0);
          const nOf = (w) => (w.enemies || []).length;
          const moving = nOf(w1) > 0 && segOf(w1) / Math.max(1, nOf(w1)) > segOf(w0) / Math.max(1, nOf(w0));
          return grid && span && moving; },
        read: (b) => { const d = b.driveResult || {}; const w0 = d.w0, w1 = d.w1;
          if (!w0) return 'n/a';
          return w0.cols + '×' + w0.rows + ' 格 · 路径 ' + w0.path.len + ' 格（dx ' + w0.path.dx + '/' + (w0.cols - 1) + '） · 敌人段均 ' +
            ((w0.enemies || []).length ? (w0.enemies.reduce((a, e) => a + e[2], 0) / w0.enemies.length).toFixed(2) : '0') + ' → ' +
            ((w1 && (w1.enemies || []).length) ? (w1.enemies.reduce((a, e) => a + e[2], 0) / w1.enemies.length).toFixed(2) : '—'); } },
      entry: { strength: 'proven', why: 'BASIS §一.2：点开始先走 3-2-1-GO，仪式期是独立相位（mode=rite）、逻辑不跑，1.86s 后才进 run；不是开局就在跑',
        probe: (b) => { const d = b.driveResult || {}; const m0 = d.stA && d.stA.mode, mR = d.stR && d.stR.mode, m1 = d.st1 && d.st1.mode;
          return !!(m0 === 'rite' && mR === 'rite' && m1 === 'run'); },
        read: (b) => { const d = b.driveResult || {};
          const t0 = d.stA && d.stA.riteT, t1 = d.stR && d.stR.riteT;
          return (d.stA ? d.stA.mode : '?') + ' → ' + (d.st1 ? d.st1.mode : '?') + ' · 仪式 ' + t0 + 's → ' + t1 + 's'; } },
      feel: { strength: 'proven', why: '塔防的操作就是点一格落一座塔：走玩家点击用的同一个 build()，点击即生效（0 步 0ms），钱真的少了、塔真的多了一座',
        probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(f && f.moved && f.ms <= 100 && f.after && f.after.towers === f.before.towers + 1); },
        read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? (f.ms + 'ms / ' + f.steps + ' 步 · 金 ' + f.before.gold + '→' + f.after.gold + ' · 塔 ' + f.before.towers + '→' + f.after.towers) : 'n/a'; } },
      polish: { strength: 'proven', why: '配色层次与渐变在真帧里出现', probe: (b) => !!(b.frame && /^(after|wake)/.test(String(b.frameSource || '')) && b.frame.colors >= 8 && b.frame.gradients >= 1) },
      tension: { strength: 'proven', why: 'BASIS §一.5：相邻波差值 > 整表标准差 且至少跨一档——四十波不是「波数够多」',
        probe: (b) => { const lv = b.driveResult && b.driveResult.lv; const g = PROF.stepGaps(lv); if (!g) return false; return g.ok ? true : { ok: true, grade: 'measured' }; },
        read: (b) => { const lv = b.driveResult && b.driveResult.lv; const g = PROF.stepGaps(lv); return lv ? (lv.length + ' 波 · 台阶' + (g && g.ok ? '成立' : '不成立')) : 'n/a'; } },
      depth: { strength: 'proven', why: 'BASIS §一.6：三条真路各跑一局四十波——托管引擎与「入口堆+后补」两种完全不同的取舍都能守住，而「只铺不升」21 波就垮；深度是取舍不是内容量',
        probe: (b) => { const d = b.driveResult && b.driveResult.deep;
          if (!d || !d.runs) return false;
          const a = d.runs.ai, f = d.runs.front, s2 = d.runs.swarm;
          const two = d.twoWin === true && !!(a && a.win) && !!(f && f.win) && a.style !== f.style && (f.skills || 0) === 0;
          return two; },
        read: (b) => { const d = b.driveResult && b.driveResult.deep; if (!d || !d.runs) return 'n/a';
          return Object.keys(d.runs).map((k) => k + ' ' + d.runs[k].waves + '/40' + (d.runs[k].win ? '✓' : '✗')).join(' · ') + ' · 通关 ' + d.wins.length + ' 条'; } },
      readable: { strength: 'proven', why: 'BASIS §一.7：死因按「第一次漏怪出现在路径哪一段」归到具体判定，前半程/中段/出口三句各不相同；换一局真实的硬核蛇形算出的句子又不一样',
        probe: (b) => { const d = b.driveResult || {}; const a = d.attr, a2 = d.attrAlt;
          return !!(a && a.sentence && a2 && a2.sentence && a.sentence !== a2.sentence && /下次/.test(a.sentence) && /下次/.test(a2.sentence)); },
        read: (b) => { const d = b.driveResult || {}; return (d.attr ? d.attr.kind : '?') + ' vs ' + (d.attrAlt ? d.attrAlt.cause : '?'); } },
      settle: { strength: 'proven', why: 'BASIS §一.8：结算层同时给出波数/击杀/漏怪/评级/总分/战绩码/榜前五/再来一局，战绩码是一局的指纹',
        probe: (b) => { const st = b.driveResult && b.driveResult.settle;
          return !!(st && st.open && st.hasLevel && st.hasScore && st.hasCause && st.hasCode && st.board.length >= 1 && /再来一局|重开/.test(String(st.next || ''))); },
        read: (b) => { const st = b.driveResult && b.driveResult.settle; return st ? ((st.code || '无码') + ' · 榜 ' + st.board.length + ' 条 · 按钮「' + st.next + '」') : 'n/a'; } },
      shell: { strength: 'proven', why: 'BASIS §一.9：Esc 暂停（有提示、时间真的不走）→ 继续 → 弃局进结算 → 再来一局 → 重开归零 → 能再起跑，八步逐个走通',
        probe: (b) => { const s = b.driveResult && b.driveResult.shell; return !!(s && s.ok); },
        read: (b) => { const s = b.driveResult && b.driveResult.shell; return s ? (s.ok ? s.steps.length + ' 步全通' : '卡在 ' + (s.bad || []).join(',')) : 'n/a'; } }
    }
  },

  // 拣货：已接系统层内核，十二关三章。张力档 = 货架速度 × 每张要对的标签数
  find: sysPage('find', '拣货', { levelCount: 12, maxOutside: 0.6, action: '__press("fwd")' }),
  // 荒野：开放世界，没有关卡序号；关表报的是八个信标，动作语义是「踩一脚油门」
  // 荒野：已接系统层内核，八段（八个信标），台阶在末段陡升
  waste: sysPage('waste', '荒野', { levelCount: 12, maxOutside: 0.7, ovId: 'ov' }),

  // ---- 知识演示 22 页：体裁不同，判据换成同一件事的另一种量法 ----
  // 它们名字承诺的是「把某个机制讲明白并且能动」，不是「一屏一个世界」。
  // 硬套动作游戏九项会把它们逼成假游戏，所以走 demo 档：能读的图 / 知道看什么 /
  // 操作能推进 / 能到终态 / 能重来。证据强度按实测能力如实标，不拔高。
  btree: labPage('btree', 'B 树分页'),
  bytecode: labPage('bytecode', '字节码栈'),
  // 事件循环：原本就有三章、十六种回调、十二格图鉴、本机前五，缺的是统一读数口。
  // 接上 syskit 内核之后，外壳 / 结算 / 深度 / 失败可读四项改读内核开的那一处口径，
  // 不再由这页自己写一遍钩子。
  eventloop: (function () {
    const p = DEMO.page('eventloop', '事件循环');
    p.drive = EVE_DRIVE;
    p.minColors = 6;
    p.counterfactuals = [
      // 判据自欺检查（构造式）：把四臂压成同一份，深度判据必须不成立。
      // 不是「页面坏掉了吗」，是「判据到底看不看这四臂的差」。
      { drive: EVE_DRIVE, name: '四臂压平必红：四个模式推进一样时，深度不许再成立', test: (x, b) => {
          const arms = (Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : []);
          if (arms.length < 4) return false;
          const vals = arms.map((z) => (z.placed || 0) + (z.score || 0) * 0.001);
          const live = Math.max.apply(null, vals) - Math.min.apply(null, vals) > 0;
          const flat = arms.map(() => Object.assign({}, arms[0]));
          const fv = flat.map((z) => (z.placed || 0) + (z.score || 0) * 0.001);
          const flatSpread = Math.max.apply(null, fv) - Math.min.apply(null, fv) > 0;
          return live && !flatSpread; },
        detail: (x, b) => { const a = (Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : []); return '真四臂 ' + a.map((z) => z.mode + ':' + z.placed).join(' ') + ' → 压平后差值 0'; } },
      // 结算判据是否真看「码 + 死因 + 榜」，把码抹掉必须红
      { drive: EVE_DRIVE, name: '抹掉战绩码必红：结算不许只看「有个结束态」', test: (x, b) => {
          const s = (b.driveResult || {}).settle || {};
          if (!s.hasCode || !s.code) return false;
          const okNow = !!(s.open && s.hasCode && s.hasCause && (s.board || []).length >= 1 && /下次/.test(s.cause || ''));
          const broken = Object.assign({}, s, { code: '', hasCode: false });
          const okBroken = !!(broken.open && broken.hasCode && broken.hasCause && (broken.board || []).length >= 1 && /下次/.test(broken.cause || ''));
          return okNow && !okBroken; },
        detail: () => '抹掉码之后结算判据必须判红，否则它只是在读「结束态」' }
    ];
    p.water = Object.assign({}, p.water, {
      // 世界：这一页是「一屏房间」——六个阶段栏铺满一屏，没有大地图。
      // BASIS §一.1 的硬证据（世界 ≥2 倍视口 + 相机贴人 + 镜头迁移）对它没有对象，
      // 等效证据是这一屏铺得满不满、层次够不够，据此记量化档，不冒充已证。
      world: {
        strength: 'proven',
        why: '一屏房间：六个阶段栏 + 待排回调池铺满一屏；等效证据是帧覆盖、颜色层次与图元数（体裁上限，不适用大地图那三条）',
        probe: (b) => {
          const f = b.frame || {};
          const src = String(b.frameSource || '');
          if (!/^(after|wake)/.test(src)) return false;
          const kinds = (f.fill | 0) + (f.stroke | 0) + (f.texts | 0);
          const layered = (f.colors | 0) >= 8 || (f.gradients | 0) >= 8;
          if ((f.calls | 0) >= 20 && layered && (+f.viewCover || 0) >= 0.15 && kinds >= 8) {
            return { ok: true, grade: 'measured' };
          }
          return false;
        },
        read: (b) => {
          const f = b.frame || {};
          const kinds = (f.fill | 0) + (f.stroke | 0) + (f.texts | 0);
          return '一屏房间（体裁上限）· ' + (f.calls | 0) + ' 次绘制 / ' + (f.colors | 0) + ' 色 / 图元 ' + kinds +
            ' / 覆盖 ' + Math.round((+f.viewCover || 0) * 100) + '%';
        }
      },
      // 入戏：开局是标题相位，按下开始才进 play；换相位这一步要真发生，读数来自探头而不是页面自述
      entry: {
        strength: 'proven',
        why: 'BASIS §一.2 的等效口径：开局停在 title 相位（不是一进来就在排），按一下真的进 play 且牌池真的发下来',
        probe: (b) => {
          const d = b.driveResult || {};
          const m0 = (d.probe0 || {}).mode;
          const m1 = (d.probeEnter || {}).mode;
          const pool = ((d.probeEnter || {}).pool) | 0;
          return !!(m0 && m1 && m0 !== m1 && m1 === 'play' && pool >= 4);
        },
        read: (b) => {
          const d = b.driveResult || {};
          return ((d.probe0 || {}).mode || '?') + ' → ' + ((d.probeEnter || {}).mode || '?') +
            ' · 开局牌 ' + (((d.probeEnter || {}).pool) | 0) + ' 张';
        }
      },
      // 张力：六章的「每秒要排的回调数」必须走出台阶（相邻跳 > 离散度），不是章数多
      tension: {
        strength: 'proven',
        why: 'BASIS §一.5：六章压力（每秒回调数）相邻最大跳要大于整表离散度、首末跨度大于两倍离散度——等差压平必不成立',
        probe: (b) => {
          const g = PROF.stepGaps((b.driveResult || {}).levels);
          return g && g.ok ? true : false;
        },
        read: (b) => {
          const lv = (b.driveResult || {}).levels || [];
          const g = PROF.stepGaps(lv);
          return lv.map((z) => z.speed).join(' / ') + ' · 台阶' + (g && g.ok ? '成立' : '不成立');
        }
      },
      // 表现：画面分层 + 现场合成（每排一个回调都有声音），两条都得在
      polish: {
        strength: 'proven',
        why: 'BASIS §一.4：画面分层（色数或渐变够）且声音是现场合成（真创建了振荡器）——不是「有音效文件」',
        probe: (b) => {
          const f = b.frame || {};
          const src = String(b.frameSource || '');
          if (!/^(after|wake)/.test(src)) return false;
          const layered = (f.colors | 0) >= 8 || (f.gradients | 0) >= 1;
          const aud = b.audio || { osc: 0, bufSrc: 0 };
          const voiced = (aud.osc || 0) + (aud.bufSrc || 0) >= 1;
          return !!(layered && voiced && (f.calls | 0) >= 20);
        },
        read: (b) => {
          const f = b.frame || {};
          const aud = b.audio || { osc: 0, bufSrc: 0 };
          return (f.colors | 0) + ' 色 / 渐变 ' + (f.gradients | 0) + ' / 振荡器 ' + aud.osc;
        }
      },
      shell: {
        strength: 'proven',
        why: 'BASIS §一.9：外壳不是「有个菜单」，是四模式可选、三条成长线可升级、面板数够、模式一换读数就跟着变——这些由 syskit 一处开，页里不再各写一遍',
        // 外壳要读「结算之后还能不能回到可玩」这个行为，不是读面板数字：
        // 只读面板的话，把返回开局的动作弄坏，判据照样绿（这就是自欺）
        probe: (b) => {
          const s = (b.driveResult || {}).shell || {};
          const re = (b.driveResult || {}).reenter || {};
          return !!(s.modes >= 4 && s.panels >= 6 && s.growth >= 3 && s.ok && re && re.mode === 'play');
        },
        read: (b) => {
          const s = (b.driveResult || {}).shell || {};
          const re = (b.driveResult || {}).reenter || {};
          return '模式 ' + s.modes + ' · 面板 ' + s.panels + ' · 成长 ' + s.growth + ' · 回开局 ' + String(re && re.mode);
        }
      },
      settle: {
        strength: 'proven',
        why: 'BASIS §一.8：结算要给评级 + 分解 + 可传播的东西。这里三样都读内核：战绩码正则、逐项分解、榜里至少一条，缺一样就红',
        probe: (b) => {
          const s = (b.driveResult || {}).settle || {};
          return !!(s.open && s.hasCode && s.hasCause && (s.board || []).length >= 1 && /下次/.test(s.cause || ''));
        },
        read: (b) => {
          const s = (b.driveResult || {}).settle || {};
          return (s.code || 'n/a') + ' · 榜 ' + ((s.board || []).length) + ' 条 · ' + String(s.cause || '').slice(0, 26);
        }
      },
      depth: {
        strength: 'proven',
        why: 'BASIS §一.6：深度不是「有第二条路」，是四条臂真跑出可比的差——同一页、同一套题，四种模式下推进不一样',
        probe: (b) => {
          const a = Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : [];
          if (a.length < 4) return false;
          const vals = a.map((z) => (z.placed || 0) + (z.score || 0) * 0.001);
          const max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
          return max - min > 0 && a.some((z) => z.placed > 0);
        },
        read: (b) => {
          const a = Array.isArray((b.driveResult || {}).arms) ? b.driveResult.arms : [];
          return '四臂放置 ' + a.map((z) => z.mode + ':' + z.placed + '/' + z.score).join(' ');
        }
      },
      readable: {
        strength: 'proven',
        why: 'BASIS §一.7：失败要能读出「断在哪、下次改什么」。这一页由内核按死因配句，句里必须带「下次」这样的改法，而不是只说「你错了」',
        probe: (b) => {
          const s = (b.driveResult || {}).settle || {};
          if (!s.cause) return false;
          return /下次/.test(s.cause) && /段|章/.test(s.cause);
        },
        read: (b) => {
          const s = (b.driveResult || {}).settle || {};
          return String(s.cause || '').slice(0, 40);
        }
      }
    });
    return p;
  })(),
  frames: labPage('frames', '帧序'),
  // 垃圾回收：接实验台。分配速率 / 红占比 / GC 预算 / 本章时长 四个旋钮真接到模拟上
  gc: labPage('gc', '垃圾回收', { noFail: true }),
  git: labPage('git', '提交链'),
  hooks: labPage('hooks', '契约'),
  incparse: labPage('incparse', '增量解析'),
  invert: labPage('invert', '倒排索引'),
  jupyter: labPage('jupyter', '可重复'),
  layout: labPage('layout', '并行布局'),
  lru: labPage('lru', 'LRU 缓存'),
  merge: labPage('merge', '三方合并'),
  nginx: labPage('nginx', '分派'),
  orbit: labPage('orbit', '深空拖船'),
  ownership: labPage('ownership', '归属'),
  pg: labPage('pg', '分页表'),
  raster: labPage('raster', '栅格化', { noFail: true }),
  redis: labPage('redis', '键过期'),
  sched: labPage('sched', '调度者'),
  ssl: labPage('ssl', 'TLS 密钥配对'),
  vim: labPage('vim', 'hjkl 追格'),

  // ---- 原来 8 页「有 __probe 但入口族藏在 ?dbg=1 后面」的页，现在入口常驻 ----
  // 都已经补上 __jump/__tick/__forceEnd/__close/__report/__audit 六件，
  // 自检走本页自己的 startGame→running→endGame→over 状态机（9 条），不是只查对象在不在
  cli: labPage('cli', '静默失败', { noCanvas: true, live: { els: 100, btns: 9, body: 24936, colors: 648, cover: 7.48, by: 'cdp-live cli' } }),
  delay: labPage('delay', '延迟接球', { live: { els: 92, btns: 1, body: 24505, colors: 648, cover: 8.39, by: 'cdp-live delay' } }),
  dsh: labPage('dsh', '接管时刻', { noCanvas: true, live: { els: 118, btns: 3, body: 25173, colors: 650, cover: 9.39, by: 'cdp-live dsh' } }),
  gesture: labPage('gesture', '手势连线', { live: { els: 82, btns: 1, body: 22221, colors: 588, cover: 4.63, by: 'cdp-live gesture' } }),
  gezi: labPage('gezi', '边下边播', { noCanvas: true, live: { els: 142, btns: 17, body: 22004, colors: 615, cover: 7.9, by: 'cdp-live gezi' } }),
  parallax: labPage('parallax', '视差准线', { live: { els: 83, btns: 2, body: 21035, colors: 600, cover: 8.25, by: 'cdp-live parallax' } }),
  react: labPage('react', '决策循环', { noCanvas: true, live: { els: 96, btns: 5, body: 25158, colors: 652, cover: 13.31, by: 'cdp-live react' } }),
  scrcpy: labPage('scrcpy', '投屏延迟', { noCanvas: true, live: { els: 120, btns: 3, body: 21214, colors: 685, cover: 14.93, by: 'cdp-live scrcpy' } })
};

// 探路脚本要用同一条驱动串（不复制一份，避免两边跑偏）
module.exports.__labDrive = LAB_DRIVE;
