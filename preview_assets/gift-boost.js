/* 礼物子页面通用烟花秀：为各选择页下的礼物/纪念子页面加一枚克制的「放一场烟花」按钮，
   复用 firework-text.js 的烟花拼字演出，不改动页面原有逻辑。 */
(function init() {
  'use strict';
  if (document.getElementById('gbFab')) return;
  if (!window.FireworkShow) {
    var wait = (window.__gbWait || 0) + 1;
    if (wait > 30) return;
    window.__gbWait = wait;
    setTimeout(init, 100);
    return;
  }
  var p = location.pathname;

  // 只覆盖礼物与纪念展示类子页面，排除工具、工作台、表单、数据页
  var isGift = /\/birthday\//i.test(p) || /\/MiddleSchoolYearBook\//i.test(p) ||
               /\/Notes\//i.test(p) || /\/TEST_FUNCION\/CARTON\//i.test(p) ||
               /\/NewYear2027\//i.test(p) || /\/NewYearCommon\//i.test(p);
  if (!isGift) return;
  // 已有专属烟花秀入口的页面不再重复添加悬浮按钮
  if (document.getElementById('showBtn') || document.getElementById('showMainBtn')) return;

  var lines = ['新年快乐'], caption = '新年快乐 · 愿你被温柔以待';
  if (/\/birthday\//i.test(p)) {
    lines = /zhongsinger/i.test(p) ? ['钟芯尔', '生日快乐'] : ['生日快乐'];
    caption = /zhongsinger/i.test(p) ? '钟芯尔 · 生日快乐' : '生日快乐 · 愿你被温柔以待';
  } else if (/\/MiddleSchoolYearBook\//i.test(p)) {
    lines = ['三年', '一起走过'];
    caption = '那些一起走过的日子，一直都在';
  } else if (/\/Notes\//i.test(p)) {
    lines = ['2027', '新年快乐'];
    caption = '新年快乐 · 愿每一个念头都有回响';
  }

  var btn = document.createElement('button');
  btn.id = 'gbFab';
  btn.type = 'button';
  btn.className = 'gb-fab';
  btn.innerHTML = '<span class="gb-ico">✦</span><span>放一场烟花</span>';
  var st = document.createElement('style');
  st.textContent = [
    '.gb-fab{position:fixed;left:16px;bottom:64px;z-index:94;display:inline-flex;align-items:center;gap:6px;',
    'padding:9px 14px;border-radius:999px;cursor:pointer;font-size:12px;letter-spacing:.04em;line-height:1;',
    'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;',
    'background:var(--nb-bg,rgba(18,28,46,.9));color:var(--nb-fg,#f2ece2);',
    'border:1px solid var(--nb-border,rgba(216,164,106,.42));',
    'box-shadow:var(--nb-shadow,0 10px 30px rgba(0,0,0,.28));backdrop-filter:blur(12px);',
    'transition:transform .22s ease,border-color .22s ease,color .22s ease}',
    '.gb-fab:hover{transform:translateY(-2px);border-color:var(--nb-accent,#e6bc82);color:var(--nb-accent,#e6bc82)}',
    '.gb-fab .gb-ico{font-size:14px;line-height:1;color:var(--nb-accent,#e6bc82)}',
    '@media(max-width:540px){.gb-fab{left:12px;bottom:58px;padding:8px 11px;font-size:11px}}'
  ].join('');
  document.head.appendChild(st);
  btn.addEventListener('click', function () {
    window.FireworkShow.show({ lines: lines, caption: caption });
  });
  function mount() {
    if (!document.body || document.getElementById('gbFab')) return;
    document.body.appendChild(btn);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
