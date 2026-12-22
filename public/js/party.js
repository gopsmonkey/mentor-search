// Shared bits for the celebrations: the jingles, the sound setting, and confetti.
// The jingles are original, made from a few notes with the Web Audio API (no audio
// files). Sound can be switched off from the speaker button; the choice is saved.
(() => {
  const KEY = 'mm-sound';
  const soundOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
  const setSound = (on) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ } };

  // [start time (s), frequency or chord, length (s)]
  const SONGS = {
    // a quick rising "pa-ling!" for the everyday moments
    moment: [[0, 659], [0.075, 831], [0.15, 988], [0.24, [1319, 1661], 0.55]],
    // a little fanfare for the big ones
    big: [[0, 523], [0.11, 659], [0.22, 784], [0.36, 1047, 0.25], [0.52, [784, 1047, 1319], 1.1]],
  };
  let ctx = null;
  function jingle(name = 'moment') {
    if (!soundOn()) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = ctx || new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const t0 = ctx.currentTime + 0.03;
      const master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      const pling = (f, at, len = 0.2) => {
        // a soft bell: a triangle wave plus a quiet sine an octave up, fading out
        [['triangle', f, 1], ['sine', f * 2, 0.35]].forEach(([type, freq, vol]) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = type; o.frequency.value = freq;
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, at + len);
          o.connect(g); g.connect(master);
          o.start(at); o.stop(at + len + 0.05);
        });
      };
      let end = 0;
      for (const [at, f, len] of SONGS[name] || SONGS.moment) {
        (Array.isArray(f) ? f : [f]).forEach((fr) => pling(fr, t0 + at, len));
        end = Math.max(end, at + (len || 0.2));
      }
      // sparkles on top of the last note
      for (let i = 0; i < 6; i++) pling(2600 + Math.random() * 1800, t0 + end - 0.35 + i * 0.05, 0.12);
    } catch { /* no sound is fine */ }
  }

  // Confetti on a canvas: one burst from (originX, originY), then a light drizzle.
  function confetti(cv, { burstAt = 400, originX = 0.5, originY = 0.4, count = 120, drizzle = 3200 } = {}) {
    if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = cv.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    let W = 0, H = 0;
    const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); addEventListener('resize', size);
    const COLS = ['#C6F432', '#5FF2D6', '#1E4FD8', '#FFD23F', '#FF9FB2', '#9EC1FF'];
    const bits = [];
    const add = (n, burst) => {
      for (let i = 0; i < n; i++) {
        const a = burst ? -Math.PI / 2 + (Math.random() - 0.5) * 2.6 : Math.PI / 2, v = burst ? 7 + Math.random() * 9 : 1 + Math.random() * 2;
        bits.push({ x: burst ? W * originX + (Math.random() - 0.5) * 80 : Math.random() * W, y: burst ? H * originY : -20,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
          w: 7 + Math.random() * 7, h: 7 + Math.random() * 9, c: COLS[(Math.random() * COLS.length) | 0], round: Math.random() < 0.2 });
      }
    };
    const t0 = performance.now();
    let fired = false, last = t0;
    (function tick(now) {
      if (!cv.isConnected) return;
      const dt = Math.min(2, (now - last) / 16.7); last = now;
      const t = now - t0;
      if (!fired && t > burstAt) { add(count, true); fired = true; }
      if (t > burstAt + 300 && t < drizzle && Math.random() < 0.4) add(1, false);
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
      if (bits.length || t < drizzle) requestAnimationFrame(tick);
    })(t0);
  }

  // The speaker toggle in a celebration
  function soundButton(btn) {
    if (!btn) return;
    const paint = () => { const on = soundOn(); btn.setAttribute('aria-pressed', String(on)); btn.title = on ? 'Sound on' : 'Sound off'; };
    paint();
    btn.addEventListener('click', () => { setSound(!soundOn()); paint(); if (soundOn()) jingle('moment'); });
  }

  window.mmParty = { jingle, confetti, soundOn, setSound, soundButton };
})();
