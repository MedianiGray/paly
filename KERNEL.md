# KERNEL.md — 总线契约（v1.0.0）

`assets/kernel.js` 是 paly 的**内核总线**：一个文件、零依赖、挂在 `window.K`。
页面可以外链引用，也可以在构建时整段内联，保证单文件离线可玩。

这份文档是**接入契约**，不是 API 手册的复述。凡「红线」一条，都是为了让第二页、第三页
接入后仍然是同一台系统，而不是又一次「各写各的」。

---

## 0. 红线（违反即不算接入）

| # | 规则 | 理由 |
|---|---|---|
| 1 | **时间只由 `K.Clock` 驱动。** 页面不得自建 `requestAnimationFrame` 累加器。`update(dt)` 收到的 `dt` 恒为 `Clock.step`。 | 固定步长是手感可调、可回归的唯一前提；每页各跑一套时间，等于每页各有一套物理。 |
| 2 | **输入只经 `K.Input`。** 页面不得在别处 `addEventListener('keydown')`。按键到语义动作的映射在 `bind()` 时一次给全。 | 缓冲窗口、土狼时间、死区必须是同一套语义，否则同一动作在两页里手感不同。 |
| 3 | **状态只经 `K.FSM`。** 过渡动画与输入锁写在 `enter/exit`，不放主循环里 `if (mode === ...)`。 | 状态散落在主循环里，就无法保证「过渡期不吃输入」。 |
| 4 | **反馈只经 `K.Fx`，声音只经 `K.Audio`。** 不自己 `new AudioContext()`，不自己写震屏衰减。 | 限流、压缩、响度归一在总线上做一次就够；每页各做一次必然爆音、必然不一致。 |
| 5 | **存档只经 `K.Store.open`。** key 形如 `<page>.v<n>`，前缀 `paly.` 由 Store 负责。 | 版本迁移与损坏回退是总线职责；裸写 `localStorage` 的页在改 schema 时必然读坏。 |
| 6 | **遥测与归因必填。** 每个关键输入前 `Tel.markInput(tag)`，可见反馈处 `Tel.markFeedback(tag)`，每帧 `Tel.frame(dt)`；失败必须 `Attrib.die(reason, detail, fix)`。 | 「为什么死」是设计资料，不是日志噪音；不埋点就只能靠猜。 |
| 7 | **结算必须能出 `RunCode`。** | 战绩要能带走、能被别人核对，这是「可比较」的底座。 |

---

## 1. Clock — 时间

```js
K.Clock.step        // 1/120 秒，固定逻辑步长
K.Clock.maxFrame    // 0.25 秒；单帧超过部分丢弃（切后台回来不跳帧）
K.Clock.timeScale   // 全局缩放；hitstop 用它压到 0.001
K.Clock.elapsed     // 逻辑累计时间（秒），缓冲/土狼都用它
K.Clock.manual      // true = 不挂 rAF，靠 tick() 推进（自检用）

K.Clock.attach(update, render).start();   // 正常跑
K.Clock.tick(seconds, noRender);          // 手动推进（无浏览器自检）
K.Clock.fps();                            // EMA 帧率，仅作显示
```

`render(alpha)` 的 `alpha` 是 `acc/step`，用于插值；不插值也能跑，但高速物体会抖。

**接入要点**：页面顶层的 `update(dt)` 必须是纯逻辑，不读真实时间、不读 `Date.now()`。

---

## 2. Input — 语义输入

```js
K.Input.bind({
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyW'], dash: ['ShiftLeft']
});
K.Input.deadzone = 0.18;   // 摇杆死区

K.Input.held('jump');               // 按住
K.Input.pressed('jump');            // 消费式：窗口内按下过，读到就吃掉（菜单确认用）
K.Input.justPressed('jump');         // 本步上升沿，不缓冲（菜单/确认用这个）
K.Input.justReleased('jump');
K.Input.pressedWithin('jump', 0.12); // 时间事实：最近一次按下是否在 0.12s 内（不消费）
K.Input.releasedWithin('jump', 0.10);// 时间事实：最近一次松开是否在 0.10s 内
K.Input.coyote('jump');              // 同 releasedWithin，用 coyoteSec
K.Input.pressedFor('jump');          // 按住多久（蓄力用）
K.Input.setVirtual('jump', true);    // 自检/托管注入
K.Input.endFrame();                  // 每步末尾清边沿
```

### 2.1 缓冲与土狼的归属（v1.0.1 修正）

v1.0.0 把「缓冲 + 土狼」都算作 Input 的职责，接第二页时被证伪，改为：

