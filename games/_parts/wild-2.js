/* ===== 原野 · 常量与配置 =====================================================
   所有「数字」只在这里出现。张力曲线表与程序化生成共用同一份，改难度只改这里。
   ========================================================================= */
'use strict';

const W = 960, H = 540;                 // 逻辑画布
const BUILD = '__BUILD__';               // 组装时由源码指纹 + 本次时间替换；指纹可复算：node _local\srcid.js
const WORLD = 5200;                     // 世界边长（正方形大陆，中心是营地）
const SAVE_KEY = 'paly.wild.v1';        // 存档（走 K.Store 统一命名空间）
const RUN_KEY = 'wild.runs';            // 本机前五
let SEED = 20261227;

const P = {
  r: 11,
  spd: 168,
  spdSprint: 0,
  accel: 1500,
  fric: 12,
  hp: 100,
  mp: 60,
  mpRegen: 3.2,
  atkArc: 2.0,          // 挥砍扇形总角度（弧度）
  atkRange: 46,
  atkCd: 0.36,
  atkDmg: 13,
  chargeMul: 2.6,       // 蓄力满时的伤害倍率
  chargeT: 0.62,        // 蓄满需要的时间
  dodgeT: 0.26,
  dodgeSpd: 470,
  dodgeCd: 0.52,
  iframe: 0.20,         // 翻滚无敌
  hurtIframe: 0.42,     // 受击后无敌
  knock: 120,
  lvHp: 9,
  lvDmg: 2.2,
  xpBase: 26,
  xpGrow: 1.42
};

const BIOMES = [
  { id: 'meadow', name: '草甸', rgb: [86, 122, 60], grip: 1.00, danger: 1.0 },
  { id: 'forest', name: '密林', rgb: [52, 88, 48], grip: 0.96, danger: 1.3 },
  { id: 'marsh', name: '沼泽', rgb: [62, 82, 62], grip: 0.62, danger: 1.2 },
  { id: 'rock', name: '岩地', rgb: [110, 104, 92], grip: 1.10, danger: 1.5 },
  { id: 'snow', name: '霜原', rgb: [196, 208, 212], grip: 0.74, danger: 1.6 },
  { id: 'scorch', name: '焦土', rgb: [86, 62, 48], grip: 1.02, danger: 2.0 }
];

/* 怪物：每种都有前摇（windup）、判定窗口、后摇（recover），
   这样「何时能打、何时该滚」是可读的，不是随机掉血。 */
const FOES = {
  boar: {
    key: 'boar', name: '獠牙', hp: 34, r: 13, spd: 74, dmg: 12,
    sense: 300, windup: 0.52, strike: 0.12, recover: 0.7, cd: 1.15,
    xp: 12, score: 40, color: '#8a5a3c', kind: 'charge', knock: 160
  },
  archer: {
    key: 'archer', name: '弓手', hp: 26, r: 11, spd: 66, dmg: 9,
    sense: 420, windup: 0.66, strike: 0.1, recover: 0.55, cd: 1.5,
    xp: 14, score: 55, color: '#5a6c8a', kind: 'ranged', projSpd: 300
  },
  shaman: {
    key: 'shaman', name: '巫师', hp: 32, r: 12, spd: 48, dmg: 14,
    sense: 380, windup: 0.9, strike: 0.1, recover: 0.8, cd: 2.2,
    xp: 18, score: 70, color: '#7a5a9a', kind: 'cast', projSpd: 200
  },
  slime: {
    key: 'slime', name: '沼胶', hp: 22, r: 12, spd: 58, dmg: 8,
    sense: 260, windup: 0.42, strike: 0.12, recover: 0.5, cd: 1.0,
    xp: 8, score: 28, color: '#4a8a6a', kind: 'hop', split: 2
  },
  wraith: {
    key: 'wraith', name: '亡魂', hp: 30, r: 12, spd: 92, dmg: 11,
    sense: 460, windup: 0.38, strike: 0.1, recover: 0.6, cd: 1.1,
    xp: 16, score: 60, color: '#8ab4c8', kind: 'dash', ghost: 1
  }
};

