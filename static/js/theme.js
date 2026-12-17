// Loaded in <head> so the saved theme applies before first paint.
(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;

  document.addEventListener('click', function (e) {
    if (!e.target.closest('.theme-toggle')) return;
    var current = root.dataset.theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var next = current === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  // Pages restored by the browser's Back button may hold an older theme.
  addEventListener('pageshow', function (e) {
    var now = null;
    try { now = localStorage.getItem('theme'); } catch (e) {}
    if (e.persisted && now) root.dataset.theme = now;
  });
})();
