// Turns each room into a horizontal walk past the works on wide screens.
// Phones, short screens, reduced-motion users and anyone without the GSAP
// scripts get the plain stacked layout, which carries all the same content.
(function () {
  var wideEnough = window.matchMedia('(min-width: 1000px) and (min-height: 640px)');
  var stillPlease = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!window.gsap || !window.ScrollTrigger || !wideEnough.matches || stillPlease.matches) return;

  gsap.registerPlugin(ScrollTrigger);
  document.body.classList.add('walk');

  var triggers = [];

  document.querySelectorAll('.room').forEach(function (room) {
    var track = room.querySelector('.track');
    var distance = function () { return Math.max(0, track.scrollWidth - window.innerWidth); };

    var tween = gsap.to(track, {
      x: function () { return -distance(); },
      ease: 'none',
      scrollTrigger: {
        trigger: room,
        start: 'top top',
        end: function () { return '+=' + distance(); },
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    triggers.push({ room: room, track: track, st: tween.scrollTrigger, distance: distance });

    room.querySelectorAll('.work').forEach(function (work) {
      gsap.from(work.querySelector('.frame'), {
        y: 40, opacity: 0, duration: 0.9, ease: 'power2.out',
        scrollTrigger: { trigger: work, containerAnimation: tween, start: 'left 85%', toggleActions: 'play none none none' },
      });
    });
  });

  // Keyboard users: when a work off to the side gets focus, scroll the page
  // so that work sits in the middle of the screen.
  document.addEventListener('focusin', function (e) {
    var work = e.target.closest && e.target.closest('.work');
    if (!work) return;
    triggers.forEach(function (t) {
      if (!t.room.contains(work)) return;
      var d = t.distance();
      if (!d) return;
      var centre = work.offsetLeft - (window.innerWidth - work.offsetWidth) / 2;
      var progress = Math.min(1, Math.max(0, centre / d));
      window.scrollTo({ top: t.st.start + progress * (t.st.end - t.st.start), behavior: 'instant' });
    });
  });

  // Room links in the header should land at the start of the room's walk.
  document.querySelectorAll('.room-nav a, .enter').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var target = document.querySelector(a.getAttribute('href'));
      var t = triggers.filter(function (x) { return x.room === target; })[0];
      if (!t) return;
      e.preventDefault();
      window.scrollTo({ top: t.st.start + 1, behavior: 'smooth' });
      history.replaceState(null, '', a.getAttribute('href'));
    });
  });

  // Returning from an exhibit page with #work-slug: put that work in view.
  window.addEventListener('load', function () {
    ScrollTrigger.refresh();
    var hash = location.hash;
    if (hash.indexOf('#work-') === 0) {
      var work = document.querySelector(hash);
      if (work) {
        work.querySelector('a').focus({ preventScroll: true });
      }
    }
  });
})();
