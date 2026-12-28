const fs = require('fs');
const s = fs.readFileSync('games/ascent.html', 'utf8');

const opens = [];
const closes = [];
let i = -1;
while ((i = s.indexOf('<!--', i + 1)) >= 0) opens.push(i);
let j = -1;
while ((j = s.indexOf('-->', j + 1)) >= 0) closes.push(j);
console.log('open <!-- = ' + opens.length + '  close --> = ' + closes.length);

// 逐个配对，看有没有落单的
let depth = 0, lastOpen = -1;
const marks = opens.map(p => ({ p, t: 'o' })).concat(closes.map(p => ({ p, t: 'c' }))).sort((a, b) => a.p - b.p);
marks.forEach(m => {
  if (m.t === 'o') { if (depth === 0) lastOpen = m.p; depth++; }
  else { depth = depth > 0 ? depth - 1 : -1; }
});
console.log('final depth = ' + depth + '  lastOpenAt = ' + lastOpen);

// 每个 script 起始位置是否落在未闭合注释里
const scriptPos = [];
let k = -1;
while ((k = s.indexOf('<script', k + 1)) >= 0) scriptPos.push(k);
scriptPos.forEach(p => {
  const line = s.slice(0, p).split('\n').length;
  // 判断 p 之前是否处于注释中
  let d = 0, lo = -1;
  marks.forEach(m => { if (m.p >= p) return; if (m.t === 'o') { if (d === 0) lo = m.p; d++; } else { d = d > 0 ? d - 1 : -1; } });
  console.log('script@' + p + ' (line ' + line + ') inComment=' + (d > 0) + (d > 0 ? ' openedAt=' + lo + ' line=' + s.slice(0, lo).split('\n').length : ''));
});
