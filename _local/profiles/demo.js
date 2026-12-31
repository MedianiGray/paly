// 「知识演示」体裁的判据：这类页不是动作游戏，硬套九项会把它们逼成假游戏。
// 判据换成同一件事的另一种量法——它名字承诺的是「把某个机制讲明白并且能动」，
// 所以量的是：一屏能读的图、进来知道看什么、操作能推进状态、能到终态、能重来。
// 证据分三档：measured（有数字）/ structural（只证入口与结构）/ manual（只能人看）。
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

// 统一驱动：靠演示页共同的三件入口 __probe / __jump / __forceEnd。
// 泵帧也在驱动里做——这类页的画面是 rAF 循环画的，不泵就永远是 0 次绘制。
const driveDemo = () => '(function(){'
  + 'var o={},e=[];function t(k,f){try{o[k]=f()}catch(x){e.push(k+": "+((x&&x.message)||x))}}'
  + 'function S(){try{return (typeof __probe==="function")?__probe():((typeof __state==="function")?__state():null)}catch(x){return null}}'
  + 't("probe0",S);'
  + 't("jump1",function(){return (typeof __jump==="function")?__jump(1):null});'
  + 't("pump",function(){return (typeof __pumpRaf==="function")?__pumpRaf(3):null});'
  + 't("probe1",S);'
  + 't("jump2",function(){return (typeof __jump==="function")?__jump(2):null});'
  + 't("pump2",function(){return (typeof __pumpRaf==="function")?__pumpRaf(2):null});'
  + 't("probe2",S);'
  + 't("keys",function(){var p=S()||{};return Object.keys(p).length});'
  + 't("forceEnd",function(){if(typeof __forceEnd!=="function")return null;__forceEnd();return true});'
  + 't("pump3",function(){return (typeof __pumpRaf==="function")?__pumpRaf(2):null});'
  + 't("probeEnd",S);'
  // 外壳：到终态之后再跳回第 1 步，必须回到可玩（不是死在结算页）
  + 't("reenter",function(){if(typeof __jump!=="function")return null;__jump(1);return S()});'
  + 'o.errs=e;return o;})()';

const same = (a, b) => { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return true; } };

