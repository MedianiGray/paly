/* ===== 原野 · 世界生成 =====================================================
   一片正方形大陆，中心是营地。三个扇区各偏一种地貌，噪声在上面对面叠细节。
   地面不逐格贴图：先在 128×72 的离屏画布上把群系混成连续色场，再平滑放大。
   ========================================================================= */

const HALF = WORLD / 2;
const CELL = 68;                       // 物件格边长（世界单位）
const CAMP_R = 620;                    // 营地半径：不刷怪、不长树

const GBW = 384, GBH = 216;
let GB = null;                         // 地面离屏画布
const _cellCache = new Map();

function smoothSector(a, c, half) {
  let d = Math.abs(((a - c + 1.5) % 1) - 0.5);
  return 1 - K.math.smoothstep(half * 0.55, half, d);
}

function biomeWeights(wx, wy) {
  const h = fbm(wx * 0.00092, wy * 0.00092, SEED + 3, 4);
  const m = fbm(wx * 0.00131, wy * 0.00131, SEED + 17, 3);
  const t = fbm(wx * 0.00107, wy * 0.00107, SEED + 29, 3);
  let ang = Math.atan2(wy, wx) / TAU;
  if (ang < 0) ang += 1;
  const s1 = smoothSector(ang, 0.0, 0.20);
  const s2 = smoothSector(ang, 0.333, 0.20);
  const s3 = smoothSector(ang, 0.667, 0.20);
  const r = Math.sqrt(wx * wx + wy * wy) / HALF;

  const w = new Array(6);
  w[0] = 0.55 * (1 - Math.abs(h - 0.46) * 1.7) + 0.16 + s1 * 0.10;                 // 草甸
  w[1] = (0.30 + m * 1.25) * (0.30 + s1 * 1.35) * (1 - K.math.smoothstep(0.62, 0.9, h)); // 密林
  w[2] = (0.20 + m * 1.40) * (0.15 + s2 * 1.55) * (1 - K.math.smoothstep(0.52, 0.82, h)); // 沼泽
  w[3] = K.math.smoothstep(0.50, 0.80, h) * (0.55 + s2 * 0.45);                     // 岩地
  w[4] = K.math.smoothstep(0.64, 0.92, h) * (0.35 + s2 * 1.0) * (1 - s3 * 0.55);    // 霜原
  w[5] = (0.10 + s3 * 1.7) * (0.30 + t * 1.1);                                      // 焦土
  let sum = 0;
  for (let i = 0; i < 6; i++) { w[i] = Math.max(0, w[i]); sum += w[i]; }
  if (sum <= 0) { w[0] = 1; sum = 1; }
  for (let i = 0; i < 6; i++) w[i] /= sum;
  return w;
}

function biomeIdxAt(wx, wy) {
  const w = biomeWeights(wx, wy);
  let best = 0;
  for (let i = 1; i < 6; i++) if (w[i] > w[best]) best = i;
  return best;
}

function biomeMix(wx, wy) {
  const w = biomeWeights(wx, wy);
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < 6; i++) {
    r += BIOMES[i].rgb[0] * w[i];
    g += BIOMES[i].rgb[1] * w[i];
    b += BIOMES[i].rgb[2] * w[i];
  }
  return [r, g, b];
}

function outOfWorld(x, y) {
  return Math.abs(x) > HALF - 40 || Math.abs(y) > HALF - 40;
}