| 概念 | 含义 | 归属 | 理由 |
|---|---|---|---|
| **输入缓冲** | 玩家按下的意图在时间上被保留一小段 | **物理层持有计时器，Input 提供 `pressedWithin`** | 能否消费取决于地形（空中按下但跳不成时，不能提前吃掉） |
| **土狼时间** | 离地后仍可起跳的一小段 | **物理层** | 依赖 `onGround`，Input 根本看不到地面 |

因此：**Input 只提供时间事实，不替物理层做决定。**
`pressed()` 这种消费式接口只适合菜单确认一类「读到即用」的场景。

### 2.2 为什么这套时间事实能跨页复用

`pressedWithin / releasedWithin` 的时间基准是 `Clock.elapsed`（逻辑时间），不是真实毫秒。
固定步长下 `0.12s` 恒等于 14.4 个逻辑步——不管这一帧卡了 8ms 还是 80ms，窗口的**逻辑长度**都一样。
这就是同一套手感能搬到不同页的原因；若用 `performance.now()`，卡帧时窗口会缩水。

---

## 3. FSM — 状态

```js
var fsm = K.FSM('boot')
  .define('ready', { enter: fn, exit: fn, allow: ['play'], update: fn })
  .define('play',  { ... })
  .define('over',  { ... });

fsm.go('play', payload);   // 被 allow 拦下则返回 false
fsm.update(dt);            // 内部累加 fsm.t
fsm.is('play');
fsm.lock = true;           // 过渡期禁吃输入
```

`K.FSM` 是工厂，**必须** `K.FSM('boot')` 拿实例；`K.FSM.go()` 是错的（v1.0.0 踩过）。

---

## 4. Fx — 反馈

```js
K.Fx.shake(0.35);              // trauma 累加，平方衰减，maxOffset 14px
K.Fx.hitstop(0.05);            // 命中停顿，内部把 Clock.timeScale 压到 0.001
K.Fx.flashScreen(0.4, '255,240,200');
K.Fx.push(dt);                 // 每帧调用，产出 ox/oy/rot
K.Fx.setScale(0.6);            // 慢动作基线
```

分级建议（这套数在 wild 上验证过）：轻击 0.15、重击 0.35、致死 0.6；hitstop 30–60ms。

---

## 5. Audio — 声音

```js
K.Audio.ok();                                   // 首次交互后调用，解锁 AudioContext
K.Audio.tone(freq, dur, { type, to, slide, vol, attack, delay, filter, cutoff, q });
K.Audio.noise(dur, { vol, filter, cutoff, q, seed });
K.Audio.chord([220, 330], 0.6, 0.06);
K.Audio.setMute(true);
```

总线结构：`master(0.62) → DynamicsCompressor(-16dB, ratio 9) → destination`，
并发上限 `maxVoices = 22`，超了直接丢，不排队。
**不要在页面里再加压缩器**，会双压。

---

## 6. Store — 存档

```js
var save = K.Store.open('ascent.v1', {
  version: 2,
  default: { best: 0, runs: [] },
  migrate: { 1: function (old) { old.best = old.score || 0; return old; } }
});
save.data.best = 1200;
save.save();          // 写回
save.reset();         // 归零并写回
K.Store.read('ascent.v1', null);   // 只读，不建句柄
K.Store.keys();                    // 本前缀下所有 key
```

key 规则：`<page>.v<n>`，最终落盘为 `paly.<page>.v<n>`。
损坏 JSON 会自动回退到 `default` 并打 `__recovered = 1`；schema 变化靠 `migrate` 表。

---

## 7. Tel — 遥测

```js
K.Tel.markInput('jump');     // 按下那一刻
K.Tel.markFeedback('jump');  // 屏幕上可见变化的那一刻（同 tag 才配对）
K.Tel.frame(dt);             // 每帧一次
K.Tel.event();               // 屏幕级事件 +1（每 10 秒统计一次密度）
K.Tel.stats();
// → { frames, fps, p50, p95, p99, worst, latencyAvg, latencyMax, latencyN, density }
```

**读法提醒**：`fps/p50/p95` 来自 `frame(dt)` 传入的 dt。若页面用 `Clock.tick()` 手动推进，
这些数是**步进值**（1/120 秒 → 恒为 8.33ms），**不是渲染耗时**，不能当性能证据。
真性能只能在真浏览器里量。

---

## 8. Attrib — 失败归因

```js
K.Attrib.push({ type: 'hit', dmg: 12 });
K.Attrib.die('hp0', '第 2 章 · 岩脊', '别站桩，等它挥空的硬直');
K.Attrib.sentence();   // "生命归零：第 2 章 · 岩脊　下次：别站桩..."
```

死因固定枚举：`hp0 / fall / time / fell_behind / stuck / ammo / env`。
`die()` 会自动带上最近 10 条事件作为 trail——「最后一屏发生了什么」不必事后复现。

---

## 9. RunCode — 战绩

