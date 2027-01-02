#!/usr/bin/env node
/* 外部基准对照闸门
 *
 *   node _local/bench.js            打屏
 *   node _local/bench.js --json     只吐 JSON
 *
 * 做的事情很窄：把 docs/bench.json 里每条「外部大项目的可数要件」拿去源码里找符号，
 * 数清哪几条在站内连影子都没有。它不判断体验好坏——符号在，不等于玩家舒服；
 * 但符号都不在，就是一定没有。所以这里的结论只有「有 / 无」两档，不给自己打分。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
/* 只看代码：assets/ 与 games/。
   总览页（core/quality/bench/index）是给人读的说明文字，里面提到「段位」「观战」
   不代表站内实现了这层——把它们算进去，判据就会用说明文字骗自己。 */
const SRC = [
  'assets',
  'games'
];

function walk(p, out) {
  const stat = fs.statSync(p);
  if (stat.isDirectory()) {
    for (const f of fs.readdirSync(p)) {
      if (f.startsWith('.') || f === 'node_modules') continue;
      walk(path.join(p, f), out);
    }
  } else if (/\.(html|js|css|json|md)$/.test(p)) {
    out.push(p);
  }
}

const files = [];
for (const s of SRC) {
  const p = path.join(ROOT, s);
  if (fs.existsSync(p)) walk(p, files);
}

const corpus = files.map(f => ({ f: path.relative(ROOT, f), t: fs.readFileSync(f, 'utf8') }));

const bench = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'bench.json'), 'utf8'));

const rows = bench.items.map(it => {
  const mk = pat => {
    try { return new RegExp(pat); } catch (e) { return /(?!)/; }
  };
  const haveRe = mk(it.check.have);
  const gapRe = mk(it.check.gap);
  const haveHit = corpus.filter(x => haveRe.test(x.t)).map(x => x.f);
  const gapHit = corpus.filter(x => gapRe.test(x.t)).map(x => x.f);
  const gapPages = gapHit.filter(f => f.startsWith('games/'));
  // 三档：这一层已铺开（gap 命中 >=3） / 只有零星影子（1-2） / 缺口成立（0）
  const state = gapHit.length >= 3 ? 'done' : gapHit.length >= 1 ? 'sparse' : 'gap';
  return {
    id: it.id,
    name: it.name,
    layer: it.layer,
    have: it.check.have,
    gap: it.check.gap,
    haveFiles: haveHit.length,
    havePages: haveHit.filter(f => f.startsWith('games/')).length,
    gapFiles: gapHit.length,
    gapPages: gapPages.length,
    gapSample: gapHit.slice(0, 4),
    state,
    // 有零件但缺关键层，和连零件都没有，是两件事
    base: haveHit.length ? 'parts' : 'bare',
    claim: it.paly.claim,
    source: it.source,
    evidence: it.evidence
  };
});

const total = rows.length;
const done = rows.filter(r => r.state === 'done').length;
const sparse = rows.filter(r => r.state === 'sparse').length;
const gap = rows.filter(r => r.state === 'gap').length;
const parts = rows.filter(r => r.base === 'parts').length;

const out = {
  at: new Date().toISOString().slice(0, 10),
  season: bench.season,
  scanned: corpus.length,
  scope: 'assets/ + games/（只看代码，不收总览页的说明文字）',
  total,
  done,
  sparse,
  gap,
  withParts: parts,
  rows
};

fs.writeFileSync(path.join(ROOT, 'docs', 'bench-status.json'), JSON.stringify(out, null, 2));

if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
  process.exit(0);
}

const bar = n => '#'.repeat(Math.min(12, n)) + '.'.repeat(Math.max(0, 12 - Math.min(12, n)));
console.log('');
console.log('外部基准对照 · ' + out.at + ' · 扫描 ' + corpus.length + ' 个文件');
console.log('条目 ' + total + '：这层已铺开 ' + done + ' / 零星 ' + sparse + ' / 缺口成立 ' + gap);
console.log('其中已有零件但缺关键层 ' + parts + ' 条，连零件都没有 ' + (total - parts) + ' 条');
console.log('');
for (const r of rows) {
  const mark = r.state === 'done' ? 'Y' : r.state === 'sparse' ? '~' : '-';
  const base = r.base === 'parts' ? '有零件' : '没零件';
  console.log(
    '[' + mark + '] ' + r.name + '  （' + r.layer + '，' + base + '）'
  );
  console.log('     件：' + String(r.haveFiles).padStart(3, ' ') + ' 文件（' + r.havePages + ' 页）' +
    '   缺：' + String(r.gapFiles).padStart(3, ' ') + ' 文件');
  console.log('     ' + r.claim);
  if (r.gapSample.length) console.log('     缺口命中：' + r.gapSample.join('  '));
  console.log('');
}
console.log('明细：docs/bench-status.json');
