// Motion used across the whole site. Four of these follow recipes from
// Transitions.dev (https://transitions.dev, licensed for use in projects), rewritten
// to fit MentorshipMatch's markup:
//   - 3D tilt             cards lean toward the pointer, with a soft glare
//   - Card resize         panels animate their size when their content changes
//   - Error state shake   fields shake and show a message when input is wrong
//   - Dropdown menu morph menus grow out of the button that opens them
// Everything here is an enhancement: with JavaScript off, or with reduced motion
// turned on, the site works the same without the animation.
(() => {
  const MM = (window.MM = window.MM || {});
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const token = (name, fallback) => {
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(v) ? v : fallback;
  };

  // =========================================================== Card resize
  // Change an element's content, then tween its box from the old size to the new one.
  MM.resize = function resize(el, change) {
    if (!el || reduce()) { change && change(); return; }
    const w0 = el.offsetWidth, h0 = el.offsetHeight;
    el.style.transition = 'none'; el.style.width = ''; el.style.height = '';
    change && change();
    const w1 = el.offsetWidth, h1 = el.offsetHeight;
    if (Math.abs(w0 - w1) < 1 && Math.abs(h0 - h1) < 1) { el.style.transition = ''; return; }
    const sizeW = Math.abs(w0 - w1) >= 1;
    el.classList.add('t-resize', 'is-resizing');
    if (sizeW) el.style.width = w0 + 'px';
    el.style.height = h0 + 'px';
    void el.offsetWidth;
    el.style.transition = '';
    if (sizeW) el.style.width = w1 + 'px';
    el.style.height = h1 + 'px';
    clearTimeout(el._resizeTimer);
    el._resizeTimer = setTimeout(() => {
      el.style.width = ''; el.style.height = '';
      el.classList.remove('is-resizing');
    }, token('--resize-dur', 300) + 40);
  };

  // Accordions (<details> outside menus) open and close with the same resize motion.
  function animateDetails(d, open) {
    const sum = d.querySelector(':scope > summary');
    if (reduce() || !sum) { d.open = open; return; }
    const group = d.getAttribute('name');
    if (group) {   // let siblings in an exclusive group animate shut instead of snapping
      d.removeAttribute('name');
      if (open) document.querySelectorAll(`details[name="${CSS.escape(group)}"][open]`).forEach((o) => animateDetails(o, false));
    }
    const h0 = d.offsetHeight;
    if (open) d.open = true;
    const cs = getComputedStyle(d);
    const h1 = open ? d.offsetHeight : sum.offsetHeight + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    d.classList.add('t-resize', 'is-resizing');
    d.style.transition = 'none'; d.style.height = h0 + 'px';
    void d.offsetWidth;
    d.style.transition = ''; d.style.height = h1 + 'px';
    clearTimeout(d._accTimer);
    d._accTimer = setTimeout(() => {
      if (!open) d.open = false;
      d.style.height = '';
      d.classList.remove('is-resizing');
      if (group) d.setAttribute('name', group);
    }, token('--resize-dur', 300) + 20);
  }
  MM.animateDetails = animateDetails;
  function hookAccordions() {
    document.querySelectorAll('details:not(.browse):not(.user-menu):not(.fx-card)').forEach((d) => {
      const sum = d.querySelector(':scope > summary');
      if (!sum || d._acc) return;
      d._acc = true;
      sum.addEventListener('click', (e) => { e.preventDefault(); animateDetails(d, !d.open); });
    });
  }

  // =========================================================== 3D tilt
  const TILT = '.mcard, .field-tile, .card.stat, .ob-tile, a.focus, .detail-art, .ph-photo, .badge-card, .group-card, .m-quote-card, [data-tilt]';
  let active = null;
  function tilt(el) {
    if (el._tilt) return;
    el._tilt = true;
    el.classList.add('t-tilt-card');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';   // for the glare layer
    const glare = document.createElement('span');
    glare.className = 't-tilt-glare';
    glare.setAttribute('aria-hidden', 'true');
    el.appendChild(glare);
    const MAX = Number(el.dataset.tiltMax) || (el.matches('.mcard, .field-tile, [data-tilt], .m-quote-card') ? 14 : 7);
    let rect = null;
    function reset() {
      rect = null;
      if (active === el) active = null;
      document.removeEventListener('pointermove', track);
      el.classList.remove('is-hover', 'is-tilting');
      el.style.setProperty('--tilt-rx', '0deg');
      el.style.setProperty('--tilt-ry', '0deg');
    }
    // Track against the card's flat (untilted) box so its moving edges never make the hover flicker.
    function track(e) {
      if (!rect) return;
      if (e.clientX < rect.left - 1 || e.clientX > rect.right + 1 || e.clientY < rect.top - 1 || e.clientY > rect.bottom + 1) { reset(); return; }
      const px = clamp01((e.clientX - rect.left) / rect.width), py = clamp01((e.clientY - rect.top) / rect.height);
      el.classList.add('is-hover', 'is-tilting');
      el.style.setProperty('--tilt-ry', ((px - 0.5) * MAX).toFixed(2) + 'deg');
      el.style.setProperty('--tilt-rx', ((0.5 - py) * MAX).toFixed(2) + 'deg');
      el.style.setProperty('--tilt-gx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--tilt-gy', (py * 100).toFixed(1) + '%');
    }
    el._tiltReset = reset;
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || reduce() || rect) return;
      if (active && active !== el) active._tiltReset();
      active = el;
      el.style.setProperty('--tilt-rx', '0deg'); el.style.setProperty('--tilt-ry', '0deg');
      const t = el.style.transform; el.style.transform = 'none';
      rect = el.getBoundingClientRect();
      el.style.transform = t;
      document.addEventListener('pointermove', track, { passive: true });
      track(e);
    });
  }
  addEventListener('scroll', () => { if (active) active._tiltReset(); }, { passive: true });
  MM.tilt = tilt;

  // =========================================================== Error state shake
  MM.shake = function shake(el) {
    if (!el) return;
    el.classList.add('t-shake');
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    setTimeout(() => el.classList.remove('is-shaking'), token('--shake-dur-a', 80) * 2 + token('--shake-dur-b', 60) * 2 + 20);
  };

  let msgId = 0;
  MM.fieldError = function fieldError(input, message, { focus = false, quiet = false } = {}) {
    if (!input) return;
    const isBox = input.type === 'checkbox' || input.type === 'radio';
    const wrap = input.closest('.float, .field, .check, .form-row, label, p, div') || input.parentElement;
    wrap.classList.add('t-input-wrap');
    const target = isBox ? wrap : input;
    target.classList.add('t-input');
    let msg = wrap.querySelector(':scope > .t-error-msg');
    if (!msg) {
      msg = document.createElement('span');
      msg.className = 't-error-msg';
      msg.id = 't-err-' + (++msgId);
      wrap.appendChild(msg);
    }
    msg.textContent = quiet ? '' : (message || 'Check this field.');   // quiet: outline + shake only
    msg.hidden = quiet;
    const described = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (!described.includes(msg.id)) input.setAttribute('aria-describedby', described.concat(msg.id).join(' '));
    input.setAttribute('aria-invalid', 'true');
    wrap.classList.add('is-error');
    target.classList.add('is-error');
    MM.shake(target);
    if (focus) input.focus({ preventScroll: false });
    clearTimeout(wrap._revertTimer);
    const shakeMs = token('--shake-dur-a', 80) * 2 + token('--shake-dur-b', 60) * 2;
    const clear = () => {
      clearTimeout(wrap._revertTimer);
      wrap.classList.remove('is-error'); target.classList.remove('is-error');
      input.removeAttribute('aria-invalid');
    };
    // Hold long enough to read, then fade back. Typing a fix clears it right away.
    wrap._revertTimer = setTimeout(clear, shakeMs + token('--revert-hold', 3000));
    if (!input._errHook) {
      input._errHook = true;
      input.addEventListener('input', () => { const w = input.closest('.t-input-wrap'); if (w) { clearTimeout(w._revertTimer); w.classList.remove('is-error'); w.querySelector('.t-input')?.classList.remove('is-error'); input.classList.remove('is-error'); input.removeAttribute('aria-invalid'); } });
    }
  };

  // Native form validation: show our message and shake instead of the browser bubble.
  let firstInvalid = null;
  document.addEventListener('invalid', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLElement)) return;
    e.preventDefault();
    const focus = !firstInvalid;
    if (!firstInvalid) { firstInvalid = input; setTimeout(() => { firstInvalid = null; }, 0); }
    MM.fieldError(input, input.validationMessage, { focus });
  }, true);

  // Server-side errors: shake the message, and the fields it's about.
  const FIELD_HINTS = [
    [/email or password|incorrect|invalid login|wrong password/i, ['email', 'password']],
    [/email/i, ['email']], [/passwords? do not match|confirm/i, ['confirm']], [/password/i, ['password']],
    [/full name|your name/i, ['name']], [/guideline|agree/i, ['agree']], [/field from the list/i, ['industry']],
    [/date|time|slot/i, ['date', 'time']], [/topic/i, ['topic']], [/message|empty/i, ['message', 'body']],
  ];
  function serverErrors() {
    document.querySelectorAll('.flash-error, .flash.error, [role="alert"].error').forEach((flash) => {
      MM.shake(flash);
      const scope = flash.closest('.auth-card2, form, section, .container, main') || document;
      const form = scope.tagName === 'FORM' ? scope : (scope.querySelector('form:not([role="search"])') || flash.parentElement.querySelector('form'));
      if (!form) return;
      const text = flash.textContent;
      const hit = new Set();
      FIELD_HINTS.forEach(([re, names]) => { if (re.test(text)) names.forEach((n) => hit.add(n)); });
      const lines = [...flash.querySelectorAll('li')].map((li) => li.textContent);
      const marks = [...hit].map((n) => {
        const input = form.elements.namedItem(n);
        if (!input || !(input instanceof HTMLElement)) return null;
        return { n, input, line: lines.find((l) => FIELD_HINTS.some(([re, names]) => names.includes(n) && re.test(l))) || text.trim() };
      }).filter(Boolean);
      // one message per sentence: "Incorrect email or password" outlines both fields but is written once, under the last
      marks.forEach((m, i) => {
        const quiet = marks.slice(i + 1).some((o) => o.line === m.line);
        MM.fieldError(m.input, m.line, { focus: i === 0 && m.n !== 'agree', quiet });
      });
    });
  }
  // Em's chat: sending an empty message nudges the box
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.matches && f.matches('[data-em-form]') && !f.querySelector('input').value.trim()) MM.shake(f);
  }, true);

  // =========================================================== Dropdown menu morph
  // A surface grows out of the trigger into the menu's box (bouncier on open,
  // quicker on close) while the menu's items slide in from a soft blur.
  function surfaceFor(panel) {
    const cs = getComputedStyle(panel);
    const s = document.createElement('div');
    s.className = 't-morph-surface';
    s.setAttribute('aria-hidden', 'true');
    s.style.background = cs.backgroundColor === 'rgba(0, 0, 0, 0)' ? cs.backgroundImage : cs.backgroundColor;
    s.style.boxShadow = cs.boxShadow;
    s.style.border = `${cs.borderTopWidth} solid ${cs.borderTopColor}`;
    s.style.zIndex = cs.zIndex === 'auto' ? '1' : cs.zIndex;
    s._radius = cs.borderTopLeftRadius;
    return s;
  }
  function place(s, r, radius) {
    s.style.left = r.left + 'px'; s.style.top = r.top + 'px';
    s.style.width = r.width + 'px'; s.style.height = r.height + 'px';
    s.style.borderRadius = radius;
  }
  MM.morphOpen = function morphOpen(trigger, panel) {
    if (reduce() || !trigger || !panel) return;
    clearTimeout(panel._morphTimer);
    panel.parentElement.querySelectorAll(':scope > .t-morph-surface').forEach((n) => n.remove());
    const from = trigger.getBoundingClientRect(), to = panel.getBoundingClientRect();
    if (!to.width) return;
    const s = surfaceFor(panel);
    panel.parentElement.insertBefore(s, panel);
    place(s, from, 'var(--morph-r-closed)');
    panel.classList.add('t-morph-menu', 'is-morphing');
    panel.classList.remove('is-shown', 'is-closing');
    void s.offsetWidth;
    s.classList.add('is-open');
    place(s, to, s._radius);
    requestAnimationFrame(() => panel.classList.add('is-shown'));
    panel._morphTimer = setTimeout(() => { s.remove(); panel.classList.remove('is-morphing', 't-morph-menu', 'is-shown'); }, token('--morph-open-dur', 350) + 30);
  };
  MM.morphClose = function morphClose(trigger, panel, done) {
    if (reduce() || !trigger || !panel || !panel.getBoundingClientRect().width) { done(); return; }
    clearTimeout(panel._morphTimer);
    panel.parentElement.querySelectorAll(':scope > .t-morph-surface').forEach((n) => n.remove());
    const from = panel.getBoundingClientRect(), to = trigger.getBoundingClientRect();
    const s = surfaceFor(panel);
    panel.parentElement.insertBefore(s, panel);
    place(s, from, s._radius);
    panel.classList.add('t-morph-menu', 'is-morphing', 'is-closing');
    panel.classList.remove('is-shown');
    void s.offsetWidth;
    s.classList.add('is-closing');
    place(s, to, 'var(--morph-r-closed)');
    panel._morphTimer = setTimeout(() => {
      s.remove();
      panel.classList.remove('is-morphing', 't-morph-menu', 'is-closing');
      done();
    }, token('--morph-close-dur', 250));
  };

  // <details> menus in the header and sidebar
  const MENUS = [['details.browse', '.browse-menu'], ['details.user-menu', '.menu']];
  MM.closeMenu = function closeMenu(d) {
    if (!d.open || d._closing) return;
    const panel = d.querySelector(d.matches('.browse') ? '.browse-menu' : '.menu');
    d._closing = true;
    MM.morphClose(d.querySelector('summary'), panel, () => { d.open = false; d._closing = false; });
  };
  function hookMenus() {
    MENUS.forEach(([sel, panelSel]) => document.querySelectorAll(sel).forEach((d) => {
      const sum = d.querySelector(':scope > summary'), panel = d.querySelector(panelSel);
      if (!sum || !panel || d._morph) return;
      d._morph = true;
      sum.addEventListener('click', (e) => {
        e.preventDefault();
        if (d.open) { MM.closeMenu(d); return; }
        document.querySelectorAll(MENUS.map((m) => m[0] + '[open]').join(',')).forEach((o) => { if (o !== d) MM.closeMenu(o); });
        d.open = true;
        MM.morphOpen(sum, panel);
      });
    }));
  }

  // The mobile menu (a nav toggled by the hamburger)
  function hookMobileNav() {
    const btn = document.querySelector('[data-nav-toggle]'), nav = document.getElementById('main-nav');
    if (!btn || !nav) return;
    new MutationObserver(() => {
      const open = nav.classList.contains('open');
      if (open && !nav._wasOpen && getComputedStyle(btn).display !== 'none') MM.morphOpen(btn, nav);
      nav._wasOpen = open;
    }).observe(nav, { attributes: true, attributeFilter: ['class'] });
  }

  // =========================================================== Depth
  // Decorative 3D renders ([data-depth]) drift a few pixels against the pointer,
  // like the room in the home intro. Uses the `translate` property so it stacks
  // with each element's own float animation.
  function hookDepth() {
    const els = [...document.querySelectorAll('[data-depth]')];
    if (!els.length || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let raf = 0, mx = 0, my = 0;
    window.addEventListener('pointermove', (e) => {
      mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5;
      if (raf || reduce()) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        els.forEach((el) => { const d = Number(el.dataset.depth) || 12; el.style.translate = `${(-mx * d).toFixed(1)}px ${(-my * d).toFixed(1)}px`; });
      });
    }, { passive: true });
  }

  // =========================================================== boot
  function boot() {
    hookDepth();
    hookMenus();
    hookMobileNav();
    hookAccordions();
    serverErrors();
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) document.querySelectorAll(TILT).forEach(tilt);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