```js
K.RunCode.encode({ id: 'WLD', score: 4820, rank: 3 });  // → PALY1-WLD-<分数4位>-<评级>-<月日>-<校验2位>
K.RunCode.decode(code);                                  // 校验位不符会返回 { error }
K.RunCode.svg({ title, sub, rank, rankText, score, time, code });  // 纯 SVG data URI
```

结构：`PALY1-<页面ID 3位>-<分数32进制4位>-<评级1位>-<月日4位>-<crc16 2位>`。
校验位用 FNV-1a 取低 10 位再编码，改一位数字就会被判伪造。

---

## 10. Tension — 张力曲线

```js
K.Tension.set(CHAPPTERS);          // 每项: { name, passMin, passMax, intro, retire }
K.Tension.audit(runs);             // runs: [{ chapter: 1, clear: true }, ...]
// → [{ chapter, name, runs, pass, target:[lo,hi], verdict:'偏难'|'达标'|'偏易'|'无样本' }]
```

章节配置与程序化生成共用这一份，避免「随机变难」。

---

## 11. 第二页接入检查单（以 `ascent.html` 为例）

- [ ] `K.Clock.attach(update, render)`，并提供 `manual` 模式给自检
- [ ] `K.Input.bind({ left, right, jump, dash })`，删掉页面里所有 `keydown`
- [ ] 起跳用 `pressed('jump')` 吃缓冲；离地后 `coyote('jump')` 兜 0.1s
- [ ] 落地/受击/死亡都走 `K.Fx`（shake / hitstop / flash），不自写衰减
- [ ] `K.FSM` 四态：`ready / play / pause / over`，`allow` 表写清
- [ ] `K.Store.open('ascent.v1', { version, default, migrate })`
- [ ] 关键输入前 `markInput`，可见反馈处 `markFeedback`；每帧 `Tel.frame(dt)`
- [ ] 死亡必 `Attrib.die(...)`，结算必出 `RunCode`
- [ ] `__audit` 断言 ≥ 30 条，含「缓冲窗口在低帧率下仍生效」这类语义断言
- [ ] `_local/verify-ascent.js` 复用 verify-wild 的判定口径（build 一致 / 无异常 / 自检全过 / 覆盖率 / 反证）

**过不了就是契约要改**，不是页面将就。第二页是总线的试金石。

---

## 版本

`K.version = '1.0.0'`（含 1.0.1 修正）。契约变更必须升 minor，并在下节记录改了什么、为什么。

---

## 12. 接入记录

### 2026-12-28 · ascent.html（上行）

接入四件：`Clock`（替掉自建 rAF 累加器）、`Input`（替掉键码监听，物理层经 `syncKeys()` 读语义动作）、
`FSM`（`G.mode` 用 `Object.defineProperty` 代理到 `fsm.state`，页面里 30 处赋值一行未改）、
`Store`（`paly_ascent_v1` → `paly.ascent.v1`，老键一次性迁移）。
结果：既有 **89 条断言全过**，托管推进 10 秒时 `mode=run`、`timeUsed=9.09`。这是总线可迁移的第一份硬证据。

**证伪两处契约，已改：**

1. **土狼时间不归 Input。** Input 看不到地面状态，`coyote()` 只能表达「松键后多久」，
   而平台游戏的土狼是「离地后多久」。改为物理层持有，Input 新增 `pressedWithin(a, sec)` /
   `releasedWithin(a, sec)` 只给时间事实。
   同理，**消费式 `pressed()` 不能用于跳跃缓冲**——空中按下但跳不成时会被提前吃掉，落地就接不上。
2. **视口尺寸与「出界占比」是页级属性，不是通用阈值。** ascent 画布 480×720（竖版），
   且会画整层塔身，32.7% 的绘制面积在视口外属设计。第一版验证拿 wild 的 960×540 去量它，
   得出「32.6% 出界」的假结论——尺寸对了数没变，结论却从「有问题」变成「正常」。
   现在 harness 读页面自己的 `VW/VH`，阈值写进 `_local/pages.js` 的页级声明。

**顺带修掉一个验证自身的坑**：闸门原本假设驱动脚本返回 `__state()` 本身，
ascent 返回的是 `{ st, lv }` 包装，判据直接把 `mode` 读成 `undefined` 而误报 FAIL。
现在兼容两种形状——这是闸门自己抓出来的，不是人看出来的。


### 2026-12-28 · wild 夹缝卡死（三层修复）

现象：跑局约 15 秒后玩家坐标完全冻结，方向键也推不动，而 `vx/vy` 仍有值。定位过程：

1. 先以为是 bot 没目标就待命 —— 在玩家身边 `__spawn` 一只怪，kills 4→7 涨了，坐标仍不动，排除。
2. 四方向各推 0.8 秒，位移全为 0.0px —— 确认是物理层锁死，玩家会遇到，不只是 bot 笨。
3. 根因三层，逐个修：