const BOSSES = {
  warden: {
    key: 'warden', name: '林守', hp: 420, r: 26, spd: 62, dmg: 18,
    sense: 900, windup: 0.7, strike: 0.16, recover: 0.9, cd: 1.1,
    xp: 120, score: 900, color: '#6a8a4a', kind: 'boss', phaseHp: [0.66, 0.33],
    moves: ['slam', 'summon', 'sweep']
  },
  marrow: {
    key: 'marrow', name: '髓母', hp: 620, r: 28, spd: 74, dmg: 22,
    sense: 900, windup: 0.62, strike: 0.16, recover: 0.8, cd: 1.0,
    xp: 180, score: 1400, color: '#9a4a5a', kind: 'boss', phaseHp: [0.7, 0.36],
    moves: ['slam', 'volley', 'dash']
  },
  ash: {
    key: 'ash', name: '灰烬之主', hp: 900, r: 30, spd: 84, dmg: 26,
    sense: 1000, windup: 0.55, strike: 0.18, recover: 0.7, cd: 0.95,
    xp: 260, score: 2200, color: '#c05a3a', kind: 'boss', phaseHp: [0.72, 0.42, 0.18],
    moves: ['slam', 'volley', 'dash', 'rain']
  }
};

/* 三章：每章引入什么、收回什么、目标首通率区间。
   Tension.plan 与 spawn 表共用，改这里就改全局难度。 */
const CHAPTERS = [
  {
    name: '第一章 · 林地',
    sub: '一只獠牙就够教你后摇',
    biome: 'forest',
    passMin: 0.62, passMax: 0.88,
    intro: ['近战前摇可读', '翻滚无敌帧'],
    retire: [],
    foes: { boar: 0.6, slime: 0.4 },
    count: 14, boss: 'warden',
    density: 1.0, hpMul: 1.0, dmgMul: 1.0,
    color: '#9ee37d'
  },
  {
    name: '第二章 · 霜沼',
    sub: '弓手逼你走位，巫师逼你别站桩',
    biome: 'marsh',
    passMin: 0.45, passMax: 0.7,
    intro: ['远程弹道', '施法预警圈', '地形减速'],
    retire: ['纯贴脸换血'],
    foes: { boar: 0.25, archer: 0.35, shaman: 0.2, slime: 0.2 },
    count: 18, boss: 'marrow',
    density: 1.15, hpMul: 1.25, dmgMul: 1.5,
    color: '#8fd6ff'
  },
  {
    name: '第三章 · 焦土',
    sub: '亡魂穿墙追你，守关三段变招',
    biome: 'scorch',
    passMin: 0.3, passMax: 0.55,
    intro: ['穿墙追击', '多阶段 Boss', '环境伤害'],
    retire: ['安全区回血'],
    foes: { archer: 0.25, shaman: 0.25, wraith: 0.35, boar: 0.15 },
    count: 22, boss: 'ash',
    density: 1.3, hpMul: 1.5, dmgMul: 2.1,
    color: '#ffb07a'
  }
];

const SPELLS = {
  fire: { key: 'fire', name: '火', cost: 12, cd: 0.7, dmg: 22, spd: 420, radius: 34, color: '#ff8a4a' },
  ice: { key: 'ice', name: '冰', cost: 16, cd: 1.3, dmg: 15, radius: 96, slow: 0.45, slowT: 2.4, color: '#8fd6ff' },
  bolt: { key: 'bolt', name: '雷', cost: 22, cd: 1.9, dmg: 46, radius: 62, color: '#ffe27a' }
};

