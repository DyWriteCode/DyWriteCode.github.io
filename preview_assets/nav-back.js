/* 全站返回导航：左下角「返回上一层」「返回主页」按钮，独立作用域、无外部依赖 */
(function () {
  'use strict';
  if (document.getElementById('nbWrap')) return;

  var css = [
    ':root{--nb-bg:rgba(18,28,46,.90);--nb-fg:#f2ece2;--nb-border:rgba(216,164,106,.42);--nb-accent:#e6bc82;--nb-shadow:0 10px 30px rgba(0,0,0,.28)}',
    'html[data-theme="light"]{--nb-bg:rgba(255,251,244,.94);--nb-fg:#3c3027;--nb-border:rgba(181,101,75,.30);--nb-accent:#a66b43;--nb-shadow:0 10px 30px rgba(90,65,40,.16)}',
    '.nb-wrap{position:fixed;left:16px;bottom:16px;z-index:94;display:flex;gap:8px;align-items:center;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}',
    '.nb-btn{display:inline-flex;align-items:center;gap:6px;padding:9px 14px;border-radius:999px;border:1px solid var(--nb-border);',
    'background:var(--nb-bg);color:var(--nb-fg);font-size:12px;letter-spacing:.04em;line-height:1;cursor:pointer;',
    'box-shadow:var(--nb-shadow);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);text-decoration:none;',
    'transition:transform .22s ease,border-color .22s ease,color .22s ease}',
    '.nb-btn:hover{transform:translateY(-2px);border-color:var(--nb-accent);color:var(--nb-accent)}',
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

    var homeBtn = document.createElement('a');
    homeBtn.className = 'nb-btn';
    homeBtn.href = rootPrefix() + 'index.html';
    homeBtn.setAttribute('aria-label', '返回主页');
    homeBtn.title = '返回主页';
    homeBtn.innerHTML = '<span class="nb-ico">⌂</span><span>主页</span>';

    wrap.appendChild(backBtn);
    wrap.appendChild(homeBtn);
  }

  function mount() {
    if (!document.body || document.getElementById('nbWrap')) return;
    document.body.appendChild(wrap);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
