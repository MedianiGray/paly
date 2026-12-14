/* 门户作品墙渲染：从数据层 works.js 取 live 作品建卡。
   渲染必须在 portal.js 之前完成（arm 分组、回车进入、细光高光都绑到卡片上）。
   卡片结构：外层 .card 容器，内层 .card-main 作品主链接 + .card-src 自有仓库源码外链。
   不做跳转拦截，无 JS 时回退到手写卡片（本页切到数据驱动后由本脚本接管）。 */
(function () {
  'use strict';

  var host = document.getElementById('games');
  if (!host || !window.WORKS || !window.WORKS.length) return;

  var SRC_BASE = 'https://github.com/MedianiGray/paly/blob/main/';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var live = window.WORKS.filter(function (w) { return w.status === 'live'; });
  var frag = document.createDocumentFragment();

  live.forEach(function (w, i) {
    var num = String(i + 1).padStart(2, '0');
    var ch = (w.title || '').trim().charAt(0);
    var card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('data-cat', w.cat);
    if (w.kind === 'hub') card.setAttribute('data-kind', 'hub');

    var main = document.createElement('a');
    main.className = 'card-main';
    main.href = w.href;
    main.innerHTML =
      '<div class="card-cover" data-cat="' + esc(w.cat) + '"><span class="cc-ch">' + esc(ch) + '</span></div>' +
      '<div class="card-top"><span class="num">' + esc(num) + '</span>' +
      '<span class="tag">' + esc(w.tag) + '</span>' +
      (w.kind === 'hub' ? '<span class="tag tag-hub">入口 · 10 局</span>' : '') + '</div>' +
      '<h2>' + esc(w.title) + '</h2>' +
      '<p>' + esc(w.desc) + '</p>' +
      '<p class="aim"><b>目标</b>' + esc(w.aim) + '</p>' +
      '<div class="card-foot"><span class="keys">' + esc(w.keys) + '</span>' +
      '<span class="go">进入 →</span></div>';

    var src = document.createElement('a');
    src.className = 'card-src';
    src.href = SRC_BASE + w.href;
    src.target = '_blank';
    src.rel = 'noopener';
    src.textContent = '源码';
    src.setAttribute('aria-label', '查看本条源码（新标签打开）');

    card.appendChild(main);
    card.appendChild(src);
    frag.appendChild(card);
  });

  host.appendChild(frag);
})();
