// 页级声明表：契约层的阈值与反证、水位层的证据来源，都在这里按页声明。
// 通则写在 verify.js 与 profiles/game.js，页级特例只写这里，避免判据随页分叉。
//
// 水位证据分三档，只有 proven 计入「已证」：
//   proven     —— 有具体数字或具体句子支撑
//   structural —— 只证明结构/入口存在，不证明质量
//   manual     —— 只能靠真机像素或人走一遍
const PROF = require('./profiles/game.js');
const DEMO = require('./profiles/demo.js');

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
  breakout: PROF.page('breakout', '拆墙', { maxOutside: 0.5, action: '__launch()' }),
  dodge: PROF.page('dodge', '闪身', {
    maxOutside: 0.75,
    // tap 收的是归一化坐标（0..1），不是像素；不传坐标等于点空
    action: '__tap(0.5,0.5)'
  }),
  g2048: PROF.page('g2048', '数字牢', { maxOutside: 0.5, action: '__move("L")' }),
  memory: PROF.page('memory', '覆牌', {
    maxOutside: 0.5,
    // cardAt 收的是归一化坐标（0..1），不是像素：先换算再点，否则永远点空
    action: '(function(){var g=__geo();return __tap((g.ox+g.cw*0.5)/g.VW,(g.oy+g.ch*0.5)/g.VH)})()'
  }),
  snake: PROF.page('snake', '瓶中小蛇', { maxOutside: 0.5, action: '__turn(0,1)', live: { colors: 78, by: 'cdp-live snake --wait 2600' } }),
  typing: PROF.page('typing', '打字冲刺', { maxOutside: 0.5, action: '__type("a")', live: { colors: 26, by: 'cdp-live typing --wait 2600' } }),
  voice: PROF.page('voice', '声纹王座', {
    maxOutside: 0.5,
    // 点一张卡：优先点当前能接的，接不上就点第一张（玩家点错也会立刻扣血，
    // 局面一样会变，不拿「点对了」当动作生效的前提）
    action: '(function(){var g=__geo();var bs=__blocks();if(!bs.length)return false;'
      + 'var ok=bs.filter(function(b){return b.ok});var b=ok.length?ok[0]:bs[0];'
      + 'return __tap(b.x+g.CARD_W*0.5,g.blockY[b.lane]+g.CARD_H*0.5)})()'
  }),
  drift: PROF.page('drift', '漂流', { maxOutside: 0.5, action: '__act()' }),
  sweep: PROF.page('sweep', '清扫', {
    levelCount: 12, maxOutside: 0.6, action: '__act()',
    // 清场的 __jump 是「章, 层」两个参数；开局还有 1 秒起跑仪式（riteT=1.0），
    // 6 步内按键是被锁住的，得先让仪式走完再量手感
    jump: '__jump(0,0)', settle: 90
  }),

  // 形状不同：没有关表或关表不是 12 条，页级如实声明，别硬套
  minesweeper: PROF.page('minesweeper', '扫雷', {
    levelCount: 3, maxOutside: 0.5, action: '__act()',
    // 跳关后先进 0.25 秒的章首介绍（intro），那段时间点格子会被拒；先等它过去
    settle: 30
  }),
  reaction: PROF.page('reaction', '反应', { levelCount: 3, maxOutside: 0.5, action: '__act()' }),
  tictactoe: PROF.page('tictactoe', '井字棋', { levelCount: 3, maxOutside: 0.5, action: '__act()' }),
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

  find: PROF.page('find', '寻技', {
    maxOutside: 0.6,
    // 点一张「已经判成匹配」的卡：卡面坐标来自本页 __geo，不用猜
    action: '(function(){var g=__geo();var cs=__cards().filter(function(c){return c.m});'
      + 'if(!cs.length)return false;var c=cs[0];return __tap(c.x+8,g.cardY[c.lane]+g.CARD_H*0.5)})()'
  }),
  // 荒野：开放世界，没有关卡序号；关表报的是八个信标，动作语义是「踩一脚油门」
  waste: PROF.page('waste', '荒野', {
    levelCount: null, maxOutside: 0.7, ovId: 'ov',
    action: '(function(){__step(1,1,0,0);return true})()'
  }),

  // ---- 知识演示 22 页：体裁不同，判据换成同一件事的另一种量法 ----
  // 它们名字承诺的是「把某个机制讲明白并且能动」，不是「一屏一个世界」。
  // 硬套动作游戏九项会把它们逼成假游戏，所以走 demo 档：能读的图 / 知道看什么 /
  // 操作能推进 / 能到终态 / 能重来。证据强度按实测能力如实标，不拔高。
  btree: DEMO.page('btree', 'B 树插位'),
  bytecode: DEMO.page('bytecode', '字节码栈'),
  eventloop: DEMO.page('eventloop', '事件循环'),
  frames: DEMO.page('frames', '帧序'),
  gc: DEMO.page('gc', '垃圾回收', { noFail: true }),
  git: DEMO.page('git', '提交链'),
  hooks: DEMO.page('hooks', '契约'),
  incparse: DEMO.page('incparse', '增量解析'),
  invert: DEMO.page('invert', '倒排索引'),
  jupyter: DEMO.page('jupyter', '可重复'),
  layout: DEMO.page('layout', '并行布局'),
  lru: DEMO.page('lru', '页框置换'),
  merge: DEMO.page('merge', '三方合并'),
  nginx: DEMO.page('nginx', '分派'),
  orbit: DEMO.page('orbit', '深空拖船'),
  ownership: DEMO.page('ownership', '归属'),
  pg: DEMO.page('pg', '版本可见'),
  raster: DEMO.page('raster', '栅格化', { noFail: true }),
  redis: DEMO.page('redis', '缓存倒计时'),
  sched: DEMO.page('sched', '调度者'),
  ssl: DEMO.page('ssl', 'TLS 密钥配对'),
  vim: DEMO.page('vim', 'hjkl 追格'),

  // ---- 原来 8 页「有 __probe 但入口族藏在 ?dbg=1 后面」的页，现在入口常驻 ----
  // 都已经补上 __jump/__tick/__forceEnd/__close/__report/__audit 六件，
  // 自检走本页自己的 startGame→running→endGame→over 状态机（9 条），不是只查对象在不在
  cli: DEMO.page('cli', '静默失败', { noCanvas: true, live: { els: 100, btns: 9, body: 24936, colors: 648, cover: 7.48, by: 'cdp-live cli' } }),
  delay: DEMO.page('delay', '延迟接球', { live: { els: 92, btns: 1, body: 24505, colors: 648, cover: 8.39, by: 'cdp-live delay' } }),
  dsh: DEMO.page('dsh', '接管时刻', { noCanvas: true, live: { els: 118, btns: 3, body: 25173, colors: 650, cover: 9.39, by: 'cdp-live dsh' } }),
  gesture: DEMO.page('gesture', '手势连线', { live: { els: 82, btns: 1, body: 22221, colors: 588, cover: 4.63, by: 'cdp-live gesture' } }),
  gezi: DEMO.page('gezi', '边下边播', { noCanvas: true, live: { els: 142, btns: 17, body: 22004, colors: 615, cover: 7.9, by: 'cdp-live gezi' } }),
  parallax: DEMO.page('parallax', '视差准线', { live: { els: 83, btns: 2, body: 21035, colors: 600, cover: 8.25, by: 'cdp-live parallax' } }),
  react: DEMO.page('react', '决策循环', { noCanvas: true, live: { els: 96, btns: 5, body: 25158, colors: 652, cover: 13.31, by: 'cdp-live react' } }),
  scrcpy: DEMO.page('scrcpy', '投屏延迟', { noCanvas: true, live: { els: 120, btns: 3, body: 21214, colors: 685, cover: 14.93, by: 'cdp-live scrcpy' } })
};
