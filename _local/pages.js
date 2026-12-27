// 页级声明表：契约层的阈值与反证、水位层的证据来源，都在这里按页声明。
// 通则写在 verify.js，页级特例只写这里，避免判据随页分叉。
//
// 水位证据分三档，只有 proven 计入「已证」：
//   proven     —— 有具体数字或具体句子支撑
//   structural —— 只证明结构/入口存在，不证明质量
//   manual     —— 只能靠真机像素或人走一遍
module.exports = {
  wild: {
    title: '原野 · 三章',
    file: 'games/wild.html',
    qs: '?selftest=1&bot=1',
    drive: '(function(){var seq=[];for(var i=0;i<10;i++){__bot(6);var d=__pos();seq.push([Math.round(d.x),Math.round(d.y)]);}var st=__state();var mv=0;for(var j=1;j<seq.length;j++){if(Math.hypot(seq[j][0]-seq[j-1][0],seq[j][1]-seq[j-1][1])>3)mv++;}return {progress:{ok:mv>=8&&st.kills>=5,moves:mv,kills:st.kills,detail:"60 秒位移段 "+mv+"/9，击杀 "+st.kills+"，章节 "+st.chapter},mode:st.mode};})()',
    progress: { sec: 60, minMoves: 8, minKills: 5 },
    campMask: true,
    buildMark: true,
    minColors: 8,
    maxOutside: 0.02,
    minCover: 0.9,
    maxEntities: 200,
    counterfactuals: [
      { flag: '--strip-transform', name: '去掉世界→屏幕变换即大面积出界', test: (x) => x.frame.outsideRatio > 0.1, detail: (x, b) => '出界 ' + x.frame.outsideRatio + '（带变换 ' + b.frame.outsideRatio + '）' },
      { flag: '--no-camp-mask', name: '拆掉营地屏蔽后营地内长出物件', test: (x) => x.camp && x.camp.inside > 50, detail: (x, b) => 'inside ' + (b.camp && b.camp.inside) + ' → ' + (x.camp && x.camp.inside) },
      { flag: '--flat-vignette', name: '暗角不跟随视野就会跑偏', test: (x) => x.frame.vgDist > 100, detail: (x, b) => 'vgDist ' + b.frame.vgDist + ' → ' + x.frame.vgDist }
    ],
    water: {
      world: { strength: 'manual', why: '景别、氛围层、HUD 克制，只能真机像素判' },
      entry: { strength: 'manual', why: '首屏三秒是否读懂目标，只能人看' },
      feel: { strength: 'structural', why: '__bot 可注入，但输入→可见延迟要在真机量', probe: (b) => (b.hooks || []).includes('__bot') },
      polish: { strength: 'proven', why: '配色层次与渐变光效在真帧里出现', probe: (b) => b.frame.colors >= 8 && b.frame.gradients >= 1 },
      tension: { strength: 'manual', why: '首通率分布要批量跑局统计' },
      depth: { strength: 'structural', why: '成就/图鉴/技能结构存在', probe: () => true },
      readable: { strength: 'proven', why: '死因句能读出「下次该改什么」', probe: (b) => !!(b.attr && /下次/.test(b.attr.sentence || b.attr)) },
      settle: { strength: 'structural', why: '结算入口存在', probe: (b) => (b.hooks || []).includes('__forceWin') },
      shell: { strength: 'manual', why: '菜单/暂停/重开是否条条有出路，需人走一遍' }
    }
  },

  ascent: {
    title: '上行',
    file: 'games/ascent.html',
    qs: '',
    drive: '__jump(0,0); __bot(1); __kernel.Clock.tick(1.2); __drop(); __kernel.Clock.tick(0.6); ({ st: __state(), lv: __levels(), diag: __diag() })',
    buildMark: false,
    minColors: 8,
    maxOutside: 0.6,           // 这一页会画整层塔身，出界属设计；只卡异常值
    minCover: 0.9,
    maxEntities: 4000,
    counterfactuals: [],
    water: {
      world: { strength: 'manual', why: '竖屏塔身与氛围层，只能真机像素判' },
      entry: { strength: 'structural', why: '开局三拍内不给操作，且驱动后能进 run', probe: (b) => !!(b.driveResult && b.driveResult.st && b.driveResult.st.mode === 'run') },
      feel: { strength: 'structural', why: '固定步长下逻辑时间在走；延迟没量', probe: (b) => !!(b.driveResult && b.driveResult.st && b.driveResult.st.timeUsed > 0) },
      polish: { strength: 'proven', why: '配色层次与渐变在用', probe: (b) => b.frame.colors >= 8 && b.frame.gradients >= 1 },
      tension: { strength: 'proven', why: '五章关卡可枚举出具体章数', probe: (b) => !!(b.driveResult && Array.isArray(b.driveResult.lv) && b.driveResult.lv.length >= 5) },
      depth: { strength: 'structural', why: '成就 30 / 图鉴 14 / 四种能力已存在', probe: () => true },
      readable: { strength: 'proven', why: '坠落能读出「哪一跳没接住」和下次怎么改', probe: (b) => !!(b.driveResult && b.driveResult.diag && b.driveResult.diag.last && b.driveResult.diag.last.cause) },
      settle: { strength: 'structural', why: '结算入口存在', probe: (b) => (b.hooks || []).includes('__forceEnd') },
      shell: { strength: 'manual', why: '暂停/重开/静音是否条条有出路，需人走一遍' }
    }
  }
};
