// The laptop's screen: a macOS-style desktop drawn on a canvas, with a browser
// window showing the real MentorshipMatch site. The pages are screenshots of the
// live app taken as the demo mentee (tools/capture-screen.js), so every step the
// cursor takes is something you can actually do here: open Find Mentors, pick the
// top match, send a mentorship request, open the session and chat.
// Em comes out of the vortex on the rocket and parks in the corner as the guide.
//
// Original drawing code; no Apple artwork is used (no logo, generic dock icons).

import { CanvasTexture, SRGBColorSpace } from 'three';
import { emSvg } from '../../lib/em-svg.js';
import MAN from './screen-pages.json';

const W = 1280, H = 832;
const FONT = 'Figtree, system-ui, -apple-system, sans-serif';
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out3 = (t) => 1 - Math.pow(1 - t, 3);
const backOut = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const clamp01 = (v) => Math.min(1, Math.max(0, v));

function rr(x, X, Y, w, h, r) {
  const R = Math.min(r, w / 2, h / 2);
  x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + w, Y, X + w, Y + h, R); x.arcTo(X + w, Y + h, X, Y + h, R);
  x.arcTo(X, Y + h, X, Y, R); x.arcTo(X, Y, X + w, Y, R); x.closePath();
}
function fill(x, col, X, Y, w, h, r) { x.fillStyle = col; rr(x, X, Y, w, h, r); x.fill(); }
function text(x, s, X, Y, size, col, weight = 600, align = 'left') {
  x.font = `${weight} ${size}px ${FONT}`; x.fillStyle = col; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(s, X, Y);
}
function circle(x, col, X, Y, r) { x.fillStyle = col; x.beginPath(); x.arc(X, Y, r, 0, Math.PI * 2); x.fill(); }
function loadImg(src) { const i = new Image(); i.decoding = 'async'; i.src = src; return i; }

// The 2D Em (same drawing as the rest of the site), riding the rocket, as images
const EM_W = 440;
function emImg(pose, blink = false) {
  let svg = emSvg({ size: EM_W, rocket: true, pose });
  if (blink) svg = svg.replace(/ transform="scale\(1 0\)"/g, '');
  return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
}

