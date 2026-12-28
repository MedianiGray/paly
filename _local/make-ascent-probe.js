// 生成探针副本：在每段脚本首尾插标记，判断"没执行"还是"中途抛错"
const fs = require('fs');
let s = fs.readFileSync('games/ascent.html', 'utf8');

const tags = [];
let idx = 0;
s = s.replace(/<script>/g, () => {
  const n = idx++;
  tags.push(n);
  return '<script>window.__boot' + n + '="in";';
});

// 在每个 </script> 前插结束标记
idx = 0;
s = s.replace(/<\/script>/g, () => {
  const n = idx++;
  return 'window.__boot' + n + 'end="out";</script>';
});

fs.writeFileSync('games/_probe-ascent.html', s, 'utf8');
console.log('probe written, scripts=' + idx);
