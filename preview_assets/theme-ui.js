/* 外观设置：亮色/暗色 + 新年风格，localStorage 持久化，无外部依赖 */
(function () {
  'use strict';
  var K_THEME = 'site_theme', K_FESTIVE = 'site_festive';
  /* 工具页 / 记忆库等非节日页面不启用任何新年 UI（即使被直接引入） */
  var EXCLUDE = /^\/(TEST_FUNCION|Memory|tools|Notes|birthday|MiddleSchoolYearBook|PC_Monitor_Service|submissions)(\/|$)/i;
  var NO_FESTIVE = !!document.documentElement.hasAttribute('data-no-festive') || EXCLUDE.test(location.pathname);
  /* 新年档期：每年 12 月 20 日至次年 2 月 20 日（覆盖元旦、春节、元宵）。
     档期内且本机没有手动改过设置时，默认「新年风格 + 暗色模式」；档期外默认关闭新年风格。 */
  var SEASON = { startMonth: 12, startDay: 20, endMonth: 2, endDay: 20 };
  function inNewYearSeason(now) {
    now = now || new Date();
    var m = now.getMonth() + 1, d = now.getDate();
    var afterStart = m > SEASON.startMonth || (m === SEASON.startMonth && d >= SEASON.startDay);
    var beforeEnd = m < SEASON.endMonth || (m === SEASON.endMonth && d <= SEASON.endDay);
    return SEASON.startMonth <= SEASON.endMonth ? (afterStart && beforeEnd) : (afterStart || beforeEnd);
  }
  var IN_SEASON = inNewYearSeason();
  function read(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function defaultTheme() { return 'dark'; }
  function defaultFestive() { return IN_SEASON ? 'on' : 'off'; }

  function apply(theme, festive) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
    if (NO_FESTIVE) { document.documentElement.setAttribute('data-festive', 'off'); return; }
    document.documentElement.setAttribute('data-festive', festive === 'on' ? 'on' : 'off');
  }
  apply(read(K_THEME, defaultTheme()), read(K_FESTIVE, defaultFestive()));

  function build() {
    if (NO_FESTIVE) return;
    if (document.getElementById('tuWrap')) return;
    var wrap = document.createElement('div'); wrap.className = 'tu-wrap'; wrap.id = 'tuWrap';
    wrap.innerHTML =
      '<button class="tu-fab" id="tuFab" type="button" title="外观设置" aria-label="外观设置">✦</button>' +
      '<div class="tu-panel" id="tuPanel" role="dialog" aria-label="外观设置">' +
      '  <div class="tu-title">外 观 设 置</div>' +
      '  <div class="tu-row"><span>配色模式</span><div class="tu-seg">' +
      '    <button type="button" data-set-theme="light">☀ 亮色</button>' +
      '    <button type="button" data-set-theme="dark">☾ 暗色</button>' +
      '  </div></div>' +
      '  <div class="tu-row"><span>新年风格</span><button class="tu-switch" id="tuFestive" type="button" aria-label="切换新年风格"><i></i></button></div>' +
      '  <div class="tu-hint">设置会自动保存在本机浏览器</div>' +
      '</div>';
    document.body.appendChild(wrap);

    var layer = document.createElement('div'); layer.className = 'tu-festive'; layer.id = 'tuFestiveLayer';
    var glyphs = ['✦', '✧', '❄', '✦', '✶', '✧', '✦', '❄'];
    var colors = ['#f0c98a', '#f6dfb5', '#e8a07e', '#d8a46a', '#ffe9c4'];
    for (var i = 0; i < 20; i++) {
      var s = document.createElement('span'); s.className = 'tu-flake';
      s.textContent = glyphs[i % glyphs.length];
      s.style.left = ((i * 5.3 + Math.random() * 4) % 100).toFixed(1) + '%';
      s.style.setProperty('--tu-size', (11 + Math.random() * 10).toFixed(0) + 'px');
      s.style.setProperty('--tu-color', colors[i % colors.length]);
      s.style.setProperty('--tu-op', (0.35 + Math.random() * 0.45).toFixed(2));
      s.style.setProperty('--tu-dur', (11 + Math.random() * 13).toFixed(1) + 's');
      s.style.setProperty('--tu-delay', (-Math.random() * 18).toFixed(1) + 's');
      s.style.setProperty('--tu-sway', (Math.random() * 60 - 30).toFixed(0) + 'px');
      layer.appendChild(s);
    }
    document.body.appendChild(layer);

    var fab = document.getElementById('tuFab'), panel = document.getElementById('tuPanel');
    var festiveBtn = document.getElementById('tuFestive');
    function sync() {
      var t = document.documentElement.getAttribute('data-theme');
      var f = document.documentElement.getAttribute('data-festive');
      panel.querySelectorAll('[data-set-theme]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-set-theme') === t);
      });
      festiveBtn.classList.toggle('on', f === 'on');
      fab.classList.toggle('on', f === 'on');
      fab.textContent = f === 'on' ? '❄' : '✦';
    }
    sync();
    fab.addEventListener('click', function (e) {
      e.stopPropagation(); panel.classList.toggle('show');
    });
    wrap.addEventListener('click', function (e) { e.stopPropagation(); });
    panel.querySelectorAll('[data-set-theme]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-set-theme');
        save(K_THEME, t);
        apply(t, document.documentElement.getAttribute('data-festive'));
        sync();
      });
    });
    festiveBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-festive') === 'on' ? 'off' : 'on';
      save(K_FESTIVE, next);
      apply(document.documentElement.getAttribute('data-theme'), next);
      sync();
    });
    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target)) panel.classList.remove('show');
    });
    window.addEventListener('storage', function (e) {
      if (e.key === K_THEME || e.key === K_FESTIVE || !e.key) {
        apply(read(K_THEME, defaultTheme()), read(K_FESTIVE, defaultFestive()));
        sync();
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
