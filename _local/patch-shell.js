const fs = require('fs');
const p = '_local/pages.js';
let s = fs.readFileSync(p, 'utf8');

// 1) drive 串：settle 先取快照，shell 最后跑（它会 resetRun）
const before = s;
s = s.replace('return{feel:lat,', 'var stl=__settle();return{feel:lat,');
s = s.replace('settle:__settle(),mode:s2.mode}', 'settle:stl,mode:s2.mode,shell:__shell()}');
if (s === before) throw new Error('drive anchor missing');

// 2) wild 的「独立外壳」从 manual 改为可自动验证
s = s.replace(
  "shell: { strength: 'manual', why: '菜单/暂停/重开是否条条有出路，需人走一遍' }",
  "shell: { strength: 'proven', why: 'Esc→暂停→继续/弃局→结算→再来一局，九步逐个走通且重开后归零', probe: (b) => { const s = b.driveResult && b.driveResult.shell; return !!(s && s.ok); }, read: (b) => { const s = b.driveResult && b.driveResult.shell; return s ? (s.ok ? s.steps.length + ' 步全通' : '卡在 ' + (s.bad || []).join(',')) : 'n/a'; } }"
);

fs.writeFileSync(p, s);
console.log('drive=' + (s.indexOf('shell:__shell()') >= 0) + ' shellProven=' + /shell: \{ strength: 'proven'/.test(s));