/* ---------------- 地面色场 ---------------- */
function buildGround() {
  GB = document.createElement('canvas');
  GB.width = GBW; GB.height = GBH;
  const g = GB.getContext('2d');
  const img = g.createImageData(GBW, GBH);
  const d = img.data;
  for (let py = 0; py < GBH; py++) {
    for (let px = 0; px < GBW; px++) {
      const wx = (px / (GBW - 1) - 0.5) * WORLD;
      const wy = (py / (GBH - 1) - 0.5) * WORLD;
      let c = biomeMix(wx, wy);
      // 营地半径内压成踩踏土色：营地不该出现别的生物群系的白雾色块
      const dc = Math.sqrt(wx * wx + wy * wy);
      if (dc < CAMP_R * 1.3) {
        let k = 1 - dc / (CAMP_R * 1.3);
        k = k * k * 0.62;
        c = [
          c[0] * (1 - k) + 116 * k,
          c[1] * (1 - k) + 99 * k,
          c[2] * (1 - k) + 70 * k
        ];
      }
      // 细节噪声：让色块不至于像渐变图
      const n = fbm(wx * 0.0075, wy * 0.0075, SEED + 91, 2) - 0.5;
      const n2 = (hash2(px, py, SEED + 7) - 0.5) * 0.13;
      const shade = (1 + n * 0.30 + n2) * 1.12;
      const i = (py * GBW + px) * 4;
      d[i] = clamp(c[0] * shade + 6, 0, 255);
      d[i + 1] = clamp(c[1] * shade + 7, 0, 255);
      d[i + 2] = clamp(c[2] * shade + 4, 0, 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/* ---------------- 物件：按格确定性生成 ---------------- */
function cellProps(cx, cy) {
  const key = cx + ',' + cy;
  const hit = _cellCache.get(key);
  if (hit) return hit;

  const wx0 = cx * CELL, wy0 = cy * CELL;
  const out = [];
  const inCamp = Math.sqrt((wx0 + CELL / 2) ** 2 + (wy0 + CELL / 2) ** 2) < CAMP_R;
  if (!inCamp) {
    const bi = biomeIdxAt(wx0 + CELL / 2, wy0 + CELL / 2);
    const seedH = hash2(cx, cy, SEED + 555);
    const r = rngOf(Math.floor(seedH * 4294967295));
    const dens = [0.14, 0.48, 0.30, 0.22, 0.28, 0.36][bi];
    const n = r() < dens ? (1 + Math.floor(r() * 2)) : 0;
    for (let i = 0; i < n; i++) {
      // 分层撒点：把格竖着切开，每个物件落在自己那条里，避免聚成一堆挡出死缝
      const colW = CELL / Math.max(1, n);
      const px = wx0 + colW * i + r() * colW;
      const py = wy0 + r() * CELL;
      // 营地里不长东西：按物件实际坐标判，不按格中心
      if (Math.sqrt(px * px + py * py) < CAMP_R) continue;
      const t = r();
      let type = 'tree';
      if (bi === 0) type = t < 0.32 ? 'grass' : (t < 0.72 ? 'tree' : 'rock');
      else if (bi === 1) type = t < 0.12 ? 'grass' : (t < 0.82 ? 'tree' : 'rock');
      else if (bi === 2) type = t < 0.42 ? 'reed' : (t < 0.74 ? 'stump' : 'pool');
      else if (bi === 3) type = t < 0.62 ? 'rock' : (t < 0.88 ? 'pillar' : 'grass');
      else if (bi === 4) type = t < 0.55 ? 'rock' : (t < 0.86 ? 'pine' : 'grass');
      else type = t < 0.30 ? 'stump' : (t < 0.58 ? 'rock' : (t < 0.84 ? 'pillar' : 'ash'));
      const radius = type === 'tree' ? 12 + r() * 6
        : type === 'pine' ? 11 + r() * 5
          : type === 'rock' ? 9 + r() * 7
            : type === 'pillar' ? 10 + r() * 4
              : type === 'stump' ? 8 + r() * 4
                : type === 'pool' ? 14 + r() * 8
                  : 0;
      const solid = radius > 0 && type !== 'grass' && type !== 'reed' && type !== 'ash';
      // 保证通道：与已放下的实心物件留出至少 26px 净空，够玩家（直径 22）挤过去
      if (solid) {
        let tooClose = false;
        for (let j = 0; j < out.length; j++) {
          const q = out[j];
          if (!q.solid) continue;
          if (Math.hypot(px - q.x, py - q.y) < radius + q.r + 26) { tooClose = true; break; }
        }
        if (tooClose) continue;
      }
      out.push({
        x: px, y: py, type, r: radius, solid,
        v: r(),                       // 造型变体
        slow: type === 'pool' ? 0.55 : (type === 'reed' ? 0.8 : 1)
      });
    }
  }
  if (_cellCache.size > 4200) _cellCache.clear();
  _cellCache.set(key, out);
  return out;
}

function propsNear(x, y, pad) {
  const out = [];
  const c0x = Math.floor((x - pad) / CELL), c1x = Math.floor((x + pad) / CELL);
  const c0y = Math.floor((y - pad) / CELL), c1y = Math.floor((y + pad) / CELL);
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      const arr = cellProps(cx, cy);
      for (let i = 0; i < arr.length; i++) out.push(arr[i]);
    }
  }
  return out;
}

// 把圆从实体里推出来（物件是静态圆）
function resolveProps(e) {
  const ox = e.x, oy = e.y;
  let touched = false;
  // 多遍求解：单遍在两物夹角处会互相推回，推完一遍再推一遍
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    const near = propsNear(e.x, e.y, 60);
    for (let i = 0; i < near.length; i++) {
      const p = near[i];
      if (!p.solid) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const rr = e.r + p.r;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (rr - d) + 0.02;
        e.x += (dx / d) * push;
        e.y += (dy / d) * push;
        moved = true; touched = true;
      }
    }
    if (!moved) break;
  }
}