| 层 | 问题 | 修法 |
|---|---|---|
| 判据 | 用「单步位移 < 阈值」判卡死，而每步其实先挤进去 0.3px 再被推回，判据永不成立 | 改看 0.35 秒**净位移**是否不足意图的 15% |
| 地形 | 行内物件密度 0.62、树半径 15–22，格内随机撒点会聚堆，形成玩家直径（22）过不去的死缝 | 格内分层撒点 + 两两最小净空 26px + 半径降 15% + 密度降一档 |
| bot | 直线冲向目标，被挡就顶着 | 被挡侧滑绕行；贴脸砍 1 秒没造成伤害就绕到侧面（隔墙砍空气） |

修复后：60 秒跑遍大半个世界、kills 0→20、`blocked` 恒 0；480 秒可达 `G.mode='clear'`（三章通关）。

### 2026-12-28 · 确定化随机（同种子必须同结果）

`?selftest=1` 下把 `Math.random` 换成 `K.math.rng(SEED ^ 0x9e3779b9)`。
之前同一 `seed=11` 跑三次，一次 333 秒通关、一次 421 秒还在第二章——验收结论会随机漂移，
这种闸门等于没闸门。确定化后同种子三次结果逐字相同（k235 / hits14 / hp180 / t349）。

### 2026-12-28 · 水位层六项实证（wild）

| 项 | 证据 |
|---|---|
| 手感 | 按下左键到坐标变化 8.3ms / 1 个逻辑步（逻辑层下界，真机还要加渲染帧） |
| 表现与声音 | 真帧颜色 28–34 层、渐变 ≥1 |
| 张力曲线 | 480 秒采 48 段，峰值段（≥18 杀）与喘息段（≤2 杀）交替 |
| 系统深度 | 换种子 `__worldHash` 必变（875496950 → 1865439248），成就/图鉴/法术/敌人四类在位 |
| 失败可读 | 死因句给出下一次怎么改 |
| 结算完整 | 结算面板同屏给出等级/分数/死因/战绩码，榜前五落盘 |

难度实测（4 种子 × 7 分钟，`dmgMul` 1.0/1.5/2.1、`lvHp` 9、营火回血 2.5/s）：
终局血量 137–212 / 233（59%–91%），挨打 8–14 次，通关 340–349 秒。
**结论：曲线形状成立，压力维度偏松** —— 有峰谷，但几乎不会死。这是已知不足，不是已解决项。


### 2026-12-28 · 营地布景与两项「只能人看」的量化拆分

**问题**：真机首屏拿到后暴露三处硬伤——右上角黑色圆洞、地面发糊、营地里除了营火和三个 NPC 什么都没有。第三条才是「一屏一个完整的世界」一直立不住的真因。

**改法（都是渲染层，不引入碰撞）**：

| 位置 | 原来 | 现在 |
|---|---|---|
| 地面色场 | 离屏 128×72，放大 7.5 倍 | 384×216 + 每像素颗粒噪声，营地半径 1.3 倍内压成踩踏土色 |
| 草 | 每格至多 1 根，alpha 0.18 | 每格 3–4 根一丛，高 7–14，alpha 0.24–0.54，营地内稀疏 |
| 小地图 | 空圆盘，`#070b08` 底 + 近黑描边 | 同心圈 + 十字 + 12 道刻度，边 `#31473a`，营地里没有敌人时也读得出是雷达 |
| 营地 | 一个绿色圆底 + 火 + 3 个 NPC | 三条指向各门的土路、64 根栅栏（两道横杆、三个门口留缺）、三顶帐篷、三木桶一木箱、火堆九块石圈、三个木墩、旗杆 |
| 暗角 | `rgba(0,0,0,.55)` | `.42`，不再把边缘压成黑 |

**新增契约（第 16 条）**：`营地布景在位（本帧实际绘制次数）`。
不是读常量——`drawTent/drawBarrel/drawStump` 与栅栏、石圈、土路各自 `RS.x++`，`render()` 每帧清零，`__camp()` 读的是**最后一帧真画了几次**。营地视角另跑一次不驱动（`base` 带 drive 会跑出门，营地里什么都数不到）。

实测：`tent=3 fence=10 stone=9 road=3 barrel=3 stump=3`。

**BUILD 徽标改口径**：原来是 `git rev-parse --short HEAD` + 时间，而 assemble 发生在 commit 之前，footer 永远落后一版（线上长期显示上一版号）。改为**源码指纹**：`kernel.js + wild-1..8` 按固定顺序拼接的 sha256 前 8 位，任何人跑 `node _local\srcid.js` 可复算。源码一改号必变，与 git 时序解耦。

