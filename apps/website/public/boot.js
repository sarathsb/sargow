// Runs in <head> before first paint (the CSP allows no inline scripts, so this is a file).
// html.js     → JavaScript is on: show the intro loader.
// html.motion → full scroll animations (off for prefers-reduced-motion or Save-Data).
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var conn = navigator.connection;
  var saveData = conn && conn.saveData;
  if (!reduce && !saveData) root.classList.add('motion');
  // Fail-safe: never leave the loader up if the app script fails to load.
  setTimeout(function () { root.classList.add('loaded'); }, 4000);
})();
