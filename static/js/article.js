(function () {
  var root = document.documentElement;

  // Coming from the homepage, Back returns to the exact spot the reader left.
  document.querySelector('.back').addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || history.length < 2) return;
    if (document.referrer.split('#')[0] !== location.origin + '/') return;
    e.preventDefault();
    history.back();
  });

  // Show the title in the top bar once the heading has scrolled away.
  var h1 = document.querySelector('h1');
  new IntersectionObserver(function (e) {
    root.classList.toggle('past-title', !e[0].isIntersecting && e[0].boundingClientRect.top < 80);
  }, { rootMargin: '-60px 0px 0px 0px' }).observe(h1);

  // Mark the section being read in the contents list.
  var links = [].slice.call(document.querySelectorAll('.contents a'));
  if (links.length) {
    var heads = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
    var queued = false;
    var mark = function () {
      queued = false;
      var now = -1;
      heads.forEach(function (h, i) { if (h.getBoundingClientRect().top < innerHeight * 0.3) now = i; });
      links.forEach(function (a, i) {
        if (i === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    };
    addEventListener('scroll', function () {
      if (!queued) { queued = true; requestAnimationFrame(mark); }
    }, { passive: true });
    mark();
  }

  // Images grow from their place in the text to full size, and back.
  var images = document.querySelectorAll('.content img:not(.formula)');
  if (!images.length) return;
  var dialog = document.createElement('dialog');
  dialog.className = 'zoom';
  dialog.setAttribute('aria-label', 'Image');
  var big = document.createElement('img');
  dialog.appendChild(big);
  document.body.appendChild(dialog);
  var source = null;

  function morph(from, to, change) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    root.classList.add('zooming');
    from.style.viewTransitionName = 'zoom';
    document.startViewTransition(function () {
      from.style.viewTransitionName = '';
      to.style.viewTransitionName = 'zoom';
      change();
    }).finished.finally(function () {
      to.style.viewTransitionName = '';
      root.classList.remove('zooming');
    });
  }
  function open(img) {
    source = img;
    big.src = img.src;
    big.alt = img.alt;
    big.decode().catch(function () {}).then(function () { morph(img, big, function () { dialog.showModal(); }); });
  }
  function close() { morph(big, source, function () { dialog.close(); source.focus({ preventScroll: true }); }); }

  images.forEach(function (img) {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.addEventListener('click', function () { open(img); });
    img.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(img); }
    });
  });
  dialog.addEventListener('click', close);
  dialog.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
})();