**两项「只能人看」拆成可量化子项**，但**不冒充已证**：

| 项 | 新增证据 | 仍待人判的部分 |
|---|---|---|
| 一屏一个完整的世界 | 本帧实体种类 10 类、颜色层次 63 色、视口覆盖 1.0 | 像不像一个世界 |
| 开场即入戏 | 开局第一帧横幅「第一章 · 林地」；未开始时按左键位移 0.00 | 是否真的「入戏」 |

闸门新增强度档 `measured`（显示 `[量化]`），**不计入已证**。结论行形如：`水位 已证 7/9 + 量化在 2（不计入已证）`。

**独立外壳转成自动可验**：`__shell()` 走九步——可以开局 → Esc 进暂停 → 暂停有「继续」「弃局」→ 继续回到 play → 弃局进结算层 → 结算层有「再来一局」→ 再来一局回到 play → 重开后分母归零。九步全通才算过。这原先挂在「只能人走一遍」。


**真机证据（线上 2026-12-28，build `b7b822cf@20261228-1438`）**

- `docs/evidence/wild-camp-online.png` —— 首屏营地：三顶帐篷、旗杆、木桶木箱、火堆石圈、三个木墩、三条指向各门的土路、右下可见带横杆的栅栏、右上雷达式小地图。
- `docs/evidence/wild-build-online.png` —— 页面 footer 的 BUILD 徽标与源码指纹一致，证明线上跑的就是这份源码。

这两张是「一屏一个完整的世界」与「产物即本次」的人判材料；量化那一半在闸门里（10 类实体 / 63 色 / 覆盖 1.0）。

### 2026-12-28 · 契约全绿、真机全黑：rAF 被掐 + 三层误判

**现象**：`games/ascent.html` 在本地 8803 打开是纯黑，只有中央一个玩家箭头；但 harness 跑同一文件 89/89 全过，闸门也报 `契约 8/8`。

**三层误判，一层比一层隐蔽**：

| 层 | 误判 | 真相 |
|---|---|---|
| 探针 | `typeof window.__state === 'undefined'` → 判定「IIFE 没执行 / hooks 为空」 | `tab.evaluate` 跑在隔离世界，读不到页面的 `window.*`。页面其实正常执行，`READY`、`断言 89/89` 都是脚本写的 |
| 测试床 | harness 把外链 `<script src="../assets/kernel.js">` 自动内联，跑得通 | 真机上这条外链没被执行。**测试床替浏览器做了它不做的事**，等于把缺陷抹平 |
| 判据 | 契约只看绘制调用数与覆盖比例 | canvas 一帧都没画，`fillRect` 一次没发生，契约却全绿——**契约层测的是「代码说要画什么」，不是「画出来了吗」** |

**真因**：该环境 `document.visibilityState === 'visible'`，但 `requestAnimationFrame` 一帧都不回调（连测 1.5 秒得 `frames: 0`）。游戏主循环挂在 rAF 上，首帧又因 `dt ≈ 0` 被 `if (!(dt > 0)) return;` 丢掉，于是一帧都没画。

**修法（改在 `assets/kernel.js` 的 `K.Clock`，一改两页都受益）**：

1. `start()` 里先同步 `this.frame(1 / 60)` 画一帧，不再等 rAF 起步；
2. 抽 `_startRAF()`，统计 `_rafFrames`；
3. 加 `_watchdog()`：启动 300ms 后若 `_rafFrames < 2`，判定 rAF 被节流，降级成 `setInterval(33ms)` 继续跑；`stop()` 一并清定时器；
4. `ascent.html` 的内核改为**就地内联**（与 wild 一致，单文件自足），`_local/inline-kernel.js` 与 `_local/sync-kernel.js` 负责内联和后续同步。

**新增判据 `window.__pix()`**：直接读 canvas 像素，返回 `nonBlackPct / avgL / maxL / colors / blank`（`blank` = 非黑像素 < 5%）。启动 400ms 后自检一次，写 `window.__pix0`，全黑则 `console.warn` 并置 `window.__blank = true`。**这条只能在真浏览器里验，硬 DOM 桩验不了**，所以它属于水位层的真机材料，不进 harness。

**实测（本地 8803，真机像素统计）**：

| 状态 | nonBlackPct | avgL | colors |
|---|---|---|---|
| 修前（rAF 被掐，一帧没画） | 0.00% | 0.00 | 1 |
| 首帧同步生效后 | 89.41% | 16.76 | — |
| 提亮后（平台配色 + 顶面亮线 + 天空提档 + 顶部环境光） | 92.37% | 29.42 | 160 |

提亮三处：`KIND_STYLE` 六种平台整体提一档（solid `#2b3a52 → #3c5070`，top `#4a6488 → #93b6e2`）；平台顶面加 `rgba(255,255,255,.20)` 亮线，把「能踩的那条边」钉出来；五章 `sky` 各提一档并加顶部环境光渐变。

