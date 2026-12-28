const fs = require('fs');
const p = 'games/ascent.html';
let s = fs.readFileSync(p, 'utf8');

const A = '      window.__kernel.Clock.tick(1 / 120, true);';
const B = '      update(1 / 120);';
if (s.indexOf(A) < 0) throw new Error('feel tick anchor missing');
s = s.split(A).join(B);

const C = "    var m0 = SAVE.mute;\n    toggleMute(); var m1 = SAVE.mute;\n    toggleMute();\n    step('静音可切', m0 !== m1, m0 + '->' + m1);";
const D = "    var m0 = muted;\n    toggleMute(); var m1 = muted;\n    toggleMute();\n    step('静音可切', m0 !== m1, String(m0) + '->' + String(m1));";
if (s.indexOf(C) < 0) throw new Error('mute anchor missing');
s = s.replace(C, D);

fs.writeFileSync(p, s, 'utf8');
console.log('ok len=' + s.length);
