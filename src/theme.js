// Dark mode (the default) or light mode. The choice is remembered on this
// device. A small inline script in each page's head applies it before anything
// is drawn, so the page never flashes the wrong theme. The storage key is still
// 'walls' so choices made on the earlier version of the site carry over.
(function () {
  var root = document.documentElement;
  var btn = document.querySelector('.theme-toggle');
  if (!btn) return;
  var label = btn.querySelector('.label');

  function isLight() { return root.dataset.theme === 'light'; }
  function sync() { label.textContent = isLight() ? 'Dark mode' : 'Light mode'; }

  btn.hidden = false;
  sync();

  btn.addEventListener('click', function () {
    var next = isLight() ? 'dark' : 'light';
    var apply = function () {
      if (next === 'light') root.dataset.theme = 'light';
      else delete root.dataset.theme;
      try { localStorage.setItem('walls', next); } catch (e) { /* private mode: fine, just not remembered */ }
      sync();
    };
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !calm) document.startViewTransition(apply);
    else apply();
  });
})();