const water = () => ({
  world: {
    strength: 'measured',
    why: '一屏画得出来且有层次（绘制次数与量化色数；纯 DOM 页用真机量到的元素数/覆盖比例）；「这张图讲没讲明白」仍要人看',
    probe: (b, cfg) => {
      // 画布页：帧必须来自驱动之后（after）或主动叫画（wake），
      // 不能拿启动那一帧冒充「现在这一屏」（抹掉画布后它会退回启动帧）
      const src = String(b.frameSource || '');
      if (/^(after|wake)/.test(src) && b.frame && b.frame.calls >= 5 && b.frame.colors >= 6) return true;
      // 纯 DOM 演示页没有画布：假 DOM 探针读不到 innerHTML，只能以真机（cdp-live）量到的
      // 元素数、正文长度、一屏内容占比当证据；没有这份实测就记不足，不拿 0 帧冒充
      const lv = (cfg && cfg.live) || null;
      return !!(lv && lv.els >= 80 && lv.cover >= 3);
    },
    read: (b, cfg) => {
      const lv = (cfg && cfg.live) || null;
      if (lv) return '真机 ' + lv.els + ' 元素 / 正文 ' + lv.body + ' 字 / 一屏内容 ' + lv.cover + '% · ' + lv.colors + ' 色';
      return b.frame ? (b.frame.calls + ' 次绘制 / ' + b.frame.colors + ' 色') : '没拍到帧';
    }
  },
  entry: {
    strength: 'structural',
    why: '进来先有开场相位（brief/intro/title/ready/start/menu/idle），不是一进来就已经在跑；run 就是「已经在跑」，不算开场',
    probe: (b) => {
      const d = b.driveResult || {}; const m = (d.probe0 || {}).mode || (d.probe0 || {}).state || (d.probe0 || {}).phase;
      return ['brief', 'intro', 'title', 'ready', 'start', 'menu', 'idle', 'paused'].includes(m);
    },
    read: (b) => { const d = b.driveResult || {}; const p = d.probe0 || {}; return '开局阶段 ' + (p.mode || p.state || p.phase || 'null'); }
  },
  feel: {
    strength: 'proven',
    why: '跳一步之后状态真的变了（不是静态截图）',
    probe: (b) => { const d = b.driveResult || {}; return !same(d.probe1, d.probe2); },
    read: (b) => { const d = b.driveResult || {}; return same(d.probe1, d.probe2) ? '跳两步状态没变' : '跳一步即变'; }
  },
  polish: {
    strength: 'measured',
    why: '配色层次与渐变在图里出现；纯 DOM 页以真机一屏色数当证据；好不好看是判断',
    probe: (b, cfg) => {
      // 同样要「驱动后那一帧」：启动帧的色数不能替这一屏作证；
      // 而且色数只有在真画过时才作数（抹掉绘制后颜色赋值还在，但那不是画面）
      const src = String(b.frameSource || '');
      const drawn = b.frame && b.frame.calls >= 5;
      if (/^(after|wake)/.test(src) && drawn && (b.frame.colors >= 8 || b.frame.gradients >= 1)) return true;
      const lv = (cfg && cfg.live) || null;
      return !!(lv && lv.colors >= 64);
    },
    read: (b, cfg) => {
      const lv = (cfg && cfg.live) || null;
      if (lv) return '真机一屏 ' + lv.colors + ' 色 · ' + lv.cover + '% 有内容';
      return b.frame ? (b.frame.colors + ' 色 / 渐变 ' + b.frame.gradients) : '没拍到帧';
    }
  },
  tension: {
    strength: 'measured',
    why: '步进真的分档：第 1 步与末态、第 1 步与第 2 步都不相同（不是同一屏复制）',
    probe: (b) => { const d = b.driveResult || {}; return !same(d.probe1, d.probeEnd) && !same(d.probe1, d.probe2); },
    read: (b) => { const d = b.driveResult || {}; return (same(d.probe1, d.probeEnd) ? '末态=初态' : '初→末不同') + ' / ' + (same(d.probe1, d.probe2) ? '相邻步同' : '相邻步不同'); }
  },
  depth: {
    strength: 'structural',
    why: '状态里同时有多类量（分/错/时间/进度），且页面自检够厚——按真断言次数算，不按「被检查的对象个数」算',
    probe: (b) => {
      const d = b.driveResult || {}; const k = num(d.keys) || 0; const a = b.audit || {};
      // asserts 是页面自己报的真断言次数（每题过几条不变量 × 对象数）；
      // 只报 total 的页退化成 total，两种都不许冒充
      const thick = num(a.asserts) !== null ? a.asserts : num(a.total);
      return k >= 6 && !!thick && thick >= 16;
    },
    read: (b) => {
      const d = b.driveResult || {}; const a = b.audit || {};
      return '状态字段 ' + (num(d.keys) || 0) + ' / 断言 ' + (num(a.asserts) !== null ? a.asserts : (a.total || '无'))
        + (num(a.total) !== null ? '（对象 ' + a.total + '）' : '');
    }
  },
  readable: {
    strength: 'structural',
    why: '状态里带「错/漏/超时」这类可归因字段，能读出刚才为什么没成',
    probe: (b, cfg) => {
      // 演示页若名字承诺的事里本来就没有「输」这一态（B 树插位、GC 回收、光栅化），
      // 失败可读没有读数对象，记体裁不适，不硬判不足也不假装通过
      if (cfg && cfg.noFail) return null;
      const p = (b.driveResult || {}).probeEnd || {};
      return Object.keys(p).some((k) => /^(miss|wrong|lost|foul|stalls|over|fail|err|errs|errors|bad|fatal|timeouts?)$/i.test(k));
    },
    read: (b, cfg) => {
      const p = (b.driveResult || {}).probeEnd || {};
      const hit = Object.keys(p).filter((k) => /^(miss|wrong|lost|foul|stalls|over|fail|err|errs|errors|bad|fatal|timeouts?)$/i.test(k));
      return hit.length ? ('归因字段 ' + hit.join('/')) : ((cfg && cfg.noFail) ? '本页无输赢态' : '无');
    }
  },
  settle: {
    strength: 'measured',
    why: '一键到底能进终态（over/end/win 之类），不是卡在半路',
    probe: (b) => { const d = b.driveResult || {}; const p = d.probeEnd || {}; const m = p.mode || p.state || p.phase; return !!d.forceEnd && (m === 'end' || m === 'over' || m === 'win' || m === 'brief' || p.over === true); },
    read: (b) => { const p = (b.driveResult || {}).probeEnd || {}; return '末态 ' + JSON.stringify(p.mode || p.state || p.phase || p.over); }
  },
  shell: {
    strength: 'measured',
    why: '到终态之后还能跳回第 1 步继续（关掉结算不留死路）',
    probe: (b) => { const d = b.driveResult || {}; return !!(d.reenter && !same(d.reenter, d.probeEnd)); },
    read: (b) => { const d = b.driveResult || {}; return d.reenter ? ('回到 ' + JSON.stringify((d.reenter || {}).mode || (d.reenter || {}).ch)) : 'n/a'; }
  }
});

function page(name, title, over) {
  const o = over || {};
  return {
    title: title,
    file: 'games/' + name + '.html',
    qs: o.qs || '',
    genre: o.genre || 'demo',
    // 这一页名字承诺的事里根本没有「输」这一态（GC 回收、光栅化、B 树插位），
    // 失败可读就没有读数对象：记体裁不适，不硬判不足，也不假装通过
    noFail: !!o.noFail,
    // 纯 DOM 页没有画布：契约层那三条画布判据记体裁不适，不记 FAIL
    noCanvas: !!o.noCanvas,
    // 纯 DOM 演示页没有画布：把真机（cdp-live）量到的元素数/正文/色数/一屏占比带进判据，
    // 缺这份实测就记不足，不拿假 DOM 里的 0 帧当「画不出来」
    live: o.live || null,
    drive: o.drive || driveDemo(),
    shootable: true,
    levelCount: null,
    buildMark: false,
    minColors: o.noCanvas ? null : (o.minColors === undefined ? 6 : o.minColors),
    minCover: null,
    maxOutside: 0.8,
    maxEntities: 800,
    counterfactuals: [],
    water: Object.assign(water(), o.water || {})
  };
}

module.exports = { page, driveDemo, water };
