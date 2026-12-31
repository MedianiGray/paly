// 临时探针：跑一段 js 在页面主世界，打印结果。用法 node _local/peek.js <page> "<js>"
const { execFileSync } = require('child_process');
const path = require('path');
const H = path.join(__dirname, 'harness.js');
const ROOT = path.resolve(__dirname, '..');
const page = process.argv[2];
const js = process.argv[3] || 'return __probe()';
const env = Object.assign({}, process.env);
env.HARNESS_DRIVE = '(function(){' + js + '})()';
const out = execFileSync(process.execPath, [H, path.join(ROOT, 'games', page + '.html'), ''], {
  cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024, env
});
const r = JSON.parse(out);
console.log('DRIVE: ' + JSON.stringify(r.driveResult === undefined ? null : r.driveResult).slice(0, 3000));