export function makeScreen() {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 4;

  // wallpaper, drawn once
  const wp = document.createElement('canvas'); wp.width = W; wp.height = H;
  {
    const w = wp.getContext('2d');
    const g = w.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0A1640'); g.addColorStop(0.55, '#1D4E96'); g.addColorStop(1, '#2C6CB0');
    w.fillStyle = g; w.fillRect(0, 0, W, H);
    [[W * 0.85, H * 0.9, 520, 'rgba(52,195,168,.55)'], [W * 0.15, H * 0.2, 470, 'rgba(40,90,200,.5)'], [W * 0.55, H * 0.5, 380, 'rgba(95,242,214,.16)']]
      .forEach(([X, Y, R, col]) => { const r = w.createRadialGradient(X, Y, 0, X, Y, R); r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); w.fillStyle = r; w.fillRect(0, 0, W, H); });
    w.globalAlpha = 0.2; w.strokeStyle = '#9FE8DA'; w.lineWidth = 2.4;
    for (let i = 0; i < 6; i++) { w.beginPath(); for (let px = 0; px <= W; px += 16) { const py = H * 0.62 + i * 32 + Math.sin(px / 175 + i) * 38; px ? w.lineTo(px, py) : w.moveTo(px, py); } w.stroke(); }
    w.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the captured pages
  const S = MAN.scale;                               // page px -> canvas px
  const P = Object.fromEntries(MAN.pages.map((p) => [p.id, p]));
  const IMG = Object.fromEntries(MAN.pages.map((p) => [p.id, loadImg(`/img/screen/${p.id}.webp`)]));
  const HASH = { request: '#tab-request', chat: '#tab-chat', 'chat-sent': '#tab-chat' };
  const EM = { wave: emImg('wave'), idle: emImg('idle'), cheer: emImg('cheer'), blink: emImg('idle', true) };
  const ready = Promise.all([...Object.values(IMG), ...Object.values(EM)].map((i) => i.decode().catch(() => {})));

  // Browser window: chrome bar + the page area, sized so a page is shown at exactly S
  const CHROME = 46;
  const CT = { x: (W - Math.round(MAN.viewport[0] * S)) / 2, y: 0, w: Math.round(MAN.viewport[0] * S), h: Math.round(MAN.viewport[1] * S) };
  const WIN = { x: CT.x, y: 44, w: CT.w, h: CHROME + CT.h };
  CT.y = WIN.y + CHROME;

  // ---------------------------------------------------------------- state
  const st = { t: 0, page: 'dash', prev: null, pageT: 1, load: 1, scroll: 0, scrollFrom: 0, scrollTo: 0, scrollT: 1, scrollDur: 1,
    focus: null, typeT0: 0, hot: null, emShow: 0, emEnter: -1, lastDraw: -1, drewOff: false };
  const IDLE = [CT.x + CT.w * 0.6, CT.y + CT.h * 0.42];
  const cursor = { x: IDLE[0], y: IDLE[1], fx: IDLE[0], fy: IDLE[1], tx: IDLE[0], ty: IDLE[1], mt: 1, click: 0 };
  let power = 0;      // 0 = screen off, 1 = on

  // page rect [x, y, w, h] (CSS px) -> canvas rect, for the page as currently scrolled
  function toCanvas(id, r) {
    const p = P[id], sy = p.scrollY + (id === st.page ? st.scroll : 0);
    return [CT.x + r[0] * S, CT.y + (r[1] - sy) * S, r[2] * S, r[3] * S];
  }
  function go(id) { st.prev = st.page; st.page = id; st.pageT = 0; st.load = 0; st.focus = null; st.hot = null; st.scroll = 0; st.scrollT = 1; }
  function moveTo(id, name) {
    const r = toCanvas(id, P[id].targets[name]);
    // buttons: just inside the label; text fields: off to the right, clear of what gets typed
    const tx = r[0] + (name === 'field' ? r[2] * 0.78 : Math.min(r[2] * 0.5, 90)), ty = r[1] + r[3] * 0.55;
    cursor.fx = cursor.x; cursor.fy = cursor.y; cursor.tx = tx; cursor.ty = ty; cursor.mt = 0;
    st.hot = { id, name };
  }
  function moveIdle() { cursor.fx = cursor.x; cursor.fy = cursor.y; [cursor.tx, cursor.ty] = IDLE; cursor.mt = 0; st.hot = null; }
  function click(fn) { cursor.click = 1; fn && fn(); }
  function scrollPage(to, dur) { st.scrollFrom = st.scroll; st.scrollTo = to; st.scrollT = 0; st.scrollDur = dur; }
  function focus(id) { st.focus = id; st.typeT0 = st.t + 0.25; }

  // The script. Times are seconds within the loop; every click is a real control on that page.
  const CPS = 28;   // typing speed, characters per second
  const SCRIPT = [
    [0.0, () => { go('dash'); st.pageT = 1; st.load = 1; moveIdle(); }],
    [0.9, () => moveTo('dash', 'find')],
    [1.9, () => click(() => go('mentors'))],
    [2.6, () => scrollPage(P.mentors.scroll[1], 1.1)],
    [3.9, () => moveTo('mentors', 'card')],
    [4.8, () => click(() => go('profile'))],
    [5.6, () => moveTo('profile', 'request')],
    [6.5, () => click(() => go('request'))],
    [7.1, () => moveTo('request', 'field')],
    [7.9, () => click(() => focus('request'))],
    [10.4, () => moveTo('request', 'send')],
    [11.2, () => click(() => go('sent'))],
    [12.2, () => moveTo('sent', 'sessions')],
    [13.1, () => click(() => go('sessions'))],
    [13.9, () => moveTo('sessions', 'open')],
    [14.7, () => click(() => go('session'))],
    [15.5, () => moveTo('session', 'chat')],
    [16.3, () => click(() => go('chat'))],
    [17.0, () => moveTo('chat', 'field')],
    [17.7, () => click(() => focus('chat'))],
    [19.8, () => moveTo('chat', 'send')],
    [20.6, () => click(() => go('chat-sent'))],
    [21.6, () => moveIdle()],
  ];
  const LOOP = 24.6;
  let si = 0;

  function reset() { st.t = 0; si = 0; go('dash'); st.pageT = 1; st.load = 1; cursor.x = cursor.tx = IDLE[0]; cursor.y = cursor.ty = IDLE[1]; cursor.mt = 1; }
  reset();

  function step(dt) {
    st.t += dt;
    if (st.t >= LOOP) { st.t -= LOOP; si = 0; }
    while (si < SCRIPT.length && SCRIPT[si][0] <= st.t) SCRIPT[si++][1]();
    cursor.mt = Math.min(1, cursor.mt + dt / 0.8);
    const e = ease(cursor.mt);
    cursor.x = cursor.fx + (cursor.tx - cursor.fx) * e;
    cursor.y = cursor.fy + (cursor.ty - cursor.fy) * e - Math.sin(e * Math.PI) * 22;
    cursor.click = Math.max(0, cursor.click - dt * 3.2);
    st.pageT = Math.min(1, st.pageT + dt / 0.22);
    st.load = Math.min(1, st.load + dt / 0.45);
    if (st.scrollT < 1) { st.scrollT = Math.min(1, st.scrollT + dt / st.scrollDur); st.scroll = st.scrollFrom + (st.scrollTo - st.scrollFrom) * ease(st.scrollT); }
  }

  // ---------------------------------------------------------------- drawing
  function page(id, alpha) {
    const img = IMG[id];
    x.save(); x.globalAlpha = alpha;
    x.beginPath(); x.rect(CT.x, CT.y, CT.w, CT.h); x.clip();
    if (img.complete && img.naturalWidth) {
      const sy = (id === st.page ? st.scroll : 0) * S;
      x.drawImage(img, 0, sy, CT.w, CT.h, CT.x, CT.y, CT.w, CT.h);
      // the site's header and sidebar are fixed: keep them in place while the page scrolls
      if (sy > 0 && P[id].fixed) P[id].fixed.forEach(([fx, fy, fw, fh]) => x.drawImage(img, fx * S, fy * S, fw * S, fh * S, CT.x + fx * S, CT.y + fy * S, fw * S, fh * S));
    } else { x.fillStyle = '#FFFFFF'; x.fillRect(CT.x, CT.y, CT.w, CT.h); }
    if (id === st.page) overlays(id);
    x.restore();
  }

  // hover tint on the control the cursor is over, the focused field, and what's being typed
  function overlays(id) {
    const hot = st.hot && st.hot.id === id ? toCanvas(id, P[id].targets[st.hot.name]) : null;
    if (hot && cursor.x >= hot[0] && cursor.x <= hot[0] + hot[2] && cursor.y >= hot[1] && cursor.y <= hot[1] + hot[3] && st.hot.name !== 'field') {
      x.fillStyle = `rgba(14,27,61,${0.07 + cursor.click * 0.08})`; rr(x, ...hot, Math.min(hot[3] / 2, 12)); x.fill();
    }
    const ty = P[id].type;
    if (!ty || st.focus !== id) return;
    const [bx, by, bw, bh] = toCanvas(id, ty.box);
    // focus ring + clear the placeholder
    x.strokeStyle = 'rgba(44,108,176,.55)'; x.lineWidth = 3; rr(x, bx - 1.5, by - 1.5, bw + 3, bh + 3, 6); x.stroke();
    x.fillStyle = '#FFFFFF'; x.fillRect(bx + 2, by + 2, bw - 4, Math.min(bh - 4, bh > 60 ? bh - 16 : bh - 4));
    const n = Math.max(0, Math.min(ty.text.length, Math.floor((st.t - st.typeT0) * CPS)));
    const s = ty.text.slice(0, n);
    const [tx, tyy] = toCanvas(id, [ty.x, ty.y, 0, 0]);
    x.font = `${ty.weight} ${ty.size * S}px ${FONT}`; x.fillStyle = ty.color; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText(s, tx, tyy);
    if (Math.sin(st.t * 10) > -0.2 || n < ty.text.length) { const cx = tx + x.measureText(s).width + 1; x.fillStyle = ty.color; x.fillRect(cx, tyy - ty.size * S * 0.62, 1.6, ty.size * S * 1.24); }
  }

  function chrome() {
    x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 48; x.shadowOffsetY = 18;
    fill(x, '#F4F6FB', WIN.x, WIN.y, WIN.w, WIN.h, 14);
    x.shadowColor = 'transparent';
    x.save(); rr(x, WIN.x, WIN.y, WIN.w, WIN.h, 14); x.clip();
    fill(x, '#ECEFF4', WIN.x, WIN.y, WIN.w, CHROME, 0);
    x.fillStyle = '#D9DEE7'; x.fillRect(WIN.x, WIN.y + CHROME - 1, WIN.w, 1);
    x.restore();
    const my = WIN.y + CHROME / 2;
    ['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circle(x, col, WIN.x + 24 + i * 22, my, 7.5));
    x.strokeStyle = '#8A93A5'; x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(WIN.x + 112, my - 7); x.lineTo(WIN.x + 105, my); x.lineTo(WIN.x + 112, my + 7); x.stroke();
    x.strokeStyle = '#C2C8D3'; x.beginPath(); x.moveTo(WIN.x + 132, my - 7); x.lineTo(WIN.x + 139, my); x.lineTo(WIN.x + 132, my + 7); x.stroke();
    const aw = 460, ax = WIN.x + WIN.w / 2 - aw / 2;
    fill(x, '#FFFFFF', ax, WIN.y + 8, aw, CHROME - 16, 9);
    x.strokeStyle = '#8A93A5'; x.lineWidth = 1.7; rr(x, ax + 16, my - 3, 10, 9, 2); x.stroke();
    x.beginPath(); x.arc(ax + 21, my - 3, 3.4, Math.PI, 0); x.stroke();
    const url = 'mentorshipmatch.org' + P[st.page].url + (HASH[st.page] || '');
    text(x, url, ax + 34, my + 0.5, 14, '#3E4656', 600);
    // loading bar along the bottom of the address field while a page "loads"
    if (st.load < 1) {
      x.fillStyle = `rgba(30,79,216,${st.load < 0.8 ? 1 : (1 - st.load) * 5})`;
      x.fillRect(ax + 6, WIN.y + CHROME - 10, (aw - 12) * out3(st.load), 2.5);
    }
    x.strokeStyle = '#8A93A5'; x.lineWidth = 2.2;
    x.beginPath(); x.moveTo(WIN.x + WIN.w - 34, my - 8); x.lineTo(WIN.x + WIN.w - 34, my + 8); x.moveTo(WIN.x + WIN.w - 42, my); x.lineTo(WIN.x + WIN.w - 26, my); x.stroke();
  }

  function menubar() {
    x.fillStyle = 'rgba(10,16,34,.42)'; x.fillRect(0, 0, W, 30);
    fill(x, '#FFFFFF', 18, 7, 16, 16, 4.5); text(x, 'M', 26, 15.5, 10.5, '#2C6CB0', 800, 'center');
    text(x, 'MentorshipMatch', 46, 15.5, 14, '#fff', 800);
    ['File', 'Edit', 'View', 'History', 'Window', 'Help'].forEach((n, i) => text(x, n, 186 + i * 60, 15.5, 14, 'rgba(255,255,255,.92)', 600));
    x.strokeStyle = '#fff'; x.lineWidth = 1.5; rr(x, W - 286, 9, 25, 12, 3.5); x.stroke(); fill(x, '#fff', W - 284, 11, 17, 8, 1.5); fill(x, '#fff', W - 260, 13, 2.4, 4.5, 1);
    x.lineWidth = 2; x.lineCap = 'round';
    for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(W - 236, 22, 3.4 + k * 4.6, Math.PI * 1.25, Math.PI * 1.75); x.stroke(); }
    fill(x, 'rgba(255,255,255,.95)', W - 212, 9, 16, 5.5, 2.75); fill(x, 'rgba(255,255,255,.95)', W - 212, 17, 16, 5.5, 2.75);
    text(x, 'Tue 4:02 PM', W - 20, 15.5, 14, '#fff', 600, 'right');
    fill(x, '#000', W / 2 - 112, -16, 224, 50, 15);   // the notch
  }

  const DOCK = ['#5AA9F5', '#FFFFFF', '#F7C948', '#34C3A8', '#2C6CB0', '#5ACB7A', '#E9EEF6'];
  function dock() {
    const n = DOCK.length, s = 50, gap = 12, w = n * s + (n - 1) * gap + 28, X = (W - w) / 2, Y = H - 74;
    fill(x, 'rgba(225,233,248,.26)', X, Y, w, 66, 20);
    x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 1; rr(x, X, Y, w, 66, 20); x.stroke();
    DOCK.forEach((col, i) => {
      const ix = X + 14 + i * (s + gap), iy = Y + 7;
      const g = x.createLinearGradient(0, iy, 0, iy + s); g.addColorStop(0, col); g.addColorStop(1, shade(col));
      x.fillStyle = g; rr(x, ix, iy, s, s, 12); x.fill();
      x.save(); x.translate(ix, iy); x.scale(s / 44, s / 44);
      if (i === 0) { x.fillStyle = '#fff'; rr(x, 8, 14, 28, 18, 4); x.fill(); x.fillStyle = '#5AA9F5'; x.fillRect(8, 14, 28, 5); }
      if (i === 1) { fill(x, '#E5484D', 0, 0, 44, 13, 0); text(x, '7', 22, 28, 17, '#1E2638', 800, 'center'); }
      if (i === 2) { for (let k = 0; k < 3; k++) fill(x, 'rgba(120,90,20,.5)', 9, 15 + k * 8, 26, 3, 1.5); }
      if (i === 3) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(22, 21, 13, 10, 0, 0, Math.PI * 2); x.fill(); x.beginPath(); x.moveTo(14, 27); x.lineTo(12, 35); x.lineTo(21, 30); x.fill(); }
      if (i === 4) { text(x, 'M', 22, 23, 22, '#fff', 800, 'center'); }
      if (i === 5) { x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(22, 22, 11, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(11, 22); x.lineTo(33, 22); x.moveTo(22, 11); x.bezierCurveTo(15, 18, 15, 26, 22, 33); x.moveTo(22, 11); x.bezierCurveTo(29, 18, 29, 26, 22, 33); x.stroke(); }
      if (i === 6) { fill(x, '#9AA3B2', 10, 12, 24, 4, 2); fill(x, '#9AA3B2', 10, 20, 18, 4, 2); fill(x, '#9AA3B2', 10, 28, 22, 4, 2); }
      x.restore();
      if (i === 4 || i === 5) circle(x, 'rgba(255,255,255,.85)', ix + s / 2, Y + 61, 2.2);
    });
  }
  function shade(hex) {
    const n = parseInt(hex.slice(1), 16), f = 0.78;
    return `rgb(${((n >> 16) & 255) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`;
  }

  // arrow normally, pointing hand over the control it's about to click
  function pointer() {
    const s = (1 - cursor.click * 0.16) * 1.5;
    if (cursor.click > 0) {
      x.strokeStyle = `rgba(52,195,168,${cursor.click})`; x.lineWidth = 3.5;
      x.beginPath(); x.arc(cursor.x, cursor.y, 30 * (1 - cursor.click) + 7, 0, Math.PI * 2); x.stroke();
    }
    let hand = false;
    if (st.hot && st.hot.id === st.page && st.hot.name !== 'field') {
      const r = toCanvas(st.page, P[st.page].targets[st.hot.name]);
      hand = cursor.x >= r[0] && cursor.x <= r[0] + r[2] && cursor.y >= r[1] && cursor.y <= r[1] + r[3];
    }
    x.save(); x.translate(cursor.x, cursor.y); x.scale(s, s);
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 6; x.shadowOffsetY = 2;
    x.lineJoin = 'round';
    if (hand) {
      x.translate(-5.5, -1);
      x.beginPath();
      x.moveTo(4, 9.5); x.lineTo(4, 2); x.quadraticCurveTo(5.5, 0, 7, 2); x.lineTo(7, 8.5);
      x.quadraticCurveTo(8.5, 7, 10, 8.6); x.quadraticCurveTo(11.5, 7.2, 13, 9); x.quadraticCurveTo(14.6, 8, 15.6, 10);
      x.lineTo(15.6, 15); x.quadraticCurveTo(15.6, 19.5, 12.5, 20.5); x.lineTo(7, 20.5); x.quadraticCurveTo(5, 20, 3.5, 17.5);
      x.lineTo(0.6, 12.5); x.quadraticCurveTo(0.4, 10.4, 2.6, 10.8); x.closePath();
      x.fillStyle = '#fff'; x.fill(); x.shadowColor = 'transparent';
      x.strokeStyle = '#0B0B0F'; x.lineWidth = 1.1; x.stroke();
      x.beginPath(); x.moveTo(10, 9); x.lineTo(10, 13.5); x.moveTo(13, 9.6); x.lineTo(13, 13.5); x.stroke();
    } else {
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 17); x.lineTo(4.2, 13.2); x.lineTo(7.2, 19.6); x.lineTo(9.8, 18.4); x.lineTo(6.9, 12.2); x.lineTo(12.2, 12.2); x.closePath();
      x.fillStyle = '#fff'; x.fill(); x.shadowColor = 'transparent';
      x.beginPath(); x.moveTo(1.4, 3.2); x.lineTo(1.4, 13.8); x.lineTo(4.6, 10.9); x.lineTo(7.7, 17.4); x.lineTo(8.6, 17); x.lineTo(5.6, 10.6); x.lineTo(9.4, 10.6); x.closePath();
      x.fillStyle = '#0B0B0F'; x.fill();
    }
    x.restore();
  }

  // ---------------------------------------------------------------- Em, out of the vortex and into the corner
  const TIPS = {
    dash: 'Hi Maya! Let’s find you a mentor.', mentors: 'Your best matches are up top.', profile: 'A 96% match. Say hi!',
    request: 'Tell her what you’re curious about.', sent: 'Request sent! I’ll ping you.', sessions: 'Your next session is Thursday.',
    session: 'Chat sessions happen right here.', chat: 'Short and friendly works best.', 'chat-sent': 'Nice! You’re all set.',
  };
  const HOME = [W - 104, H - 78];          // Em's resting spot (centre of the picture)
  const REST_W = 176;                       // picture width at rest
  function emOverlay(now) {
    if (st.emShow <= 0) return;
    const e = st.emShow;
    const C0 = [W / 2, H / 2];
    // portal ripple where Em came through
    if (st.emEnter >= 0) {
      const k = (now - st.emEnter) / 1000;
      if (k < 1) for (let r = 0; r < 3; r++) {
        const kk = clamp01(k - r * 0.15);
        x.strokeStyle = `rgba(95,242,214,${(1 - kk) * 0.8})`; x.lineWidth = 7 * (1 - kk);
        x.beginPath(); x.arc(C0[0], C0[1], 50 + kk * 480, 0, Math.PI * 2); x.stroke();
      }
    }
    // 0-.35: shoots out of the centre spinning and growing; .35-1: arcs down into the corner
    const a = clamp01(e / 0.35), b = ease(clamp01((e - 0.35) / 0.65));
    const P1 = [W * 0.92, H * 0.18];
    const bx = (1 - b) * (1 - b) * C0[0] + 2 * (1 - b) * b * P1[0] + b * b * HOME[0];
    const by = (1 - b) * (1 - b) * C0[1] + 2 * (1 - b) * b * P1[1] + b * b * HOME[1];
    const bob = Math.sin(now / 420) * 4 * b;
    const sc = (e < 0.35 ? 0.08 + backOut(a) * 1.72 : 1.8 - 0.8 * b);
    const rot = (1 - a) * -5.5 + Math.sin(b * Math.PI) * 0.32 + Math.sin(now / 700) * 0.03 * b;
    const cheer = st.page === 'sent' || st.page === 'chat-sent';
    const img = e < 1 ? EM.wave : cheer ? EM.cheer : (now % 3800) < 130 ? EM.blink : (now % 9000) < 1800 ? EM.wave : EM.idle;
    if (!img.complete || !img.naturalWidth) return;
    const w = REST_W * sc, h = w * img.naturalHeight / img.naturalWidth;
    x.save(); x.translate(bx, by + bob); x.rotate(rot);
    x.shadowColor = 'rgba(0,0,0,.28)'; x.shadowBlur = 18; x.shadowOffsetY = 8;
    x.drawImage(img, -w / 2, -h / 2, w, h);
    x.restore(); x.shadowColor = 'transparent';
    if (b > 0.98) {
      const tip = TIPS[st.page];
      x.font = `800 15px ${FONT}`; const tw = x.measureText(tip).width + 32;
      const tx = HOME[0] - 30 - tw, ty = HOME[1] - 92 + bob * 0.5;
      x.shadowColor = 'rgba(14,27,61,.25)'; x.shadowBlur = 16; x.shadowOffsetY = 5;
      fill(x, '#FFFFFF', tx, ty, tw, 40, 20); x.shadowColor = 'transparent';
      x.strokeStyle = '#1B2A55'; x.lineWidth = 2.2; rr(x, tx, ty, tw, 40, 20); x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(tx + tw - 34, ty + 38); x.lineTo(tx + tw - 8, ty + 54); x.lineTo(tx + tw - 18, ty + 37); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(tx + tw - 34, ty + 39); x.lineTo(tx + tw - 8, ty + 54); x.lineTo(tx + tw - 18, ty + 39.5); x.stroke();
      text(x, tip, tx + 16, ty + 20.5, 15, '#1B2A55', 800);
    }
  }

  function draw(now) {
    x.drawImage(wp, 0, 0);
    menubar();
    dock();
    chrome();
    const k = out3(st.pageT);
    if (k < 1 && st.prev) { page(st.prev, 1); page(st.page, k); } else page(st.page, 1);
    emOverlay(now);
    pointer();
    // the screen's rounded top corners and its dim/off state
    if (power < 1) { x.fillStyle = `rgba(4,6,10,${1 - power})`; x.fillRect(0, 0, W, H); }
    x.fillStyle = '#000';
    [[0, 0, 1, 1], [W, 0, -1, 1]].forEach(([X, Y, sx, sy]) => { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + sx * 18, Y); x.quadraticCurveTo(X, Y, X, Y + sy * 18); x.closePath(); x.fill(); });
    tex.needsUpdate = true;
  }

  return {
    tex,
    ready,
    setMatch() { /* the screen shows the demo account's real top match */ },
    setPower(p) { if (p <= 0.01 && power > 0.01) reset(); power = p; },
    // Em appears on the screen (0..1 progress); call with the time Em went through
    setEm(p, now) { if (p > 0 && st.emShow <= 0) st.emEnter = now; if (p <= 0) st.emEnter = -1; st.emShow = p; },
    update(dt, now, running) {
      if (running) step(dt);
      if (power <= 0) { if (st.drewOff) return; st.drewOff = true; } else st.drewOff = false;
      // ~30 fps is plenty for a screen in a 3D scene
      if (now - st.lastDraw < 32 && !st.drewOff) return;
      st.lastDraw = now;
      draw(now);
    },
  };
}