**证据**：`docs/evidence/ascent-live-firstframe.png`（本地真机首屏：塔身、七块平台、尖刺、敌人、星、玩家、随从、HUD 齐备）。

**沉淀成判据**：以后任何一页，报「画面正常」必须同时给两样——闸门的契约结论，**加一次真机像素统计**（`nonBlackPct` 与 `colors`）。只有前者，等于只证明了代码想画什么。

**顺带补的第 17 条契约**：`页面自足（无外链脚本）`。harness 现在把每个 `<script src=...>` 记进 `externalScripts` 并在契约层断言为空——它仍会替页面内联，但不再让「页面靠外链才能跑」这件事无声通过。ascent 因此从 8/8 升到 9/9，wild 从 16/16 升到 17/17；闸门哈希随之变为 `b8f139aaa41d28d5`，已 `--accept` 登记为新基线。

---

## 2026-12-28 · 全站体检：47 页里 2 页进闸门，32 页外链没有一处死链

上一节把 ascent 修通了，但「唯一参数化闸门」当时只兑现了 **2/47 页**。这一轮先把全站底子扫出来，再决定往哪里推。

### 一、扫描结果（`_local/survey-all.js`）

47 页 = 19 页游戏 + 28 页技术图解（按内容特征判，不按文件名猜）。钩子覆盖：

| 项 | 覆盖 |
|---|---|
| `__audit` | 31/47 |
| `__bot` | 30/47 |
| `__pix` | 2/47 |
| 接内核 `K.Clock` | 2/47 |
| 带 build 徽标 | 1/47 |
| 带外链脚本 | 32/47 |

### 二、契约 17 判错了对象

32 页引的都是同一个 `../assets/net.js`（数据层，本地档/云端档双模，6.3 KB），带版本查询串避免缓存。逐条解析到磁盘：**32 处外链全部落在真实文件上，0 死链**。

所以 ascent 真机全黑的真因不是「有外链」，而是「外链指到了当时还不存在的东西」（kernel.js 尚未推送）。第 17 条把「无外链」当契约，一条 32 页都违反、却抓不住真故障的规矩，只会逼着 47 页各塞 6 KB。

**改判**：真契约应是「外链必须解析到真实文件」。已落进体检脚本的死链判定；第 17 条作为「单文件自足」的风格约束保留在 wild/ascent 两页（它们确实内联了），但不再作为全站通缉令。这条记在这里，是为了不再拿它给别的页判死刑。

### 三、探针自己撒了三次谎

首轮体检报 3 页「运行报错」，查下去全是**假 DOM 缺能力**，页面本身没毛病：

| 页 | 报错 | 真因 |
|---|---|---|
| `voice` / `find` | `clientWidth` of undefined | `view.parentElement` —— 假 DOM 没给 canvas 建父链 |
| `gezi` | `addEventListener` of undefined | `innerHTML = h` 后取 `children[j]` —— 假 DOM 不解析 innerHTML |
| `gezi`（补完父链后） | `textContent` of null | `querySelector` 恒返回 null |

harness 补三处：`parentElement` 双向挂接、`innerHTML` 极简解析成占位子节点、`querySelector` 返回占位节点而不是 null。补完 3 页报错全消，**运行报错 0/47**。

同一轮的另一个教训：首轮体检报「38 页色彩寡淡、40 页覆盖低」，实际是 `frame.calls` 在除 ascent/wild 外的页全是 0——探针的帧计数器只对适配过的那套钩子有效。`sweep` 自检 41/41、跑出 `mode=win score=1460`，帧计数器仍是 0。**探针看不见不等于页面是黑的。** 体检表现在对 38 页一律记 `N/A`，不当 0 用。

### 四、ascent 的手感为什么会翻面

连跑 6 次，`水位 已证` 在 8/9 与 7/9 之间反复横跳。逐层剥：

1. **时钟异步续跑抢状态**：`K.Clock` 的看门狗在 300ms 后降级成 `setInterval(33)`，会和驱动里的同步 `update()` 抢着推进。harness 在跑驱动前先 `Clock.stop()`。
2. **种子取真实时钟**：`startRun` 里 `G.seed = (seed || ((Date.now() % 100000) | 1))` —— 每次跑都是另一张图。补了 `?seed=` 优先级（显式传入 > URL > 时间派生），`pages.js` 给 ascent 钉 `?seed=7`。这一步同时是个真功能：同一套关卡可复现、可分享、可复查。
3. **测量顺序错了**：驱动串里 `__drop()` 先把玩家扔到空中，紧接着测手感，量到的是「落地要多久」而不是「按键到响应」。把 `__feel()` 提到 `__drop()` 之前。

