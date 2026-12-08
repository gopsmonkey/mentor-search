// Onboarding cutscene: one question at a time, Em's lines in the bubble, and
// events the 3D scene reacts to (src/onboard/main.js):
//   ob:step {index, name}  ob:pick {name}  ob:launch
// Without this script the page is one normal form.
(() => {
  const root = document.querySelector('[data-obx]');
  if (!root) return;
  const form = root.querySelector('[data-obx-form]');
  const steps = [...form.querySelectorAll('.obx-step')];
  const nav = form.querySelector('[data-obx-nav]');
  const back = form.querySelector('[data-obx-back]');
  const next = form.querySelector('[data-obx-next]');
  const bubble = root.querySelector('[data-obx-bubble]');
  const dots = [...root.querySelectorAll('.obx-dots li')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const first = (bubble.textContent.match(/Hi ([^!]+)!/) || [])[1] || '';
  root.classList.add('is-live');
  nav.hidden = false;

  const emit = (type, detail = {}) => document.dispatchEvent(new CustomEvent('ob:' + type, { detail }));
  const $$ = (sel) => [...form.querySelectorAll(sel)];
  const checked = (name) => $$(`input[name="${name}"]:checked`);
  const labelOf = (input) => input.closest('label').querySelector('span:not([class]), .ob-label, strong').firstChild.textContent.trim();
  let sayTimer = 0;
  function say(text) {
    bubble.textContent = text;
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
    clearTimeout(sayTimer);
  }

  // what Em says when each step opens
  const LINES = {
    hello: `Hi ${first}! Ready for launch?`,
    grade: 'First things first. What grade?',
    fields: 'Pick a few. I’ll match you to people in them.',
    major: 'Big dreams welcome. Hunches too.',
    goals: 'What should a mentor help with?',
    meet: 'Video or chat? Both work here.',
    extras: 'Almost there!',
    launch: 'Everything look right? Let’s fly!',
  };
  const NEXT = { hello: 'Let’s go', extras: 'Review my plan' };

  // ---------------------------------------------------------------- moving between steps
  let at = 0;
  function need(name) {     // why the Next button is off, or '' when the step is done
    if (name === 'grade' && !checked('grade').length) return 'Pick your grade';
    if (name === 'fields') { const n = checked('fields').length; if (n < 3) return `Pick ${3 - n} more`; }
    return '';
  }
  function sync() {
    const name = steps[at].dataset.step;
    const why = need(name);
    next.disabled = !!why;
    next.textContent = why || NEXT[name] || 'Continue';
    next.hidden = name === 'launch';
    back.disabled = at === 0;
  }
  function go(k, { focus = true } = {}) {
    k = Math.max(0, Math.min(steps.length - 1, k));
    root.classList.toggle('go-back', k < at);
    at = k;
    steps.forEach((s, i) => { s.classList.toggle('is-active', i === k); s.inert = i !== k; });
    dots.forEach((d, i) => { d.classList.toggle('done', i < k - 1); d.classList.toggle('on', i === k - 1); });
    const name = steps[k].dataset.step;
    if (name === 'major') suggest();
    if (name === 'launch') plan();
    say(LINES[name]);
    sync();
    if (focus) steps[k].querySelector('.obx-q').focus({ preventScroll: true });
    // phones: back to the top so Em and the new question are both in view
    if (innerWidth <= 900 && scrollY > 0) scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    emit('step', { index: k, name });
  }
  next.addEventListener('click', () => { if (!next.disabled) go(at + 1); });
  back.addEventListener('click', () => go(at - 1));
  // Enter in a one-line field moves on instead of submitting early
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'submit' || e.target.hasAttribute('data-chip-input')) return;
    if (steps[at].dataset.step !== 'launch') { e.preventDefault(); if (!next.disabled) go(at + 1); }
  });

  // ---------------------------------------------------------------- reactions
  const cheer = (text, name) => { say(text); emit('pick', { name }); sync(); };
  $$('input[name="grade"]').forEach((r) => r.addEventListener('change', () => {
    cheer(r.value === 'College' ? 'College! Nice.' : r.value === 'Gap year or other' ? 'Love that. Every path counts.' : `${r.value}! Great time to start.`, 'grade');
    clearTimeout(go.auto); go.auto = setTimeout(() => { if (steps[at].dataset.step === 'grade') go(at + 1); }, reduce ? 0 : 650);
  }));
  $$('input[name="fields"]').forEach((c) => c.addEventListener('change', () => {
    const n = checked('fields').length;
    if (!c.checked) { say(n < 3 ? `Pick ${3 - n} more.` : 'Okay, noted.'); sync(); return; }
    cheer(n < 3 ? `Ooh, ${labelOf(c)}! ${3 - n} more.` : n === 3 ? 'Perfect. That’s a great mix!' : `${labelOf(c)} too? Love it.`, 'fields');
  }));
  $$('input[name="goals"]').forEach((c) => c.addEventListener('change', () => { if (c.checked) cheer(`${labelOf(c)}. Got it!`, 'goals'); }));
  $$('input[name="meet"]').forEach((r) => r.addEventListener('change', () => cheer(
    r.value === 'video' ? 'Face to face it is!' : r.value === 'chat' ? 'Chat is great for thinking it through.' : 'Flexible. Mentors love that.', 'meet')));
  $$('input[name="times"]').forEach((c) => c.addEventListener('change', () => { if (c.checked) cheer('Noted!', 'times'); }));
  $$('input[name="visibility"]').forEach((r) => r.addEventListener('change', () => say(r.value === 'public' ? 'Mentors can find you. Nice.' : 'Private it is. You can change it later.')));

  // skill chips under the field tiles
  const chipList = form.querySelector('[data-chip-list]');
  const chipIn = form.querySelector('[data-chip-input]');
  chipIn.removeAttribute('name');     // chips carry the values instead
  function addChip(val) {
    val = val.trim().toLowerCase().slice(0, 30);
    if (!val || [...chipList.querySelectorAll('input')].some((i) => i.value === val) || chipList.children.length >= 8) return;
    const chip = document.createElement('span'); chip.className = 'ob-chip';
    const hidden = document.createElement('input'); hidden.type = 'hidden'; hidden.name = 'skills'; hidden.value = val;
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Remove ' + val);
    x.addEventListener('click', () => chip.remove());
    chip.append(document.createTextNode(val), hidden, x);
    chipList.append(chip);
    cheer(`${val}? Nice one.`, 'skill');
  }
  chipIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addChip(chipIn.value); chipIn.value = ''; } });
  chipIn.addEventListener('change', () => { if (chipIn.value) { addChip(chipIn.value); chipIn.value = ''; } });

  // major ideas follow the fields picked
  const major = form.querySelector('[data-obx-major]');
  function suggest() {
    const picked = new Set(checked('fields').map((c) => c.value));
    let shown = 0;
    form.querySelectorAll('[data-obx-suggest] [data-field]').forEach((b) => { b.hidden = !picked.has(b.dataset.field) || shown++ >= 9; });
  }
  form.querySelectorAll('[data-obx-suggest] button').forEach((b) => b.addEventListener('click', () => {
    major.value = b.dataset.fill;
    cheer(b.dataset.fill ? `${b.dataset.fill}! Great pick.` : 'Totally fine. Mentors help with that too.', 'major');
    major.focus();
  }));
  major.addEventListener('change', () => { if (major.value.trim()) cheer(`${major.value.trim()}? Cool.`, 'major'); });

  // ---------------------------------------------------------------- the launch plan
  const planEl = form.querySelector('[data-obx-plan]');
  function plan() {
    const val = (name) => checked(name).map(labelOf);
    const rows = [
      ['Grade', val('grade').join('') || 'Not set'],
      ['Fields', val('fields').join(', ')],
      ['Studying', major.value.trim() || 'Not sure yet'],
      ['Goals', val('goals').join(', ') || 'Open to anything'],
      ['Meet by', [...val('meet'), ...val('times')].join(' · ') || 'Either works'],
    ];
    planEl.replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
  }

  // ---------------------------------------------------------------- launch: the rocket blasts off, then the form goes
  let launching = false;
  form.addEventListener('submit', (e) => {
    if (launching) return;
    const bad = steps.findIndex((s) => need(s.dataset.step));
    if (bad >= 0) { e.preventDefault(); go(bad); return; }
    if (reduce || !root.classList.contains('is-3d')) return;
    e.preventDefault(); launching = true;
    say('3, 2, 1... liftoff!');
    root.classList.add('is-launching');
    emit('launch');
    setTimeout(() => form.submit(), 1500);
  });

  // start: skip the hello if they're coming back to fix something
  go(0, { focus: false });
})();
