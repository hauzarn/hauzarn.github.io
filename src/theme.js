// The wall switch: black walls (the default) or white walls. The choice is
// remembered on this device. A small inline script in each page's head applies
// it before anything is drawn, so the page never flashes the wrong walls.
(function () {
  var root = document.documentElement;
  var btn = document.querySelector('.theme-toggle');
  if (!btn) return;
  var label = btn.querySelector('.label');

  function isLight() { return root.dataset.theme === 'light'; }
  function sync() { label.textContent = isLight() ? 'Black walls' : 'White walls'; }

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
    // Where the browser supports it, the walls cross-fade instead of snapping.
    if (document.startViewTransition && !calm) document.startViewTransition(apply);
    else apply();
  });
})();
