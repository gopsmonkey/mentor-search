// Home page: the click-to-explore sections under the 3D intro.
// Each one works without JavaScript (native <details>, the first quote shown);
// this adds the animation and the extra controls.
(() => {
  const MM = window.MM || {};
  const resize = (el, fn) => (MM.resize ? MM.resize(el, fn) : fn());
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------- "Why this match?"
  document.querySelectorAll('.m-why-btn').forEach((btn) => {
    const list = document.getElementById(btn.getAttribute('aria-controls'));
    if (!list) return;
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      const card = btn.closest('.m-panel');
      const apply = () => { btn.setAttribute('aria-expanded', String(open)); list.hidden = !open; btn.textContent = open ? 'Hide reasons' : 'Why this match?'; };
      if (card && !card.closest('.is-deck')) resize(card, apply); else apply();
    });
  });

  // ---------------------------------------------------- field explorer: one card open at a time
  const fx = document.querySelector('[data-fields]');
  if (fx) {
    const cards = [...fx.querySelectorAll('.fx-card')];
    const column = () => getComputedStyle(fx).flexDirection === 'column';
    cards.forEach((d, i) => {
      const sum = d.querySelector('summary');
      sum.addEventListener('click', (e) => {
        e.preventDefault();
        if (d.open) return;   // keep one open; pick another to switch
        if (column() && MM.animateDetails) { MM.animateDetails(d, true); return; }
        cards.forEach((o) => { if (o !== d && o.open) { o.removeAttribute('name'); o.open = false; o.setAttribute('name', 'field'); } });
        d.open = true;
      });
      // arrow keys move between fields
      sum.addEventListener('keydown', (e) => {
        const k = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!k) return;
        e.preventDefault();
        const next = cards[(i + k + cards.length) % cards.length].querySelector('summary');
        next.focus();
        next.click();
      });
    });
  }

  // ---------------------------------------------------- Ask Em: pick a question, the reply card resizes to fit
  const demo = document.querySelector('[data-em-demo]');
  if (demo) {
    const reply = demo.querySelector('[data-em-reply]');
    const bubble = reply.querySelector('.m-em-bubble');
    const btns = [...demo.querySelectorAll('.m-em-prompts button')];
    let typing = 0;
    btns.forEach((b) => b.addEventListener('click', () => {
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const text = b.dataset.reply;
      clearInterval(typing);
      // Em "thinks" (dots), then the card resizes to the full answer and it types in.
      resize(reply, () => { bubble.textContent = ''; bubble.classList.add('is-typing'); });
      setTimeout(() => {
        bubble.classList.remove('is-typing');
        resize(reply, () => { bubble.textContent = text; });
        if (reduce) return;
        const spans = text.split(/(\s+)/);
        bubble.style.minHeight = bubble.offsetHeight + 'px';   // hold the final size while it types
        bubble.textContent = '';
        let n = 0;
        typing = setInterval(() => {
          bubble.textContent += spans.slice(n, n + 2).join('');
          n += 2;
          if (n >= spans.length) { clearInterval(typing); bubble.style.minHeight = ''; }
        }, 28);
      }, reduce ? 0 : 520);
    }));
  }

  // ---------------------------------------------------- testimonial carousel (card resizes between quotes)
  const qc = document.querySelector('[data-quotes]');
  if (qc) {
    const slides = [...qc.querySelectorAll('.m-quote')];
    const count = qc.querySelector('[data-q-count]');
    let i = 0;
    const go = (k) => {
      const next = (k + slides.length) % slides.length;
      if (next === i) return;
      const dir = k > i ? 1 : -1;
      resize(qc, () => {
        slides[i].hidden = true; slides[i].classList.remove('is-active');
        i = next;
        slides[i].hidden = false; slides[i].classList.add('is-active');
        slides[i].style.setProperty('--q-from', dir * 24 + 'px');
        if (count) count.textContent = `${i + 1} / ${slides.length}`;
      });
    };
    qc.querySelector('[data-q-prev]')?.addEventListener('click', () => go(i - 1));
    qc.querySelector('[data-q-next]')?.addEventListener('click', () => go(i + 1));
    qc.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); });
  }

  // ---------------------------------------------------- numbers count up when they scroll into view
  const nums = document.querySelectorAll('[data-count-to]');
  if (nums.length && !reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const el = e.target, to = Number(el.dataset.countTo) || 0, t0 = performance.now();
      const tick = (now) => {
        const k = Math.min(1, (now - t0) / 1100), v = Math.round(to * (1 - Math.pow(1 - k, 3)));
        el.textContent = v.toLocaleString();
        if (k < 1) requestAnimationFrame(tick);
      };
      el.textContent = '0';
      requestAnimationFrame(tick);
    }), { threshold: 0.6 });
    nums.forEach((n) => io.observe(n));
  }
})();
