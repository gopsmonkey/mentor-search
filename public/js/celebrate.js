// The celebration overlay (views/partials/celebrate.ejs): confetti, focus, and
// closing it without a page load. Without this script the buttons still work as
// a normal form.
(() => {
  const root = document.querySelector('[data-celebrate]');
  if (!root) return;
  const form = root.querySelector('[data-cele-form]');
  const buttons = [...form.querySelectorAll('button')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const before = document.activeElement;
  document.documentElement.classList.add('cele-open');
  // the rest of the page can't be reached while it's open
  const others = [...document.body.children].filter((el) => el !== root && !el.contains(root) && el.tagName !== 'SCRIPT');
  others.forEach((el) => { el.inert = true; });
  setTimeout(() => buttons[0].focus({ preventScroll: true }), reduce ? 0 : 1100);

  let done = false;
  function close(next) {
    if (done) return; done = true;
    const token = form.querySelector('[name=_csrf]').value;
    const sent = fetch(form.action, { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'x-csrf-token': token },
      body: new URLSearchParams({ _csrf: token, next }) }).catch(() => {});
    if (next !== location.pathname) { sent.then(() => { location.href = next; }); return; }
    root.classList.add('is-leaving');
    setTimeout(() => {
      root.remove(); others.forEach((el) => { el.inert = false; });
      document.documentElement.classList.remove('cele-open');
      if (before && before.focus) before.focus({ preventScroll: true });
    }, reduce ? 0 : 320);
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); close((e.submitter || buttons[buttons.length - 1]).value); });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(root.querySelector('[data-cele-stay]').value); }
    if (e.key === 'Tab') {   // keep focus on the two buttons
      const i = buttons.indexOf(document.activeElement);
      e.preventDefault(); buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    }
  });

  // ---- confetti: one burst from behind Em, then a light drizzle for a few seconds
  if (reduce) return;
  const cv = root.querySelector('.cele-confetti');
  const x = cv.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  let W = 0, H = 0;
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); addEventListener('resize', size);
  const COLS = ['#C6F432', '#5FF2D6', '#FFFFFF', '#FF9FB2', '#FFD23F', '#9EC1FF'];
  const bits = [];
  const add = (n, burst) => {
    for (let i = 0; i < n; i++) {
      const a = burst ? -Math.PI / 2 + (Math.random() - 0.5) * 2.4 : Math.PI / 2, v = burst ? 7 + Math.random() * 9 : 1 + Math.random() * 2;
      bits.push({ x: burst ? W / 2 + (Math.random() - 0.5) * 60 : Math.random() * W, y: burst ? H * 0.36 : -20,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
        w: 6 + Math.random() * 7, h: 9 + Math.random() * 9, c: COLS[(Math.random() * COLS.length) | 0], round: Math.random() < 0.25, life: 0 });
    }
  };
  const t0 = performance.now();
  let fired = false, last = t0;
  (function tick(now) {
    if (!root.isConnected) return;
    const dt = Math.min(2, (now - last) / 16.7); last = now;
    const t = now - t0;
    if (!fired && t > 520) { add(150, true); fired = true; }
    if (t > 900 && t < 4200 && Math.random() < 0.5) add(1, false);
    x.clearRect(0, 0, W, H);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.vy += 0.24 * dt; b.vx *= Math.pow(0.985, dt); b.vy = Math.min(b.vy, 5.5);
      b.x += (b.vx + Math.sin((t + i * 60) / 300) * 0.6) * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      if (b.y > H + 30) { bits.splice(i, 1); continue; }
      x.save(); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c;
      if (b.round) { x.beginPath(); x.arc(0, 0, b.w / 2, 0, Math.PI * 2); x.fill(); }
      else { x.scale(1, Math.abs(Math.cos(b.r * 1.7)) * 0.8 + 0.2); x.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); }
      x.restore();
    }
    if (bits.length || t < 4200) requestAnimationFrame(tick);
  })(t0);
})();
