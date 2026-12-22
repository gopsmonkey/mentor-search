// MentorshipMatch home page intro, rendered live with three.js.
//
// Em rides a rocket through space, dives through the clouds, flies in through
// the window of a student's room, and (still riding) gets pulled into the
// laptop screen (spinning in place as it goes), where Em shows up as the in-app guide. The story
// text sits on top as plain type: one chapter at a time, a chapter index and a
// progress line (views/partials/intro.ejs). Scrolling drives everything.
//
// Build: npm run build:3d  ->  public/js/home3d.js
//
// Without this script (or with reduced motion / no WebGL) the page shows the
// same story as a column of chapters with Blender stills.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Vector2, Vector3, Quaternion, Matrix4, Raycaster, Group,
  DirectionalLight, SpotLight, PointLight, HemisphereLight, PMREMGenerator, CanvasTexture, Sprite, SpriteMaterial,
  MeshBasicMaterial, MeshStandardMaterial, BufferAttribute, CircleGeometry, Mesh, CatmullRomCurve3, SRGBColorSpace, AdditiveBlending,
  NeutralToneMapping, PCFSoftShadowMap, MathUtils, Box3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { buildSpace, EARTH_AT } from './space.js';
import { makeScreen } from './screen.js';

const root = document.querySelector('[data-home3d]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (root) {
  if (reduceMotion || !hasWebGL()) root.classList.add('h3d-static');
  else start(root);
}

function hasWebGL() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

// --------------------------------------------------------------- helpers
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;
const range = (s, a, b) => clamp01((s - a) / (b - a));

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c, flip = false) { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.flipY = flip; return t; }
function fitText(x, text, maxW, size, weight = 700) {
  let s = size;
  do { x.font = `${weight} ${s}px Figtree, system-ui, sans-serif`; s -= 2; } while (x.measureText(text).width > maxW && s > 10);
}

function woodTexture() {
  const [c, x] = canvas(1024, 512), r = rng(11);
  x.fillStyle = '#A57A55'; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 170; i++) {
    const y0 = r() * 560 - 24, amp = 2 + r() * 7, f = 0.002 + r() * 0.006, ph = r() * 6.28;
    x.strokeStyle = r() < 0.62 ? `rgba(96,60,34,${0.07 + r() * 0.17})` : `rgba(222,180,132,${0.05 + r() * 0.12})`;
    x.lineWidth = 0.6 + r() * 2.4;
    x.beginPath();
    for (let px = 0; px <= 1024; px += 16) {
      const py = y0 + Math.sin(px * f + ph) * amp + Math.sin(px * f * 3.1 + ph * 2) * amp * 0.3;
      if (px) x.lineTo(px, py); else x.moveTo(px, py);
    }
    x.stroke();
  }
  return texture(c);
}
function skyTexture(night) {
  const [c, x] = canvas(32, 512);
  const g = x.createLinearGradient(0, 0, 0, 512);
  if (night) { g.addColorStop(0, '#0A1230'); g.addColorStop(0.5, '#1C2A5E'); g.addColorStop(0.8, '#4B3F78'); g.addColorStop(1, '#B9708A'); }
  else { g.addColorStop(0, '#3F5D9E'); g.addColorStop(0.45, '#9C8DB4'); g.addColorStop(0.7, '#F0A98A'); g.addColorStop(1, '#F6C39A'); }
  x.fillStyle = g; x.fillRect(0, 0, 32, 512);
  return texture(c);
}
function labelTexture(text, bg) {
  const [c, x] = canvas(512, 216);
  x.fillStyle = bg; x.fillRect(0, 0, 512, 216);
  x.fillStyle = '#1E2026'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const label = text.charAt(0).toUpperCase() + text.slice(1);
  fitText(x, label, 440, 84);
  x.fillText(label, 256, 112);
  return texture(c);
}
function glowTexture(inner, outer) {
  const [c, x] = canvas(64, 64), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return texture(c);
}

// Orient an object so its local +X points along dir, with local +Y as close to up as possible.
const _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _m = new Matrix4();
function aimX(q, dir, up) {
  _x.copy(dir).normalize();
  _y.copy(up).addScaledVector(_x, -up.dot(_x));
  if (_y.lengthSq() < 1e-6) _y.set(0, 0, 1).addScaledVector(_x, -_x.z);
  _y.normalize();
  _z.crossVectors(_x, _y);
  _m.makeBasis(_x, _y, _z);
  return q.setFromRotationMatrix(_m);
}

