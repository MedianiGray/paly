// 计算源码指纹：kernel.js + wild-1..8 按固定顺序拼接的 sha256 前 8 位。
// 用途：BUILD 徽标的前半段。源码一改，这个号必变，且任何人可复算——
// 避免「HEAD 短号」那种「产物生成在 commit 之前、footer 永远落后一版」的错位。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PARTS = path.join(ROOT, 'games', '_parts');

function srcId(prefix) {
  const p = prefix || 'wild';
  const files = [path.join(ROOT, 'assets', 'kernel.js'), path.join(PARTS, `${p}-1.html`)];
  for (let i = 2; i <= 8; i++) files.push(path.join(PARTS, `${p}-${i}.js`));
  const h = crypto.createHash('sha256');
  for (const f of files) {
    h.update(path.basename(f) + '\u0000');
    h.update(fs.readFileSync(f));
    h.update('\u0000');
  }
  return h.digest('hex').slice(0, 8);
}

module.exports = { srcId };

if (require.main === module) console.log(srcId(process.argv[2] || 'wild'));
