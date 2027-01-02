/* 全站返回导航：左下角「返回上一层」「返回主页」按钮，独立作用域、无外部依赖 */
(function () {
  'use strict';
  if (document.getElementById('nbWrap')) return;

  var ASSET_V = '20270102143146';
  var css = [
    ':root{--nb-bg:rgba(18,28,46,.80);--nb-fg:#f2ece2;--nb-accent:#e6bc82;--nb-shadow:0 12px 30px rgba(0,0,0,.30)}',
    'html[data-theme="light"]{--nb-bg:rgba(255,251,244,.88);--nb-fg:#3c3027;--nb-accent:#9c5f34;--nb-shadow:0 10px 30px rgba(90,65,40,.16)}',
    '.nb-wrap{position:fixed;left:16px;bottom:16px;z-index:94;display:flex;gap:8px;align-items:center;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}',
    '.nb-btn{display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:999px;border:0 !important;outline:none;box-shadow:none;',
    '-webkit-appearance:none;appearance:none;background:var(--nb-bg);color:var(--nb-fg);font-size:12px;letter-spacing:.04em;line-height:1;cursor:pointer;',
    'box-shadow:var(--nb-shadow);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);text-decoration:none;',
    'transition:transform .22s ease,color .22s ease,background .22s ease}',
    '.nb-btn:hover{transform:translateY(-2px);color:var(--nb-accent)}',
    '.nb-btn:active{transform:translateY(0)}',
    '.nb-btn .nb-ico{font-size:14px;line-height:1}',
    '@media(max-width:540px){.nb-wrap{left:12px;bottom:12px;gap:6px}.nb-btn{padding:8px 11px;font-size:11px}}',
    '@media(prefers-reduced-motion:reduce){.nb-btn{transition:none}}'
  ].join('');

  var style = document.createElement('style');
  style.id = 'nbStyle';
  style.textContent = css;
  document.head.appendChild(style);

  function isHome() {
    var p = location.pathname.replace(/\/+$/, '') || '';
    return p === '' || p === '/index.html' || p === '/index.htm';
  }

  function depth() {
    var segs = location.pathname.split('/').filter(Boolean);
    if (segs.length && /^index\./i.test(segs[segs.length - 1])) segs.pop();
    return segs.length;
  }
  function rootPrefix() {
    var d = depth();
    return d ? new Array(d + 1).join('../') : '';
  }

  function fallbackParent() {
    var segs = location.pathname.split('/').filter(Boolean);
    var file = (segs[segs.length - 1] || '').toLowerCase();
    if (!/^index\./.test(file)) {
      // 非 index 页面：优先回到同目录 index.html
      return 'index.html';
    }
    segs.pop(); // 去掉 index.html
    if (segs.length <= 1) return rootPrefix() + 'index.html';
    segs.pop(); // 退到上一层目录
    var up = new Array(segs.length + 1).join('../');
    return up + 'index.html';
  }

  /* 新年礼物页：从礼物链接直接进入后，不提供任何返回入口（既无「上一层」也无「主页」），
     并拦截浏览器返回键/手势，避免顺着上一级看到其他新年礼物 */
  function isGiftPage() {
    var p = location.pathname;
    return /\/(NewYear2027|NewYearCommon|NewYearTeacher|NewYearPrimary|NewYearXDF|NewYearSpark)(\/|\/index\.html?)?$/i.test(p);
  }

  function lockHistory() {
    if (!window.history || !history.pushState) return;
    function push() {
      try { history.pushState({ nbLock: 1 }, '', location.href); } catch (e) {}
    }
    if (!(history.state && history.state.nbLock)) push();
    window.addEventListener('popstate', push);
    window.addEventListener('pageshow', function (e) { if (e.persisted) push(); });
  }

  function sameOriginReferrer() {
    try {
      var ref = document.referrer;
      if (!ref) return false;
      var u = new URL(ref);
      return u.origin === location.origin && u.href !== location.href;
    } catch (e) { return false; }
  }

  var wrap = document.createElement('nav');
  wrap.className = 'nb-wrap';
  wrap.id = 'nbWrap';
  wrap.setAttribute('aria-label', '页面导航');

  if (isHome()) {
    var topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'nb-btn';
    topBtn.setAttribute('aria-label', '回到顶部');
    topBtn.innerHTML = '<span class="nb-ico">↑</span><span>回到顶部</span>';
    topBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    wrap.appendChild(topBtn);
  } else {
    var backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'nb-btn';
    backBtn.setAttribute('aria-label', '返回上一层页面');
    backBtn.innerHTML = '<span class="nb-ico">←</span><span>上一层</span>';
    backBtn.title = '返回上一层页面';
    backBtn.addEventListener('click', function () {
      if (sameOriginReferrer()) {
        history.back();
      } else {
        location.href = fallbackParent();
      }
    });
    wrap.appendChild(backBtn);

    var homeBtn = document.createElement('a');
    homeBtn.className = 'nb-btn';
    homeBtn.href = rootPrefix() + 'index.html';
    homeBtn.setAttribute('aria-label', '返回主页');
    homeBtn.title = '返回主页';
    homeBtn.innerHTML = '<span class="nb-ico">⌂</span><span>主页</span>';

    wrap.appendChild(homeBtn);
  }

  /* 新年 UI 只允许出现在节日 / 纪念类页面；工具页（TEST_FUNCION）、记忆库、tools 等一律不注入，
     避免飘落层、金色节日样式与悬浮按钮盖住页面操作 */
  function isFestivePage() {
    var p = location.pathname;
    /* 新年 UI 只出现在主页与 NewYear 目录：其余内容页一律关闭，避免装饰遮挡正文 */
    return isHome() || /^\/NewYear(\/|$)/i.test(p);
  }
  function syncUi() {
    var prefix = rootPrefix();
    var festivePage = isFestivePage();
    try {
      var t = localStorage.getItem('site_theme') === 'light' ? 'light' : 'dark';
      var f = 'off';
      if (festivePage) {
        f = localStorage.getItem('site_festive');
        if (f !== 'on' && f !== 'off') {
          /* 新年档期（12 月 20 日 — 次年 2 月 20 日）默认开启新年风格，与 theme-ui.js 保持一致 */
          var nd = new Date(), nm = nd.getMonth() + 1, nday = nd.getDate();
          var season = (nm > 12 || (nm === 12 && nday >= 20)) || (nm < 2 || (nm === 2 && nday <= 20));
          f = season ? 'on' : 'off';
        }
      }
      document.documentElement.setAttribute('data-theme', t);
      document.documentElement.setAttribute('data-festive', festivePage ? f : 'off');
      if (!festivePage) document.documentElement.setAttribute('data-no-festive', '1');
    } catch (e) {}
    /* 全站暗色兜底：修正老页面硬编码亮色，必须后于页面原样式加载 */
    if (!document.querySelector('link[href*="dark-fix.css"]')) {
      var dk = document.createElement('link');
      dk.rel = 'stylesheet';
      dk.href = prefix + 'preview_assets/dark-fix.css?v=' + ASSET_V;
      document.head.appendChild(dk);
    }
    if (!festivePage) {
      /* 兜底清理：即使页面自身引入了 theme-ui，也移除其挂载的悬浮入口与飘落层 */
      ['tuWrap', 'tuFestiveLayer'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el && el.parentNode) el.parentNode.removeChild(el);
      });
      return;
    }
    if (document.getElementById('tuWrap')) return;
    if (document.querySelector('link[href*="theme-ui.css"],script[src*="theme-ui.js"]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = prefix + 'preview_assets/theme-ui.css?v=' + ASSET_V;
    document.head.appendChild(link);
    var s = document.createElement('script');
    s.src = prefix + 'preview_assets/theme-ui.js?v=' + ASSET_V;
    (document.head || document.body).appendChild(s);
  }

  /* 若右下角外观按钮压住了页面原有操作按钮，自动上移避让 */
  function avoidOverlap() {
    var wrap = document.getElementById('tuWrap'), fab = document.getElementById('tuFab');
    if (!wrap || !fab || wrap.getAttribute('data-lift') === '1') return;
    var r = fab.getBoundingClientRect();
    var stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    var idx = -1;
    for (var i = 0; i < stack.length; i++) {
      if (stack[i].closest && stack[i].closest('#tuWrap')) { idx = i; break; }
    }
    if (idx < 0) return;
    var beneath = null;
    for (var j = idx + 1; j < stack.length; j++) {
      if (stack[j].closest && stack[j].closest('#tuWrap')) continue;
      beneath = stack[j];
      break;
    }
    if (!beneath || beneath === document.body || beneath === document.documentElement) return;
    if (beneath.closest && beneath.closest('button,a,input,select,textarea,[onclick]')) {
      var base = parseInt(getComputedStyle(wrap).bottom, 10) || 16;
      wrap.style.bottom = (base + 68) + 'px';
      wrap.setAttribute('data-lift', '1');
    }
  }

  /* 为各选择页下的礼物子页面补充烟花秀入口 */
  var fwWait = 0;
  function syncFirework() {
    if (!isFestivePage()) return;
    var prefix = rootPrefix();
    if (document.querySelector('script[src*="firework-text.js"]')) {
      if (window.FireworkShow || ++fwWait > 20) loadBoost();
      else setTimeout(syncFirework, 120);
      return;
    }
    var fw = document.createElement('script');
    fw.src = prefix + 'preview_assets/firework-text.js?v=' + ASSET_V;
    (document.head || document.body).appendChild(fw);
    loadBoost();
  }
  function loadBoost() {
    if (document.querySelector('script[src*="gift-boost.js"]')) return;
    var gb = document.createElement('script');
    gb.src = rootPrefix() + 'preview_assets/gift-boost.js?v=' + ASSET_V;
    (document.head || document.body).appendChild(gb);
  }

  function mount() {
    if (!document.body || document.getElementById('nbWrap')) return;
    if (isGiftPage()) {
      /* 礼物页：不挂任何返回按钮，并锁住历史记录 */
      lockHistory();
      syncUi();
      syncFirework();
      return;
    }
    document.body.appendChild(wrap);
    syncUi();
    syncFirework();
    setTimeout(avoidOverlap, 500);
    window.addEventListener('load', function () { setTimeout(avoidOverlap, 250); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