// --------------------------------------------------------------- the live intro
function start(root) {
  root.classList.add('h3d-live');
  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  const stage = root.querySelector('.h3d-stage');
  const canvasEl = root.querySelector('.h3d-canvas');
  const flash = root.querySelector('.h3d-flash');
  const header = document.querySelector('body.home-3d .site-header');
  const shade = root.querySelector('.h3d-shade');
  const track = root.querySelector('.h3d-track');
  const edEl = root.querySelector('[data-ed]');
  stage.appendChild(edEl);
  root.classList.add('ed-ready');
  const small = matchMedia('(max-width: 760px)').matches;

  const renderer = new WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const camera = new PerspectiveCamera(34, 1, 0.01, 400);
  const space = buildSpace(renderer);
  const room = new Scene();
  room.background = new Color('#1a1f30');
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  room.environment = env; room.environmentIntensity = 0.4;
  space.scene.environment = env; space.scene.environmentIntensity = 0.25;

  // room lights (three.js space: x right, y up, z toward the viewer)
  const hemi = new HemisphereLight('#c9d3f0', '#5a4030', 1.1);
  room.add(hemi);
  const sun = new DirectionalLight('#ffc58a', 3.2);
  sun.position.set(1.8, 3.9, -2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 9 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  room.add(sun, sun.target);
  const front = new DirectionalLight('#e8eeff', 0.6);
  front.position.set(0.3, 1.4, 2.6);
  room.add(front);
  const windowFill = new PointLight('#ffd9be', 0.9, 2.4, 2);
  windowFill.position.set(0.63, 0.95, -0.3);
  room.add(windowFill);

  const UP = new Vector3(0, 1, 0);
  const pointer = new Vector2(0, 0), pointerSmooth = new Vector2(0, 0), ray = new Raycaster();
  const loader = new GLTFLoader();
  const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  let desk = null, rig = null;
  Promise.all([load(root.dataset.model), load(root.dataset.emModel)]).then(([a, b]) => {
    desk = a.scene; rig = b.scene;
    room.add(desk);
    setup();
  }).catch(() => {
    root.classList.remove('h3d-live', 'ed-ready'); root.classList.add('h3d-static');
    stage.after(edEl);
  });

  const S = {};
  let keys = [], screen, lamp = { on: true };

  // ------------------------------------------------ scene setup
  function setup() {
    const N = (n) => desk.getObjectByName(n);
    desk.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (o.material && (o.material.name === 'Oak' || o.material.name === 'OakDark')) planarUV(o);
    });
    ['WindowSky', 'City'].forEach((n) => N(n).traverse((o) => { o.castShadow = false; o.receiveShadow = false; }));
    const wood = woodTexture();
    wood.anisotropy = renderer.capabilities.getMaxAnisotropy();
    desk.traverse((o) => {
      if (o.isMesh && o.material.name === 'Oak') { o.material.map = wood; o.material.color.set('#ffffff'); o.material.needsUpdate = true; }
    });
    S.sky = N('WindowSky');
  S.skies = [skyTexture(false), skyTexture(true)];
  S.sky.material = new MeshBasicMaterial({ map: S.skies[0], toneMapped: false });

    // interest cards on the pinboard carry the words from the step-1 chips
    const chips = [...document.querySelectorAll('[data-matcher] button[data-name]')];
    const words = chips.length ? chips.map((b) => b.textContent.trim()) : ['Robotics', 'Medicine', 'Design'];
    const cardBg = ['#EEF4FF', '#C6F432', '#FFFFFF'];
    S.cards = [1, 2, 3].map((i) => N('Card' + i));
    const paintCards = () => S.cards.forEach((card, i) => {
      const lab = N(`Card${i + 1}Label`);
      lab.material = new MeshStandardMaterial({ map: labelTexture(words[i] || words[0], cardBg[i]), roughness: 0.85 });
    });
    paintCards();
    document.fonts && document.fonts.ready.then(paintCards);

    // the laptop
    screen = makeScreen();
    screen.setMatch(currentMatch());
    S.screen = N('Screen');
    S.screen.material = new MeshBasicMaterial({ map: screen.tex, toneMapped: false });
    S.lid = N('LidPivot');
    S.laptop = N('Laptop');
    S.bulb = N('Bulb');
    S.lampParts = ['LampHead', 'LampShade', 'LampShadeInner', 'Bulb', 'LampBase', 'LampElbow', 'LampArmA0', 'LampArmA2', 'LampArmB0', 'LampArmB2']
      .map(N).filter(Boolean);
    desk.updateMatrixWorld(true);
    const bulbPos = S.bulb.getWorldPosition(new Vector3());
    const aim = new Vector3(0, -1, 0).applyQuaternion(N('LampHead').getWorldQuaternion(new Quaternion()));
    const spot = new SpotLight('#ffd08a', 9, 0, 1.0, 0.8, 2);
    spot.position.copy(bulbPos);
    spot.target.position.copy(bulbPos.clone().addScaledVector(aim, 1));
    spot.castShadow = !small;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0008;
    spot.shadow.camera.near = 0.03;
    const glow = new PointLight('#ffd08a', 0.35, 0.8, 2);
    glow.position.copy(bulbPos.clone().addScaledVector(aim, 0.04));
    room.add(spot, spot.target, glow);
    lamp = { on: true, spot, glow, mat: S.bulb.material, emissive: S.bulb.material.emissiveIntensity };

    // screen position and facing
    const sc = S.screen.getWorldPosition(new Vector3());
    const sn = new Vector3(0, 0, 1).applyQuaternion(S.screen.getWorldQuaternion(new Quaternion()));
    S.screenPos = sc; S.screenNormal = sn;
    const glowLight = new PointLight('#bcd4ff', 0, 0.9, 2);
    glowLight.position.copy(sc).addScaledVector(sn, 0.08);
    room.add(glowLight);
    S.screenLight = glowLight;

    // camera keys: room and desk from the GLB, then a close-up of the screen and a 3/4 hero of the laptop
    const key = (k, shift) => {
      const c = N('Cam' + k);
      return { pos: c.getWorldPosition(new Vector3()), tgt: N('Tgt' + k).getWorldPosition(new Vector3()), fov: c.userData.fov || 34, shift };
    };
    const side = new Vector3().crossVectors(new Vector3(0, 1, 0), sn).normalize();
    keys = [
      key('Room', -0.2),
      key('Desk', -0.14),
      // the story text is always on the left, so every key keeps the subject in the right half (negative shift)
      { pos: sc.clone().addScaledVector(sn, 0.6).add(new Vector3(0, 0.02, 0)), tgt: sc.clone(), fov: 34, shift: -0.21 },
      { pos: sc.clone().addScaledVector(sn, 0.62).addScaledVector(side, 0.26).add(new Vector3(0, 0.1, 0)), tgt: sc.clone().add(new Vector3(0, -0.04, 0)), fov: 34, shift: -0.13, yShift: -0.12 },
    ];

    setupRig();
    applyTheme();
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    buildRoomPath();
    buildVortex();
    hookScroll();
    hookPointer();
    resize();
    new ResizeObserver(resize).observe(stage);
    // compile the room's shaders now, while we're still in space, so the first trip into the room doesn't stutter
    room.add(E.group);
    renderer.compileAsync(room, camera).catch(() => {});
    space.scene.add(E.group);
    gsap.ticker.add(frame);
  }

  // dark display: the room at night (dim daylight, night sky, the desk lamp does the work)
  function applyTheme() {
    const night = document.documentElement.dataset.theme === 'dark';
    hemi.intensity = night ? 0.5 : 1.1;
    sun.intensity = night ? 0.9 : 3.2;
    front.intensity = night ? 0.32 : 0.6;
    windowFill.color.set(night ? '#9fb0ff' : '#ffd9be');
    room.environmentIntensity = night ? 0.24 : 0.4;
    S.sky.material.map = S.skies[night ? 1 : 0];
    S.sky.material.needsUpdate = true;
  }

  function planarUV(mesh) {
    const g = mesh.geometry;
    if (g.attributes.uv) return;
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 1.9 + 0.5; uv[i * 2 + 1] = p.getZ(i) / 0.86 + 0.5 + p.getY(i) * 0.6; }
    g.setAttribute('uv', new BufferAttribute(uv, 2));
  }

  // ------------------------------------------------ Em and the rocket
  const E = {};
  function setupRig() {
    const N = (n) => rig.getObjectByName(n);
    E.em = N('Em'); E.rocket = N('Rocket'); E.seat = N('RocketSeat');
    E.head = N('EmHead'); E.armL = N('EmArmL'); E.armR = N('EmArmR'); E.cape = N('EmCape');
    E.eyes = [N('EmEyeL'), N('EmEyeR')]; E.smiles = [N('EmSmileL'), N('EmSmileR')];
    E.flame = N('Flame'); E.core = N('FlameCore');
    E.smiles.forEach((o) => { o.visible = false; });
    // the middle of Em's body, in Em's own space: the point Em spins around on the way into the screen
    rig.updateMatrixWorld(true);
    E.emCenter = new Box3().setFromObject(E.em).getCenter(new Vector3()).applyMatrix4(E.em.matrixWorld.clone().invert());
    [E.em, E.rocket].forEach((o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }));
    // flames glow additively
    [[E.flame, '#ff7a2e', 0.9], [E.core, '#ffd36b', 1.0]].forEach(([g, col, op]) => g.traverse((m) => {
      if (m.isMesh) { m.material = new MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: AdditiveBlending, depthWrite: false, toneMapped: false }); m.castShadow = false; }
    }));
    // the rig lives in a group that moves between the space scene and the room
    E.group = new Group();
    E.group.add(E.rocket, E.em);
    E.em.matrixAutoUpdate = true;
    // exhaust puffs
    const puffTex = glowTexture('rgba(255,210,150,.9)', 'rgba(255,140,60,0)');
    E.puffs = [];
    for (let i = 0; i < 46; i++) {
      const p = new Sprite(new SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0, toneMapped: false }));
      p.userData = { life: 0, vel: new Vector3() };
      E.group.add(p); E.puffs.push(p);
    }
    E.puffI = 0; E.puffClock = 0;
    E.seatLocal = new Matrix4().compose(new Vector3(0, -0.07, 0), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.55), new Vector3(0.62, 0.62, 0.62));
    space.scene.add(E.group);
  }

  // ------------------------------------------------ scroll: s goes 0 (space) .. 4 (Em on the laptop)
  const BEATS = 4;
  let sTarget = 0, s = 0;
  function hookScroll() {
    ScrollTrigger.create({
      trigger: track, start: 'top top', end: 'bottom bottom',
      onUpdate: (st) => { sTarget = st.progress * BEATS; },
      onRefresh: (st) => { sTarget = st.progress * BEATS; },
    });
    s = sTarget;
    ScrollTrigger.refresh();
    ed.init();
  }
  function scrollToBeat(k) {
    const st = ScrollTrigger.getAll().find((t) => t.trigger === track);
    if (!st) return;
    const y = st.start + (st.end - st.start) * (k / BEATS);
    lenis.scrollTo(y, { duration: Math.min(2.4, 0.9 + Math.abs(k - s) * 0.7), easing: easeInOut });
  }

  // ------------------------------------------------ the story text: one chapter per beat
  const ed = (() => {
    const chs = [...edEl.querySelectorAll('.ed-ch')];
    const links = [...edEl.querySelectorAll('[data-go]')];
    const bar = edEl.querySelector('[data-ed-bar]');
    const ticks = [...edEl.querySelectorAll('.ed-line b')];
    const num = edEl.querySelector('[data-ed-num]');
    let beat = -1, shown = -1;
    // k = -1 hides every chapter (while the white cloud flash fills the screen)
    function show(k) {
      if (k === beat) return;
      beat = k;
      chs.forEach((c, i) => { const on = i === k; c.classList.toggle('is-active', on); c.inert = !on; });
      edEl.classList.toggle('is-between', k < 0);
      if (k < 0) return;
      links.forEach((a, i) => a.setAttribute('aria-current', i === k ? 'step' : 'false'));
      if (num) num.textContent = String(k + 1).padStart(2, '0');
      document.dispatchEvent(new CustomEvent('mm:chapter', { detail: { index: k, last: k === chs.length - 1 } }));
    }
    // Chapter 1 stays up in space, nothing shows through the cloud flash, and chapter 2 only
    // comes in once we're inside the room. After that, the nearest beat (with a little hysteresis).
    function at(sNow) {
      if (sNow < 0.6) return 0;
      if (sNow < 0.98) return -1;
      const near = Math.max(1, Math.round(sNow));
      return beat < 1 || Math.abs(sNow - near) < 0.42 ? near : beat;
    }
    function progress(p) {
      const q = Math.round(p * 400) / 400;
      if (q === shown) return;
      shown = q;
      if (bar) bar.style.transform = `scaleX(${q})`;
      ticks.forEach((b, i) => b.classList.toggle('on', q >= i / (ticks.length - 1) - 0.002));
    }
    function init() {
      links.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); scrollToBeat(Number(a.dataset.go)); }));
      show(at(s));
      progress(s / BEATS);
    }
    return { init, show, at, progress, get beat() { return beat; } };
  })();

  // ------------------------------------------------ pointer: parallax, Em looks at you, clickable things
  let hovered = null;
  function hookPointer() {
    addEventListener('pointermove', (e) => {
      pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    }, { passive: true });
    canvasEl.addEventListener('click', () => {
      if (!hovered) return;
      if (hovered === 'em') cheer();
      else if (hovered === 'earth' || hovered === 'rocket') scrollToBeat(1);
      else if (hovered === 'lamp') toggleLamp();
      else if (hovered === 'laptop') scrollToBeat(3);
      else if (hovered.startsWith('card')) document.querySelectorAll('[data-matcher] button[data-name]')[Number(hovered.slice(4))]?.click();
    });
    document.addEventListener('mm:match', (e) => { match = e.detail; screen.setMatch(currentMatch()); wiggle(S.cards[e.detail.index]); });
  }

  function pick() {
    ray.setFromCamera(pointer, camera);
    const inSpace = s < 0.9;
    const targets = inSpace ? [E.group, space.surface] : [E.group, desk];
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) {
      if (o === E.em) return 'em';
      if (o === E.rocket) return inSpace ? 'rocket' : null;
      if (o === space.surface) return s < 0.3 ? 'earth' : null;
      if (o === S.laptop) return s > 1.3 && s < 2.6 ? 'laptop' : null;
      const ci = S.cards.indexOf(o);
      if (ci >= 0) return o.visible && o.scale.x > 0.5 ? 'card' + ci : null;
      if (S.lampParts.includes(o)) return 'lamp';
    }
    return null;
  }

  // Em waves, smiles and does a little spin
  let cheerT = -10;
  function cheer() { cheerT = performance.now() / 1000; }
  function toggleLamp() {
    lamp.on = !lamp.on;
    gsap.to(lamp.spot, { intensity: lamp.on ? 9 : 0, duration: 0.25 });
    gsap.to(lamp.glow, { intensity: lamp.on ? 0.35 : 0, duration: 0.25 });
    gsap.to(lamp.mat, { emissiveIntensity: lamp.on ? lamp.emissive : 0.05, duration: 0.25 });
  }
  function wiggle(card) {
    if (!card) return;
    gsap.fromTo(card.rotation, { z: card.rotation.z }, { z: card.rotation.z, duration: 0.6, ease: 'none',
      onUpdate() { card.rotation.z = Math.sin(this.progress() * Math.PI * 4) * 0.08 * (1 - this.progress()); } });
  }

  // ------------------------------------------------ layout
  let W = 1, H = 1;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
  }
  const inView = { on: true };
  new IntersectionObserver(([e]) => { inView.on = e.isIntersecting; }).observe(root);

  let match = null;
  function currentMatch() {
    if (match) return match;
    const b = document.querySelector('[data-matcher] button.on') || document.querySelector('[data-matcher] button');
    if (!b) return { name: 'Your mentor', title: 'Professional', initials: 'M', color: '#2C6CB0', score: 96, tag: 'Your interest' };
    return { name: b.dataset.name, title: b.dataset.title, initials: b.dataset.initials, color: b.dataset.color,
      score: Number(b.dataset.score), tag: b.textContent.trim() };
  }

  // ------------------------------------------------ paths
  // space (s 0 -> 0.9): from the hero pose to the cloud bank over the Earth
  const R0 = new Vector3(1.35, 0.05, 0);
  const n = space.entryNormal, entry = space.entry;
  const divePath = new CatmullRomCurve3([
    R0.clone(), new Vector3(3.2, -0.6, -4), new Vector3(6.5, -2.6, -11),
    entry.clone().addScaledVector(n, 4.5), entry.clone().addScaledVector(n, 1.2), entry.clone().addScaledVector(n, 0.2),
  ], false, 'centripetal');
  const DIR0 = new Vector3(1, -0.22, -0.4).normalize();
  // room (s 0.9 -> 1.75): in through the window, over the desk, to a hover by the laptop.
  // Built once the screen's position is known (setup -> buildRoomPath).
  const RS = 0.13;                     // rocket scale in the room
  const HOV = new Vector3(), scrSide = new Vector3(), scrUp = new Vector3();
  let roomPath = null;
  function buildRoomPath() {
    const sc = S.screenPos, sn = S.screenNormal;
    scrSide.crossVectors(UP, sn).normalize();
    scrUp.crossVectors(sn, scrSide).normalize();
    // to the right of the laptop, level with the screen and a little in front of it
    HOV.copy(sc).addScaledVector(sn, 0.12).addScaledVector(scrSide, 0.3).addScaledVector(UP, 0.04);
    roomPath = new CatmullRomCurve3([
      new Vector3(0.82, 1.06, -2.2), new Vector3(0.7, 0.98, -1.1), new Vector3(0.6, 0.8, -0.35),
      new Vector3(0.56, 0.46, 0.06), HOV.clone().add(new Vector3(0.12, 0.06, 0.08)), HOV.clone(),
    ], false, 'centripetal');
  }

  // ------------------------------------------------ per-frame
  let last = performance.now(), firstFrame = true, t0 = last / 1000, emScreen = 0;
  const camPos = new Vector3(), camTgt = new Vector3(), tmp = new Vector3(), tmp2 = new Vector3(), tmp3 = new Vector3(), right = new Vector3(), up = new Vector3();
  const qa = new Quaternion(), qb = new Quaternion();
  const seatM = new Matrix4(), seatPos = new Vector3(), seatQ = new Quaternion(), seatS = new Vector3();
  const rocketDir = new Vector3(), toScreen = new Vector3();
  let mode = '', edOff = -1;

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    (m === 'space' ? space.scene : room).add(E.group);
    stage.classList.toggle('is-space', m === 'space');
  }

  function frame() {
    if (!inView.on || !keys.length) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), t = now / 1000 - t0;
    last = now;
    s += (sTarget - s) * (1 - Math.exp(-dt * 6));
    if (Math.abs(sTarget - s) < 0.0005) s = sTarget;
    pointerSmooth.lerp(pointer, 1 - Math.exp(-dt * 4));

    ed.show(ed.at(s));
    ed.progress(s / BEATS);

    const intro = easeOut(clamp01(t / 1.9));          // the rocket swoops in when the page opens
    const cheerK = clamp01((now / 1000 - cheerT) / 1.4);
    let fov = 34, shift = 0, yShift = 0;

    if (s < 0.9) {
      // ===================== SPACE =====================
      setMode('space');
      const u = s / 0.9, ue = easeInOut(u);
      const follow = smooth(range(u, 0.0, 0.35));
      // rocket
      const p = divePath.getPointAt(ue, tmp);
      if (u < 0.001) p.copy(R0);
      p.addScaledVector(new Vector3(-7, 3.2, -3), (1 - intro) * (1 - follow));
      p.y += Math.sin(t * 1.6) * 0.06 * (1 - follow);
      E.rocket.position.copy(p);
      E.rocket.scale.setScalar(1);
      divePath.getTangentAt(Math.min(0.999, ue), rocketDir);
      rocketDir.lerpVectors(DIR0, rocketDir, smooth(range(u, 0, 0.12))).normalize();
      aimX(E.rocket.quaternion, rocketDir, UP);
      E.rocket.rotateX(Math.sin(t * 1.1) * 0.12 + (1 - intro) * 0.6);
      // camera: hero framing, then chase the rocket down to the clouds
      const C0 = new Vector3(0, 0.35, 6.2), L0 = new Vector3(0.9, -0.15, 0);
      const chase = tmp2.copy(p).addScaledVector(rocketDir, -3.3).addScaledVector(UP, 1.0);
      camPos.lerpVectors(C0, chase, follow);
      camTgt.lerpVectors(L0, tmp.copy(p).addScaledVector(rocketDir, 3.5), follow);
      fov = MathUtils.lerp(34, 46, follow);
      shift = MathUtils.lerp(-0.16, 0, follow);
      space.update(t, dt, u, camera);
      // the flash of white as we hit the clouds
      if (flash) flash.style.opacity = String(smooth(range(s, 0.66, 0.86)));
      if (shade) shade.style.opacity = String(1 - follow);
      E.group.visible = true;
      rideEm(dt, t, cheerK, 0);
    } else {
      // ===================== ROOM =====================
      setMode('room');
      if (flash) flash.style.opacity = String(1 - smooth(range(s, 0.86, 0.97)));
      if (shade) shade.style.opacity = '0';
      // rocket: through the window, over the desk, then hovers by the laptop with its nose on the screen
      const k = range(s, 0.9, 1.0), r1 = range(s, 1.0, 1.72);
      const along = 0.3 * easeOut(k) + 0.7 * easeInOut(r1);
      const p = roomPath.getPointAt(along, tmp);
      roomPath.getTangentAt(Math.min(0.999, along), rocketDir);
      const settle = smooth(range(s, 1.5, 1.82));
      toScreen.copy(S.screenPos).sub(p).normalize();
      rocketDir.lerp(toScreen, settle).normalize();
      p.y += Math.sin(t * 2.2) * (0.008 + 0.004 * settle);
      p.addScaledVector(scrSide, Math.sin(t * 1.3) * 0.006 * settle);
      // then the screen pulls it in: straight at the middle of the glass (no orbit, so nothing swings
      // through the desk or the laptop), speeding up, stretching and shrinking to a point while Em spins in place
      const suck = range(s, 2.06, 2.62);
      let stretch = 0, shrink = 0, spin = 0;
      if (suck > 0) {
        const e = easeInCubic(suck);
        const C = tmp3.copy(S.screenPos).addScaledVector(S.screenNormal, 0.002);
        toScreen.copy(C).sub(p).normalize();
        rocketDir.lerp(toScreen, smooth(range(suck, 0, 0.25))).normalize();
        p.lerp(C, e);
        stretch = smooth(range(suck, 0.2, 0.85));
        shrink = smooth(range(suck, 0.5, 1.0));
        spin = e * Math.PI * 2 * 1.5;
      }
      E.rocket.position.copy(p);
      E.rocket.scale.set(RS * (1 + 0.85 * stretch), RS * (1 - 0.42 * stretch), RS * (1 - 0.42 * stretch)).multiplyScalar(1 - 0.985 * shrink);
      aimX(E.rocket.quaternion, rocketDir, UP);
      E.rocket.rotateX(Math.sin(t * 1.4) * 0.15 * (1 - settle));
      if (spin) spinAroundEm(rocketDir, spin);
      E.flame.visible = E.core.visible = true;
      E.group.visible = suck < 0.995;
      rideEm(dt, t, cheerK, smooth(range(suck, 0.05, 0.3)));
      vortex(dt, s, suck);
      // camera keys: room (1) -> desk (2) -> screen (3) -> laptop hero (4)
      const sk = Math.max(1, s), i = Math.min(Math.floor(sk) - 1, keys.length - 2), tt = easeInOut(clamp01(sk - 1 - i));
      const A = keys[i], B = keys[i + 1];
      camPos.lerpVectors(A.pos, B.pos, tt);
      camTgt.lerpVectors(A.tgt, B.tgt, tt);
      if (s < 1) camPos.add(tmp2.set(0.25, 0.1, 0.55).multiplyScalar(1 - smooth(k)));   // dolly in after the flash
      fov = MathUtils.lerp(A.fov, B.fov, tt);
      shift = MathUtils.lerp(A.shift, B.shift, tt);
      yShift = MathUtils.lerp(A.yShift || 0, B.yShift || 0, tt);
      // interest cards get pinned to the board: each sheet drifts up against the cork,
      // a pushpin stabs it in place, and the sheet swings on the pin and settles
      S.cards.forEach((card, c) => pinCard(card, range(s, 0.95 + c * 0.075, 1.24 + c * 0.075)));
      // the screen wakes, and Em shows up on it after going through
      const power = smooth(range(s, 1.05, 1.35));
      screen.setPower(power);
      S.screenLight.intensity = power * 0.5;
      if (s > 2.62) emScreen = Math.min(1, emScreen + dt / 1.3); else if (s < 2.56) emScreen = 0;
      screen.setEm(emScreen, now);
      screen.update(dt, now, power > 0.5);
    }

    // camera: pointer parallax, then frame around the card
    camera.position.copy(camPos);
    camera.lookAt(camTgt);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const par = (s < 0.9 ? 0.25 : 0.03) * (1 - range(s, 2.5, 3.2) * 0.6);
    camera.position.addScaledVector(right, pointerSmooth.x * par).addScaledVector(up, pointerSmooth.y * par * 0.6);
    camera.lookAt(camTgt);
    const aspect = W / H;
    if (aspect < 1.1) {             // phones: the card sits at the bottom, so lift the subject
      fov = Math.min(68, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) * 1.5 / aspect)));
      shift = 0; yShift = 0.2;
    } else if (aspect < 1.7) {
      fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) * 1.7 / aspect));
      shift *= 0.7;
    }
    camera.fov = fov;
    if (shift || yShift) camera.setViewOffset(W, H, shift * W, yShift * H, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    exhaust(dt, mode === 'space' ? 1 : RS, E.flame.visible);

    const h = pick();
    if (h !== hovered) { hovered = h; canvasEl.style.cursor = h ? 'pointer' : ''; }

    renderer.render(mode === 'space' ? space.scene : room, camera);
    if (firstFrame) { firstFrame = false; root.classList.add('h3d-ready'); }
    // header: clear over space, frosted once we're in the bright room (app.js takes over after the intro)
    const inIntro = window.scrollY < root.offsetTop + root.offsetHeight - innerHeight - 2;
    if (header && inIntro) {
      const solid = s > 0.9;
      if (solid !== header.classList.contains('is-solid')) header.classList.toggle('is-solid', solid);
    }
    if (inIntro !== document.body.classList.contains('in-intro')) document.body.classList.toggle('in-intro', inIntro);
    // at the very top, anything above the intro (the announcement bar) pushes the pinned stage down;
    // lift the progress line by the same amount so it stays on screen
    const off = Math.max(0, Math.round(root.getBoundingClientRect().top));
    if (off !== edOff) { edOff = off; edEl.style.setProperty('--ed-off', off + 'px'); }
  }

  // Em's pose. Em always rides the rocket; wheee (0..1) throws both arms up as the screen pulls them in.
  function rideEm(dt, t, cheerK, wheee) {
    E.rocket.updateMatrixWorld(true);
    seatM.multiplyMatrices(E.seat.matrixWorld, E.seatLocal).decompose(seatPos, seatQ, seatS);
    E.em.position.copy(seatPos); E.em.quaternion.copy(seatQ); E.em.scale.copy(seatS);
    // arms: holding on, or up in the air (a click cheers too)
    const up = Math.max(wheee, cheerK < 1 ? Math.sin(cheerK * Math.PI) : 0);
    E.upK = MathUtils.lerp(E.upK || 0, up, 1 - Math.exp(-dt * 10));
    const wob = Math.sin(t * 12) * 0.12 * E.upK;
    E.armL.rotation.set(-0.9 * (1 - E.upK), 0, -2.3 * E.upK + wob);
    E.armR.rotation.set(-0.9 * (1 - E.upK), 0, 2.3 * E.upK - wob);
    // happy eyes when cheering; otherwise blink every few seconds
    const happy = E.upK > 0.5;
    E.smiles.forEach((o) => { o.visible = happy; });
    const blink = (t % 3.7) < 0.12 ? 0.15 : 1;
    E.eyes.forEach((o) => { o.visible = !happy; o.scale.y = blink; });
    // head follows the pointer a little
    const look = pointerSmooth.x * 0.45, lookUp = pointerSmooth.y * 0.2;
    E.head.rotation.y = MathUtils.lerp(E.head.rotation.y, look, 1 - Math.exp(-dt * 5));
    E.head.rotation.x = MathUtils.lerp(E.head.rotation.x, -lookUp, 1 - Math.exp(-dt * 5));
    // cape flutters, flame flickers
    E.cape.rotation.x = 0.12 + Math.sin(t * 9) * 0.06 * (1.4 + wheee);
    const fl = 0.85 + Math.sin(t * 31) * 0.08 + Math.sin(t * 17.3) * 0.07;
    E.flame.scale.set(1, fl, 1); E.core.scale.set(1, fl * 0.95, 1);
    // a cheer: a little hop in the seat
    if (cheerK < 1) E.em.position.y += Math.sin(cheerK * Math.PI) * 0.12 * E.em.scale.x;
  }

  // turn the whole rig (rocket, and Em with it) around an axis through the middle of Em's body
  const pivot = new Vector3(), qSpin = new Quaternion();
  function spinAroundEm(axis, angle) {
    E.rocket.updateMatrixWorld(true);
    seatM.multiplyMatrices(E.seat.matrixWorld, E.seatLocal);
    pivot.copy(E.emCenter).applyMatrix4(seatM);
    qSpin.setFromAxisAngle(axis, angle);
    E.rocket.position.sub(pivot).applyQuaternion(qSpin).add(pivot);
    E.rocket.quaternion.premultiply(qSpin);
  }

  // a swirl on the glass that opens as the rocket gets close and snaps shut after it goes through
  let vortexMesh = null;
  function buildVortex() {
    const [c, x] = canvas(512, 512);
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(160,240,255,.9)');
    g.addColorStop(0.55, 'rgba(90,120,255,.35)'); g.addColorStop(1, 'rgba(60,40,200,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    x.translate(256, 256);
    x.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      x.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = i / 120, rr = 12 + u * 236, a = arm * (Math.PI * 2 / 5) + u * 5.2;
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        if (i) x.lineTo(px, py); else x.moveTo(px, py);
      }
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 9;
      x.stroke();
    }
    vortexMesh = new Mesh(new CircleGeometry(0.075, 48),
      new MeshBasicMaterial({ map: texture(c), transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    vortexMesh.position.copy(S.screenPos).addScaledVector(S.screenNormal, 0.003);
    vortexMesh.quaternion.copy(S.screen.getWorldQuaternion(new Quaternion()));
    vortexMesh.renderOrder = 2;
    vortexMesh.visible = false;
    room.add(vortexMesh);
  }
  function vortex(dt, sNow, suck) {
    const open = smooth(range(sNow, 1.92, 2.2)) * (1 - smooth(range(sNow, 2.6, 2.7)));
    vortexMesh.visible = open > 0.001;
    if (!vortexMesh.visible) return;
    vortexMesh.material.opacity = open * 0.9;
    vortexMesh.scale.setScalar(0.5 + 0.7 * open + 0.4 * suck);
    vortexMesh.rotateZ(-dt * (1.5 + 9 * suck));
  }

  // one interest card: u 0..1 through its pinning
  const cardOff = new Vector3(), qLean = new Quaternion(), qSwing = new Quaternion(), AX = new Vector3(1, 0, 0), AZ = new Vector3(0, 0, 1);
  function pinCard(card, u) {
    const D = card.userData;
    if (!D.pos) { D.pos = card.position.clone(); D.quat = card.quaternion.clone(); D.pin = card.getObjectByName(card.name + 'Pin'); D.pinZ = D.pin.position.z; }
    card.visible = u > 0;
    if (u <= 0) return;
    const a = smooth(range(u, 0, 0.5));                         // the sheet drifts in against the board
    const hit = range(u, 0.48, 0.66), stab = hit * hit;         // the pin speeds up as it goes in
    const after = range(u, 0.66, 1);                           // swing on the pin, then still
    const held = stab >= 1 ? 0 : 1;
    cardOff.set(-0.03 * (1 - a), 0.06 * (1 - a), (0.06 * (1 - a) + 0.003) * held);
    card.position.copy(D.pos).add(cardOff);
    const lean = 0.55 * (1 - a) + 0.05 * held * a;
    const flutter = Math.sin(a * Math.PI * 2.2) * 0.16 * (1 - a);
    const swing = after > 0 ? Math.sin(after * Math.PI * 3.2) * 0.1 * Math.exp(-after * 3.2) * (1 - after) : 0;
    qLean.setFromAxisAngle(AX, lean);
    qSwing.setFromAxisAngle(AZ, flutter + swing);
    card.quaternion.copy(D.quat).multiply(qSwing).multiply(qLean);
    D.pin.visible = u > 0.36;
    D.pin.position.z = D.pinZ + 0.07 * (1 - stab);
    // a tiny squash on impact
    const thud = hit >= 1 ? Math.exp(-after * 18) : 0;
    card.scale.set(1 + 0.02 * thud, 1 - 0.03 * thud, 1);
  }

  // exhaust: sprites shed from the nozzle that drift back and fade
  const nozzle = new Vector3(), back = new Vector3();
  function exhaust(dt, scale, on) {
    E.puffClock += dt;
    if (on && E.puffClock > 0.03) {
      E.puffClock = 0;
      const p = E.puffs[E.puffI++ % E.puffs.length];
      nozzle.set(-0.95, 0, 0).applyMatrix4(E.rocket.matrixWorld);
      back.set(-1, 0, 0).transformDirection(E.rocket.matrixWorld);
      p.position.copy(nozzle);
      p.userData.vel.copy(back).multiplyScalar(1.6 * scale).add(tmp.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3).multiplyScalar(scale));
      p.userData.life = 1; p.userData.size = scale * (0.22 + Math.random() * 0.12);
    }
    E.puffs.forEach((p) => {
      if (p.userData.life <= 0) { p.material.opacity = 0; return; }
      p.userData.life -= dt * 1.7;
      p.position.addScaledVector(p.userData.vel, dt);
      const l = Math.max(0, p.userData.life);
      p.material.opacity = l * 0.55;
      p.scale.setScalar(p.userData.size * (1.6 - l));
    });
  }
}