三层修完，连跑 8 次全是 `8.3ms / 1 步（dy -6.2）`。**改前 2 步与 34 步交替出现，改后八次一个数——之前那个「已证」是运气，不是证据。**

顺带修掉 `__feel` 里的落地等待：`onGround` 是 0/1 数字，我最初写成 `=== false` 永不成立，settle 恒为 0。

### 五、闸门哈希补上 pages.js

原哈希只覆盖 `verify.js`，留了个洞：把 `pages.js` 里的阈值改松，哈希不变、结论照样全绿。现在 `SELF_HASH = sha256(verify.js + '\0' + pages.js)`，闸门身份 = 判据代码 + 页级声明表。

新哈希 `415bb30790760fa6`（旧 `b8f139aaa41d28d5`），两页均已 `--accept`。

### 六、当前真实水位（不许美化）

```
wild   契约 17/17 · 水位 已证 7/9 + 量化在 2
ascent 契约 9/9   · 水位 已证 8/9 + 量化在 1
```

全站口径只有两句实话：

- **闸门覆盖 2/47**，其余 45 页从未经过契约层与水位层。
- **体检覆盖 47/47**，能说的只是：零死链、零运行报错、16 页无自检（`cli`/`dsh`/`eventloop`/`gc`/`incparse`/`invert`/`layout`/`raster`/`react`/`sched`/`scrcpy` 等图解页）、`waste` 自检 39/41。

「47 页都验收过」这句话现在还说不得。下一步是把 game 类里已具 `__audit+__bot` 的页批量纳入闸门，并把 `waste` 那 2 条失败查清。

---

## 2026-12-31 · 闸门从 2 页推到 15 页：先给每页装好「可拍、可推时间」

上一节末定的下一步是「把已具 `__audit+__bot` 的页批量纳入闸门」。实际动手才发现，**批量纳入之前先得补工具**：13 页有自检、有托管，但水位层九项里能验的一项都验不了。

### 一、先补两个钩子，否则水位无从谈起

这 13 页把绘制与更新全包在闭包里，只放 `__*` 出来。后果是两条硬缺口：

| 缺口 | 后果 | 补法 |
|---|---|---|
| 没有绘制入口 | 探针拍不到任何一帧，「一屏一个完整的世界」永远无法验 | `window.__draw(t)` × 13 |
| 没有时间推进 | 动作发出后变化几个逻辑步测不到，手感只能靠嘴说 | `window.__tick(dt, n)` × 12 |

`__draw` 每页一行，转调各自的 `draw()` / `render(t)` / `drawAll()`。`__tick` 转调各自的 `update(dt)`（drift 是 `step(dt)`，voice 是 `stepPhysics+stepParts`）。塔防的 `step(state, dt)` 需要状态对象，这一轮没接，如实留空，不假装有。

两条现在都是契约：「有可拍摄的绘制入口 `__draw`」「真画出了一帧」。

### 二、探针自己有两个错：差一帧、只认矩形

**差一帧。** `frame = lastFrame || cur`，而 `lastFrame` 是「上一次清屏之前」那一帧——比当前帧永远落后一帧。症状是同一页换个调用顺序就换一份读数：`__draw(1)` 拍不到好帧，`__draw(1); __draw(2)` 才拍得到。现在取 `cur` 与 `lastFrame` 里**内容更全**的那一个：残缺帧只可能更少，取多的不会把完整的换成残缺的。改完五种调用顺序读数完全一致。

**只认矩形。** `note()` 只挂在 `fillRect/drawImage/strokeRect` 上；走 `beginPath → roundRect → fill` 画法的页面积恒为 0，覆盖率 0、出界 0 都是假的。breakout 74 次绘制、覆盖率报 0，就是这么来的。补了路径包围盒（`moveTo/lineTo/arc/arcTo/ellipse/rect/roundRect/quadratic/bezier`），在 `fill()/stroke()` 时并入。

**但路径盒子不能用来判出界**：圆和多边形的包围盒含空角，会把出界白算大——wild 因此一度从 0.001 报成 0.376。所以路径只并入覆盖，不并入出界；出界仍只按矩形/位图算。矩形样本少于 8 个时这一条记 `N/A`（比例没有统计意义），既不当 0 也不当通过。

`clearRect` 也补成帧边界：先清屏再画的页原本会把好多帧叠进同一份统计。

### 三、契约层改成三态

`check()` 由布尔改成 pass / fail / **N/A**。凡本页没有支撑材料的判据记 N/A，**不进分母，也不冒充通过**——拿「没测」冒充「通过」，是这套闸门最容易骗自己的地方。结论行因此带上 N/A 数：`契约 9/9（+5 项 N/A）`。

