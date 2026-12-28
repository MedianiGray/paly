const fs = require('fs');
const ADD = `

**真机证据（线上 2026-12-28，build \`b7b822cf@20261228-1438\`）**

- \`docs/evidence/wild-camp-online.png\` —— 首屏营地：三顶帐篷、旗杆、木桶木箱、火堆石圈、三个木墩、三条指向各门的土路、右下可见带横杆的栅栏、右上雷达式小地图。
- \`docs/evidence/wild-build-online.png\` —— 页面 footer 的 BUILD 徽标与源码指纹一致，证明线上跑的就是这份源码。

这两张是「一屏一个完整的世界」与「产物即本次」的人判材料；量化那一半在闸门里（10 类实体 / 63 色 / 覆盖 1.0）。
`;
fs.appendFileSync('KERNEL.md', ADD, 'utf8');
console.log('ok');
