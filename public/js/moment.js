// A "moment" (views/partials/moment.ejs): jingle, confetti, and taking it away
// when its time is up. Nothing to close: a click anywhere or Esc just skips ahead.
// Without this script the CSS still shows it and hides it on the same timer.
(() => {
  const root = document.querySelector('[data-moment]');
  if (!root) return;
  const P = window.mmParty || {};
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const big = root.classList.contains('mo-big');
  const life = Number(root.dataset.life) || 4200;
  document.documentElement.classList.add('mo-open');

  setTimeout(() => P.jingle && P.jingle(big ? 'big' : 'moment'), reduce ? 0 : 260);
  if (P.confetti) P.confetti(root.querySelector('.mo-confetti'), big
    ? { burstAt: 300, originY: 0.42, count: 190, drizzle: 4200 }
    : { burstAt: 320, originY: 0.42, count: 110, drizzle: 2600 });
  if (P.soundButton) P.soundButton(root.querySelector('[data-sound]'));

  let done = false;
  function leave() {
    if (done) return; done = true;
    clearTimeout(timer);
    root.classList.add('is-leaving');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { root.remove(); document.documentElement.classList.remove('mo-open'); }, reduce ? 0 : 420);
  }
  const timer = setTimeout(leave, life);
  function onKey(e) { if (e.key === 'Escape') leave(); }
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', (e) => { if (!e.target.closest('[data-sound]')) leave(); });
})();
