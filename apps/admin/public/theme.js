// Apply the saved or system theme before first paint (no flash).
(function () {
  var t = null;
  try { t = localStorage.getItem('sargow_theme'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', t);
})();
