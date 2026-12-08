// Light / dark display. Loaded in <head> (not deferred) so the right theme is
// set before the page paints. The choice is remembered in this browser; with no
// choice saved, the site follows the device setting.
(() => {
  const KEY = 'mm-theme';
  const root = document.documentElement;
  const saved = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
  const system = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const apply = (t) => { root.dataset.theme = t; root.style.colorScheme = t; };
  const pick = saved();
  apply(pick === 'light' || pick === 'dark' ? pick : system());

  // Follow the device while the visitor hasn't chosen.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!saved()) { apply(system()); sync(); } });

  function sync() {
    const dark = root.dataset.theme === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
      b.setAttribute('aria-pressed', String(dark));
      b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      b.title = dark ? 'Light mode' : 'Dark mode';
    });
  }

  function toggle(btn) {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (_) { /* storage blocked: still switch for this page */ }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) { apply(next); sync(); return; }
    // A circle of the new theme grows out of the button.
    const r = btn.getBoundingClientRect();
    root.style.setProperty('--vt-x', `${r.left + r.width / 2}px`);
    root.style.setProperty('--vt-y', `${r.top + r.height / 2}px`);
    root.classList.add('theme-switching');
    const vt = document.startViewTransition(() => { apply(next); sync(); });
    vt.finished.finally(() => root.classList.remove('theme-switching'));
  }

  document.addEventListener('DOMContentLoaded', () => {
    sync();
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => toggle(b)));
  });
})();