/* 脱困：从 (fromX,fromY) 向外找第一个不重叠的落脚点，直接挪过去。
   用于「想走但一点没走」的夹缝稳态——两棵树之间卡死时玩家连方向键都没反应。 */
function unstick(e, fromX, fromY) {
  for (let ring = 4; ring <= 48; ring += 4) {
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6;
      const nx = fromX + Math.cos(a) * ring, ny = fromY + Math.sin(a) * ring;
      let free = true;
      const around = propsNear(nx, ny, 56);
      for (let j = 0; j < around.length; j++) {
        const q = around[j];
        if (!q.solid) continue;
        const ddx = nx - q.x, ddy = ny - q.y, rq = e.r + q.r;
        if (ddx * ddx + ddy * ddy < rq * rq) { free = false; break; }
      }
      if (free) {
        e.x = nx; e.y = ny; e.vx = 0; e.vy = 0;
        if (typeof K !== 'undefined' && K.Attrib) K.Attrib.push({ type: 'unstuck', from: [Math.round(fromX), Math.round(fromY)], to: [Math.round(nx), Math.round(ny)] });
        return true;
      }
    }
  }
  return false;
}

/* ---------------- 营地 ---------------- */
const CAMP = {
  x: 0, y: 0, r: CAMP_R,
  fire: { x: 0, y: 0 },
  npcs: [
    { x: -118, y: 74, name: '铁匠', say: '剑断了就回来，别硬撑。' },
    { x: 96, y: -86, name: '药师', say: '沼泽的水别喝，喝了也白喝。' },
    { x: 8, y: 148, name: '祭司', say: '三座门，三口棺材。你自己挑顺序。' }
  ]
};

/* ---------------- 地下城入口 ---------------- */
const GATES = [
  { ch: 1, x: 1580, y: -420, name: '林地深门', open: true },
  { ch: 2, x: -980, y: 1740, name: '霜沼裂口', open: true },
  { ch: 3, x: -1660, y: -1120, name: '焦土窑', open: true }
];

/* ---------------- 地下城：房间图 ---------------- */
function genDungeon(chIndex) {
  const ch = CHAPTERS[chIndex];
  const R = 7;                     // 7×7 房间格
  const r = rngOf(SEED + chIndex * 977 + 13);
  const grid = [];
  for (let y = 0; y < R; y++) {
    grid.push([]);
    for (let x = 0; x < R; x++) grid[y].push(0);
  }
  // 随机游走凿出主路径
  let cx = 0, cy = Math.floor(R / 2);
  const path = [];
  const seen = new Set();
  let guard = 0;
  while (cx < R - 1 && guard++ < 200) {
    grid[cy][cx] = 1;
    path.push([cx, cy]);
    seen.add(cx + ',' + cy);
    const roll = r();
    if (roll < 0.55) cx++;
    else if (roll < 0.78) cy = clamp(cy + (r() < 0.5 ? -1 : 1), 0, R - 1);
    else cx++;
  }
  grid[cy][R - 1] = 1;
  path.push([R - 1, cy]);
  // 走廊加宽：随机再凿 6 间旁室
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(r() * R), y = Math.floor(r() * R);
    if (Math.abs(x - (R - 1)) + Math.abs(y - cy) < 2) continue;
    grid[y][x] = 1;
  }
  // 末间是 Boss 房
  const boss = [R - 1, cy];
  const rooms = [];
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if (grid[y][x]) rooms.push([x, y]);
  return {
    R, grid, rooms, boss,
    seed: SEED + chIndex * 977 + 13,
    hpMul: ch.hpMul, dmgMul: ch.dmgMul,
    total: rooms.length,
    cleared: 0
  };
}