const RARITY = [
  { id: 'common', name: '常见', color: '#9fb09a', mult: 1.0 },
  { id: 'fine', name: '精制', color: '#7cc4ff', mult: 1.35 },
  { id: 'rare', name: '稀有', color: '#c79bff', mult: 1.75 },
  { id: 'relic', name: '遗物', color: '#ffcf6e', mult: 2.3 }
];

const ACMS = [
  { id: 'first_blood', name: '第一滴', note: '放倒第一个野怪' },
  { id: 'no_hit_ch1', name: '不沾血', note: '第一章一次没挨打' },
  { id: 'dungeon_1', name: '下井人', note: '清完第一座地下城' },
  { id: 'boss_1', name: '林守终', note: '放倒林守' },
  { id: 'boss_2', name: '髓母碎', note: '放倒髓母' },
  { id: 'boss_3', name: '灰烬熄', note: '放倒灰烬之主' },
  { id: 'spell_trio', name: '三系通', note: '火冰雷都用过' },
  { id: 'relic', name: '拾遗', note: '捡到一件遗物' },
  { id: 'lv10', name: '十级', note: '一局内升到十级' },
  { id: 'no_dodge', name: '硬骨', note: '整章不翻滚' },
  { id: 'clear', name: '走完', note: '三章全通' },
  { id: 'flawless_boss', name: '毫厘', note: '一场守关不掉血' }
];

const CODEX = [
  { id: 'boar', name: '獠牙', note: '低头冲过来，冲完要喘一口气——那口气就是你的窗口。' },
  { id: 'archer', name: '弓手', note: '拉弓时弓身会亮；亮的时候横着走，不要往回走。' },
  { id: 'shaman', name: '巫师', note: '脚下先出现一圈，圈收拢才落。收拢之前离开就行。' },
  { id: 'slime', name: '沼胶', note: '一分为二；越打越多，但每个都更软。' },
  { id: 'wraith', name: '亡魂', note: '不认墙。跑不过它，只能等它扑空。' },
  { id: 'warden', name: '林守', note: '举臂是要砸地，抬脚是要横扫。看它上半身。' },
  { id: 'marrow', name: '髓母', note: '第二阶段开始吐骨雨；站位贴边会被夹。' },
  { id: 'ash', name: '灰烬之主', note: '三段血三段脾气，最后一段会往前扑三次。' },
  { id: 'ground', name: '地形', note: '沼泽拖慢你，也拖慢它；霜原滑，两边都滑。' },
  { id: 'relic', name: '遗物', note: '遗物不加数值，只改一件事的做法——所以只带一件。' }
];

const RANKS = [
  { min: 0, name: 'F', text: 'F · 草草收场' },
  { min: 1200, name: 'E', text: 'E · 走了一趟' },
  { min: 2600, name: 'D', text: 'D · 有点样子' },
  { min: 4200, name: 'C', text: 'C · 稳' },
  { min: 6200, name: 'B', text: 'B · 熟练' },
  { min: 8600, name: 'A', text: 'A · 老手' },
  { min: 11500, name: 'S', text: 'S · 原野之王' }
];

const SCORE = { kill: 1, boss: 1, clear: 3000, noHit: 800, speed: 1.0 };

/* 快捷取元素 */
const $ = (id) => document.getElementById(id);
const clamp = K.math.clamp, clamp01 = K.math.clamp01, lerp = K.math.lerp;
const rngOf = K.math.rng, fbm = K.math.fbm, vnoise = K.math.vnoise;
const hash2 = K.math.hash2, dist = K.math.dist, angDiff = K.math.angDiff;
const TAU = Math.PI * 2;

function fmt(n) { return K.util.fmt(n); }
function pickWeighted(obj, r) {
  let total = 0;
  for (const k in obj) total += obj[k];
  let x = r * total;
  for (const k in obj) { x -= obj[k]; if (x <= 0) return k; }
  return Object.keys(obj)[0];
}
function rankOf(score) {
  let out = RANKS[0];
  for (const r of RANKS) if (score >= r.min) out = r;
  return out;
}
