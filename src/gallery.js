// The front page's small touches. Without scripts the page is complete: the
// doors are open and every light is on.
(function () {
  // Depth: the hero frames drift at different depths as the pointer moves, and
  // each work tilts slightly toward the pointer. Mouse and trackpad only, and
  // never for anyone who has asked for reduced motion.
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (finePointer.matches && !calm.matches) {
    var salon = document.querySelector('.salon');
    var hero = document.querySelector('.hero');
    if (salon && hero) {
      var raf = 0;
      hero.addEventListener('pointermove', function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          var r = hero.getBoundingClientRect();
          salon.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
          salon.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
        });
      });
      hero.addEventListener('pointerleave', function () {
        salon.style.setProperty('--px', 0);
        salon.style.setProperty('--py', 0);
      });
    }

    document.querySelectorAll('.work').forEach(function (work) {
      var frame = work.querySelector('.frame');
      work.addEventListener('pointermove', function (e) {
        var r = frame.getBoundingClientRect();
        var x = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
        var y = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
        work.classList.add('tilting');
        frame.style.setProperty('--tx', (x * 8).toFixed(2) + 'deg');
        frame.style.setProperty('--ty', (-y * 6).toFixed(2) + 'deg');
      });
      work.addEventListener('pointerleave', function () {
        work.classList.remove('tilting');
        frame.style.removeProperty('--tx');
        frame.style.removeProperty('--ty');
      });
    });
  }

  // Entering a room. Where the browser can tie animation to scrolling, the
  // doorway opens in CSS alone (see .door in styles.css). Elsewhere this
  // writes how far you are through each threshold into --p, once per frame,
  // and only for thresholds on screen. The spotlights come up on each work
  // as you reach it.
  if (!('IntersectionObserver' in window) || calm.matches) return;
  var root = document.documentElement;
  // ?doors=js forces the scripted path, to check it in a browser that has both.
  var scrollLinked = window.CSS && CSS.supports('animation-timeline: view()') && location.search.indexOf('doors=js') < 0;
  root.classList.add('lights');

  var lit = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('on');
      lit.unobserve(e.target);
    });
  }, { threshold: 0.35 });
  document.querySelectorAll('.work').forEach(function (w) { lit.observe(w); });

  if (scrollLinked) return;
  root.classList.add('doors');
  var near = new Set();
  var queued = 0;
  function walk() {
    queued = 0;
    var vh = window.innerHeight;
    near.forEach(function (t) {
      var r = t.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      t.style.setProperty('--p', p.toFixed(4));
    });
  }
  function queue() { if (!queued) queued = requestAnimationFrame(walk); }
  var watch = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { near.add(e.target); return; }
      // Off screen after a fast scroll: settle fully open above, closed below.
      near.delete(e.target);
      e.target.style.setProperty('--p', e.boundingClientRect.bottom < 0 ? 1 : 0);
    });
    queue();
  });
  document.querySelectorAll('.threshold').forEach(function (t) {
    // Doors above where the page opens (a reload halfway down) start open.
    if (t.getBoundingClientRect().bottom < 0) t.style.setProperty('--p', 1);
    else t.style.setProperty('--p', 0);
    watch.observe(t);
  });
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
})();