第 17 条也在这轮彻底改判：`页面自足（无外链脚本）` → **`外链全部可解析（或页面自足）`**。drift/tower 引的 `../assets/net.js` 解析到仓库里的真实文件即通过；远端链接或 404 才算 fail。

### 四、通用档：页级只写差异

新增 `_local/profiles/game.js`：**一个驱动 + 一套九项水位探针**，13 页每页配置只有 1–3 行（页名、标题、动作语义、出界预算）。判据不随页分叉，页级只声明它跟别人不一样的地方。

没有 `__levels` 的四页（扫雷、反应、井字棋）与关表是 40 条的塔防，如实声明形状不同，不硬套 12 关。

**手感**这一项只有页级声明了动作语义才有证据：`breakout` 用 `__launch()`、`memory` 按第一张牌中心 `__tap()`、`typing` 用 `__type("a")`。其余十页如实记「本页未声明动作语义」——不是没测出好结果，是**根本没有测量**。

闸门哈希改为 `sha256(verify.js + pages.js + profiles/game.js)`，三者任一改松都会变号。

### 五、当前真实水位（15 页，一页一行，不许美化）

| 页 | 契约 | 水位已证 | 未证项 |
|---|---|---|---|
| wild | 18/18（+3 N/A） | **7/9** + 量化 2 | 一屏世界、表现与声音 |
| ascent | 9/9（+5） | **8/9** + 量化 1 | 一屏世界 |
| breakout | 9/9（+5） | 1/9 + 量化 3 + 结构 5 | — |
| typing | 9/9（+5） | 1/9 + 量化 1 + 结构 4 | 表现与声音、张力曲线、独立外壳 |
| dodge | 9/9（+5） | 0/9 + 量化 3 + 结构 5 | 手感 |
| g2048 | 9/9（+5） | 0/9 + 量化 3 + 结构 4 | 手感、失败可读 |
| memory | 9/9（+5） | 0/9 + 量化 3 + 结构 4 | 开场即入戏、手感 |
| snake | 9/9（+5） | 0/9 + 量化 2 + 结构 4 | 手感、表现与声音、独立外壳 |
| voice | 8/8（+6） | 0/9 + 量化 2 + 结构 3 | 手感、系统深度、失败可读、结算完整 |
| drift | 9/9（+5） | 0/9 + 量化 2 + 结构 1 | 六项（缺 `__report`、`__ov/__close`） |
| sweep | 9/9（+5） | 0/9 + 量化 1 + 结构 1 | 七项 |
| minesweeper | 8/8（+6） | 0/9 + 量化 1 + 结构 1 | 七项 |
| reaction | 8/8（+6） | 0/9 + 量化 1 + 结构 1 | 七项 |
| tictactoe | 7/7（+7） | 0/9 + 量化 1 + 结构 1 | 七项 |
| tower | 8/8（+6） | 0/9 + 量化 2 + 结构 1 | 六项 |

### 六、这轮证明的不是「13 页达标了」

**契约 15/15 全绿，但那句只说明「没画错、总线接得对」。水位 9/9 才是「和大型游戏一样好」，目前一页没有。** 具体缺口都能指到具体东西：

- **6 页没有 `__report`**（drift / minesweeper / reaction / sweep / tictactoe / tower）→ 结算完整、失败可读两项无从验。
- **6 页没有 `__ov/__close`**（以上六页 + snake / typing）→ 独立外壳无从验。
- **10 页没有动作语义声明** → 手感全部未证。
- `typing` 的 `__levels()` 只返回名字串，不带难度参数 → 张力曲线未证。
- `memory` 的 `__rite` 是 null → 开场即入戏未证。
- `voice` 的 `__report()` 返回 `true` 而不是对象 → 系统深度、失败可读、结算完整三项都读不到。

这些都是**页面缺协议**，不是闸门缺判据。补协议是改 13 页代码，补判据是改闸门；两件事分开做，别拿后者掩盖前者。

### 七、顺手改掉的一处口径

首页原写「四十八条可玩」，而 `games/` 下实际 47 个 html、品质看板 47 行 `<tr>`、47 个唯一样本页。硬事实是 47。改为「四十七条在册、四十七条可玩、另有一条入口（开销账，`stack.html`）」，meta / og / twitter / 正文共五处统一。

### 八、下一步（按缺口排，不按好看排）

1. 给 6 页补 `__report()`，返回 `{levels, tips, <归因字段>}` —— 这是结算与失败可读的前提。
2. 给 6 页补 `__ov(k)/__close()` —— 独立外壳的前提。
3. 10 页补动作语义（`__launch/__tap/__type/__click/__open` 已在，只要页级声明坐标怎么取）。
4. 塔防的 `__tick` 需要 `step(state, dt)`，单独处理。
5. **真机抽查这 13 页**：本轮只过了无头探针，真机像素一次没拍。

