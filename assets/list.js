/* 门户作品墙渲染：从数据层 works.js 取 live 作品建卡。
   渲染必须在 portal.js 之前完成（arm 分组、回车进入、细光高光都绑在 .card 上）。
   不做跳转拦截，无 JS 时回退到手写卡片（本页切到数据驱动后由本脚本接管）。 */
(function () {
  'use strict';

  var host = document.getElementById('games');
  if (!host || !window.WORKS || !window.WORKS.length) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var live = window.WORKS.filter(function (w) { return w.status === 'live'; });
  var frag = document.createDocumentFragment();

  live.forEach(function (w, i) {
    var num = String(i + 1).padStart(2, '0');
    var a = document.createElement('a');
    a.className = 'card';
    a.href = w.href;
    a.innerHTML =
      '<div class="card-top"><span class="num">' + esc(num) + '</span>' +
      '<span class="tag">' + esc(w.tag) + '</span></div>' +
      '<h2>' + esc(w.title) + '</h2>' +
      '<p>' + esc(w.desc) + '</p>' +
      '<p class="aim"><b>目标</b>' + esc(w.aim) + '</p>' +
      '<div class="card-foot"><span class="keys">' + esc(w.keys) + '</span>' +
      '<span class="go">进入 →</span></div>';
    frag.appendChild(a);
  });

  host.appendChild(frag);
})();
