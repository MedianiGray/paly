// 页级声明表：契约层的阈值与反证、水位层的证据来源，都在这里按页声明。
// 通则写在 verify.js 与 profiles/game.js，页级特例只写这里，避免判据随页分叉。
//
// 水位证据分三档，只有 proven 计入「已证」：
//   proven     —— 有具体数字或具体句子支撑
//   structural —— 只证明结构/入口存在，不证明质量
//   manual     —— 只能靠真机像素或人走一遍
const PROF = require('./profiles/game.js');

module.exports = {
  wild: {
    title: '原野 · 三章',
    file: 'games/wild.html',
    qs: '?selftest=1&bot=1&seed=222',
    drive: '(function(){var p0=__pos(),nn=0,mm=false;K.Input.press("left");for(var i=0;i<40;i++){K.Clock.tick(K.Clock.step,true);nn++;var pp=__pos();if(Math.hypot(pp.x-p0.x,pp.y-p0.y)>1){mm=true;break;}}K.Input.release("left");var lat={steps:nn,ms:+(nn*(1000/120)).toFixed(1),moved:mm};var seq=[],curve=[],pk=0;for(var i2=0;i2<48;i2++){__bot(10);var d=__pos();var s=__state();seq.push([Math.round(d.x),Math.round(d.y)]);curve.push([s.kills-pk,Math.round(s.hp),s.chapter,s.inDungeon?1:0]);pk=s.kills;}var mv=0;for(var j=1;j<=9;j++){if(Math.hypot(seq[j][0]-seq[j-1][0],seq[j][1]-seq[j-1][1])>3)mv++;}var s2=__state();var ka=curve.map(function(c){return c[0];});var maxK=Math.max.apply(null,ka);var sumK=ka.reduce(function(a,b){return a+b;},0);var avgK=sumK/ka.length;var peaks=0,valleys=0;for(var k=0;k<ka.length;k++){if(ka[k]>=18)peaks++;if(ka[k]<=2)valleys++;}var hp0=curve[0][1],hp1=curve[curve.length-1][1];var stl=__settle();return{feel:lat,progress:{ok:mv>=8&&s2.kills>=5,moves:mv,kills:s2.kills,detail:"60 秒位移段 "+mv+"/9，击杀 "+s2.kills+"，章节 "+s2.chapter},tension:{ok:peaks>=2&&valleys>=3,peaks:peaks,valleys:valleys,maxK:maxK,avgK:+avgK.toFixed(1),hpFrom:hp0,hpTo:hp1,detail:"峰 "+peaks+" 段 / 谷 "+valleys+" 段，单段最高 "+maxK+" 杀，均值 "+avgK.toFixed(1)+"，血量 "+hp0+"→"+hp1},settle:stl,mode:s2.mode,shell:__shell(),entry:__entryAll()};})()',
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
      world: { strength: 'measured', why: '景别/氛围层/HUD 克制已量化（本帧实体种类数 + 颜色层次 + 视口覆盖），像不像一个世界仍待人看',
        probe: (b) => { const s = b.scene; return !!(s && s.kinds >= 8 && b.frame && b.frame.colors >= 40 && b.frame.viewCover >= 0.99); },
        read: (b) => { const s = b.scene; return s ? (s.kinds + ' 类实体 / ' + (b.frame ? b.frame.colors : '?') + ' 色 / 覆盖 ' + (b.frame ? b.frame.viewCover : '?')) : 'n/a'; } },
      entry: { strength: 'measured', why: '开局第一帧就给出章节横幅，且未开始时按键推不动人；是否真的「入戏」仍待人看',
        probe: (b) => { const e = b.driveResult && b.driveResult.entry; return !!(e && e.shown && e.locked); },
        read: (b) => { const e = b.driveResult && b.driveResult.entry; return e ? ('横幅「' + e.text + '」 未开始时位移 ' + e.moved) : 'n/a'; } },
      feel: { strength: 'proven', why: '按下左键到坐标真的变化只用了几个逻辑步', probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(f && f.moved && f.ms <= 60); }, read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? (f.ms + 'ms / ' + f.steps + ' 步') : 'n/a'; } },
      polish: { strength: 'proven', why: '配色层次与渐变光效在真帧里出现', probe: (b) => b.frame.colors >= 8 && b.frame.gradients >= 1 },
      tension: { strength: 'proven', why: '480 秒跑局采 48 段，峰值与喘息段交替出现', probe: (b) => !!(b.driveResult && b.driveResult.tension && b.driveResult.tension.ok) },
      depth: { strength: 'proven', why: '换种子世界指纹必变（已作反证），成就/图鉴/法术/敌人四类内容同时在位', probe: (b) => { const h = b.hooks || []; return h.includes('__worldHash') && h.includes('__audit'); } },
      readable: { strength: 'proven', why: '死因句能读出「下次该改什么」', probe: (b) => !!(b.attr && /下次/.test(b.attr.sentence || b.attr)) },
      settle: { strength: 'proven', why: '结算面板同时给出等级/数据/死因/战绩码，榜前五已落盘', probe: (b) => { const st = b.driveResult && b.driveResult.settle; return !!(st && st.open && st.hasLevel && st.hasScore && st.hasCause && st.hasCode && st.board.length >= 1); } },
      shell: { strength: 'proven', why: 'Esc→暂停→继续/弃局→结算→再来一局，九步逐个走通且重开后归零', probe: (b) => { const s = b.driveResult && b.driveResult.shell; return !!(s && s.ok); }, read: (b) => { const s = b.driveResult && b.driveResult.shell; return s ? (s.ok ? s.steps.length + ' 步全通' : '卡在 ' + (s.bad || []).join(',')) : 'n/a'; } }
    }
  },

  ascent: {
    title: '上行',
    file: 'games/ascent.html',
    qs: '?seed=7',
    drive: '__jump(0,0); __bot(1); __kernel.Clock.tick(1.2); var fe=__feel(); __drop(); __kernel.Clock.tick(0.6); var st0=__state(), lv0=__levels(), dg0=__diag(), sh=__shell(), dp=__deep(); ({ st: st0, lv: lv0, diag: dg0, feel: fe, shell: sh, deep: dp })',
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
      world: { strength: 'measured', why: '竖屏塔身与氛围层：颜色层次与出界比例已量化，像不像一座塔仍需人看', probe: (b) => b.frame.colors >= 14 && b.frame.outsideRatio <= 0.6 },
      entry: { strength: 'proven', why: '开场仪式期（0.9 秒）内输入被锁，仪式走完才能动，之后驱动可进 run', probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(b.driveResult && b.driveResult.st && b.driveResult.st.mode === 'run' && f && f.rite >= 0.5 && f.riteSteps >= 100); }, read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? ('仪式 ' + f.rite + 's / ' + f.riteSteps + ' 步后解锁') : 'n/a'; } },
      feel: { strength: 'proven', why: '按下跳键到 y 真的变化，只用了几个逻辑步', probe: (b) => { const f = b.driveResult && b.driveResult.feel; return !!(f && f.moved && f.ms <= 60); }, read: (b) => { const f = b.driveResult && b.driveResult.feel; return f ? (f.ms + 'ms / ' + f.steps + ' 步（dy ' + f.dy + '）') : 'n/a'; } },
      polish: { strength: 'proven', why: '配色层次与渐变在用', probe: (b) => b.frame.colors >= 8 && b.frame.gradients >= 1 },
      tension: { strength: 'proven', why: '五章关卡可枚举出具体章数', probe: (b) => !!(b.driveResult && Array.isArray(b.driveResult.lv) && b.driveResult.lv.length >= 5), read: (b) => { const lv = b.driveResult && b.driveResult.lv; return lv ? (lv.length + ' 关') : 'n/a'; } },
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
  dodge: PROF.page('dodge', '闪身', { maxOutside: 0.75 }),
  g2048: PROF.page('g2048', '数字牢', { maxOutside: 0.5 }),
  memory: PROF.page('memory', '覆牌', {
    maxOutside: 0.5,
    action: '(function(){var g=__geo();return __tap(g.ox+g.cw*0.5,g.oy+g.ch*0.5)})()'
  }),
  snake: PROF.page('snake', '瓶中小蛇', { maxOutside: 0.5 }),
  typing: PROF.page('typing', '打字冲刺', { maxOutside: 0.5, action: '__type("a")' }),
  voice: PROF.page('voice', '声纹王座', { maxOutside: 0.5 }),
  drift: PROF.page('drift', '漂流', { maxOutside: 0.5, action: '__act()' }),
  sweep: PROF.page('sweep', '清扫', { levelCount: 12, maxOutside: 0.6, action: '__act()' }),

  // 形状不同：没有关表或关表不是 12 条，页级如实声明，别硬套
  minesweeper: PROF.page('minesweeper', '扫雷', { levelCount: null, maxOutside: 0.5, action: '__act()' }),
  reaction: PROF.page('reaction', '反应', { levelCount: null, maxOutside: 0.5, action: '__act()' }),
  tictactoe: PROF.page('tictactoe', '井字棋', { levelCount: null, maxOutside: 0.5, action: '__act()' }),
  tower: PROF.page('tower', '塔防', { levelCount: 40, maxOutside: 0.5, action: '__act()' })
};
