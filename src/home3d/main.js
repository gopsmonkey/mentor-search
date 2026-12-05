// MentorshipMatch home page: the Blender desk scene, rendered live with three.js
// and driven by scroll (GSAP ScrollTrigger + Lenis smooth scrolling).
//
// Build: npm run build:3d  ->  public/js/home3d.js
//
// The page works without this file: the hero shows a Blender render, and each
// story step shows its own still. This script upgrades that into one live scene
// when WebGL is available and the visitor hasn't asked for reduced motion.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Vector2, Vector3, Quaternion, Matrix4, Raycaster,
  DirectionalLight, SpotLight, PointLight, HemisphereLight, PMREMGenerator, CanvasTexture,
  MeshBasicMaterial, MeshStandardMaterial, BufferAttribute, CatmullRomCurve3, SRGBColorSpace,
  NeutralToneMapping, PCFSoftShadowMap, MathUtils,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

const root = document.querySelector('[data-home3d]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

tiltTiles();
if (root) {
  if (reduceMotion || !hasWebGL()) root.classList.add('h3d-static');
  else start(root);
}

function hasWebGL() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

// --------------------------------------------------------------- small helpers
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const backOut = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const range = (s, a, b) => clamp01((s - a) / (b - a));

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function texture(c, flip = false) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.flipY = flip;
  return t;
}

function roundRect(x, X, Y, W, H, R) {
  x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath();
}

function fitText(x, text, maxW, size, weight = 700, family = 'Figtree, system-ui, sans-serif') {
  let s = size;
  do { x.font = `${weight} ${s}px ${family}`; s -= 2; } while (x.measureText(text).width > maxW && s > 10);
}

// --------------------------------------------------------------- canvas art
function woodTexture() {
  const [c, x] = canvas(1024, 512), r = rng(11);
  x.fillStyle = '#A57A55'; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 170; i++) {
    const y0 = r() * 560 - 24, amp = 2 + r() * 7, f = 0.002 + r() * 0.006, ph = r() * 6.28;
    const dark = r() < 0.62;
    x.strokeStyle = dark ? `rgba(96,60,34,${0.07 + r() * 0.17})` : `rgba(222,180,132,${0.05 + r() * 0.12})`;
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

function skyTexture() {
  const [c, x] = canvas(32, 512);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3F5D9E'); g.addColorStop(0.45, '#9C8DB4'); g.addColorStop(0.7, '#F0A98A'); g.addColorStop(1, '#F6C39A');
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

// The laptop screen: 'off', 'boot', 'match' or 'call'.
function makeScreen() {
  const [c, x] = canvas(1024, 640);
  const tex = texture(c);
  let last = '';
  function draw(mode, m) {
    const key = mode + '|' + (m ? m.name + m.score : '');
    if (key === last) return;
    last = key;
    const W = 1024, H = 640;
    x.textBaseline = 'middle'; x.textAlign = 'left';
    if (mode === 'off') {
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0d0f14'); g.addColorStop(1, '#05060a');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    } else if (mode === 'boot') {
      x.fillStyle = '#1E4FD8'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 64px Figtree, system-ui, sans-serif';
      x.fillText('MentorshipMatch', W / 2, H / 2 - 14);
      x.fillStyle = '#C6F432'; x.font = '600 28px Figtree, system-ui, sans-serif';
      x.fillText('Finding your match…', W / 2, H / 2 + 52);
    } else if (mode === 'match') {
      x.fillStyle = '#EEF4FF'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, 72);
      x.fillStyle = '#1E4FD8'; roundRect(x, 32, 20, 32, 32, 9); x.fill();
      x.fillStyle = '#1E2026'; x.font = '800 28px Figtree, system-ui, sans-serif'; x.fillText('MentorshipMatch', 78, 37);
      x.fillStyle = '#5B6170'; x.font = '700 20px Figtree, system-ui, sans-serif';
      x.fillText('YOUR TOP MATCH', 180, 120);
      x.fillStyle = '#fff'; roundRect(x, 160, 150, 704, 400, 30); x.fill();
      x.fillStyle = m.color || '#1E4FD8'; x.beginPath(); x.arc(270, 270, 70, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 54px Figtree, system-ui, sans-serif'; x.fillText(m.initials, 270, 272);
      x.textAlign = 'left'; x.fillStyle = '#1E2026'; fitText(x, m.name, 380, 40, 800); x.fillText(m.name, 370, 250);
      x.fillStyle = '#5B6170'; fitText(x, m.title, 380, 25, 600); x.fillText(m.title, 370, 296);
      x.lineWidth = 16; x.strokeStyle = '#DCE8FF'; x.beginPath(); x.arc(776, 272, 52, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = '#8DB40F'; x.beginPath(); x.arc(776, 272, 52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.score / 100); x.stroke();
      x.fillStyle = '#1E2026'; x.textAlign = 'center'; x.font = '800 30px Figtree, system-ui, sans-serif'; x.fillText(m.score + '%', 776, 274);
      x.textAlign = 'left';
      [[m.tag || 'Your interest', '#C6F432'], ['Video chat', '#DCE8FF'], ['Free this week', '#DCE8FF']].reduce((px, [t, col]) => {
        x.font = '700 22px Figtree, system-ui, sans-serif'; const w = x.measureText(t).width + 40;
        x.fillStyle = col; roundRect(x, px, 366, w, 46, 23); x.fill();
        x.fillStyle = '#1E2026'; x.fillText(t, px + 20, 390); return px + w + 12;
      }, 200);
      x.fillStyle = '#1E4FD8'; roundRect(x, 200, 456, 360, 62, 31); x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 25px Figtree, system-ui, sans-serif'; x.fillText('Request mentorship', 380, 488);
    } else {
      x.fillStyle = '#121419'; x.fillRect(0, 0, W, H);
      const g = x.createLinearGradient(0, 24, 0, 560); g.addColorStop(0, m.color || '#3463E6'); g.addColorStop(1, '#0E2A78');
      x.fillStyle = g; roundRect(x, 24, 24, W - 48, 520, 24); x.fill();
      x.fillStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.arc(W / 2, 270, 150, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 110px Figtree, system-ui, sans-serif'; x.fillText(m.initials, W / 2, 276);
      x.textAlign = 'left'; x.fillStyle = 'rgba(0,0,0,.45)'; roundRect(x, 48, 480, 360, 44, 22); x.fill();
      x.fillStyle = '#fff'; fitText(x, `${m.name} · ${m.title}`, 320, 22, 700); x.fillText(`${m.name} · ${m.title}`, 68, 503);
      x.fillStyle = '#fff'; roundRect(x, 48, 48, 440, 58, 29); x.fill();
      x.fillStyle = '#1E2026'; x.font = '600 23px Figtree, system-ui, sans-serif'; x.fillText('What made you pick engineering?', 72, 78);
      x.fillStyle = 'rgba(0,0,0,.4)'; roundRect(x, 860, 48, 116, 40, 20); x.fill();
      x.fillStyle = '#C6F432'; x.beginPath(); x.arc(884, 68, 7, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff'; x.font = '700 20px Figtree, system-ui, sans-serif'; x.fillText('12:04', 900, 69);
      x.fillStyle = '#EEF4FF'; roundRect(x, 770, 380, 200, 140, 16); x.fill();
      x.fillStyle = '#1E4FD8'; x.beginPath(); x.arc(870, 440, 34, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#1E2026'; x.textAlign = 'center'; x.font = '700 18px Figtree, system-ui, sans-serif'; x.fillText('You', 870, 498);
      [392, 452, 512, 572].forEach((cx) => { x.fillStyle = '#3A3D45'; x.beginPath(); x.arc(cx, 596, 22, 0, Math.PI * 2); x.fill(); });
      x.fillStyle = '#E5484D'; roundRect(x, 616, 574, 86, 44, 22); x.fill();
    }
    tex.needsUpdate = true;
  }
  return { tex, draw, reset: () => { last = ''; } };
}

// --------------------------------------------------------------- the live scene
function start(root) {
  root.classList.add('h3d-live');
  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({ lerp: 0.1, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  const stage = root.querySelector('.h3d-stage');
  const canvasEl = root.querySelector('.h3d-canvas');
  const shade = root.querySelector('.h3d-shade');
  const small = matchMedia('(max-width: 760px)').matches;

  const renderer = new WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = new Color('#1a1f30');
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  const camera = new PerspectiveCamera(34, 1, 0.01, 40);

  // Lights (positions are in three.js space: x right, y up, z toward the viewer).
  scene.add(new HemisphereLight('#c9d3f0', '#5a4030', 1.1));
  const sun = new DirectionalLight('#ffc58a', 3.2);
  sun.position.set(1.8, 3.9, -2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 9 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const front = new DirectionalLight('#e8eeff', 0.55);
  front.position.set(0.3, 1.4, 2.6);
  scene.add(front);
  const windowFill = new PointLight('#ffd9be', 0.9, 2.4, 2);
  windowFill.position.set(0.63, 0.95, -0.3);
  scene.add(windowFill);

  const pointer = new Vector2(0, 0), pointerSmooth = new Vector2(0, 0), ray = new Raycaster();
  let model = null;

  new GLTFLoader().load(root.dataset.model, (gltf) => {
    model = gltf.scene;
    scene.add(model);
    setup();
  }, undefined, () => { root.classList.remove('h3d-live'); root.classList.add('h3d-static'); });

  const S = {};      // named scene parts, filled by setup()
  let keys = [];     // camera bookmarks
  let screen, lamp = { on: true };

  function setup() {
    const N = (n) => model.getObjectByName(n);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m && (m.name === 'Oak' || m.name === 'OakDark')) planarUV(o);
    });
    ['WindowSky', 'City'].forEach((n) => N(n).traverse((o) => { o.castShadow = false; o.receiveShadow = false; }));

    // materials the GLB can't carry: wood grain, sky gradient, card labels, the laptop screen
    const wood = woodTexture();
    wood.anisotropy = renderer.capabilities.getMaxAnisotropy();
    model.traverse((o) => {
      if (o.isMesh && o.material.name === 'Oak') { o.material.map = wood; o.material.color.set('#ffffff'); o.material.needsUpdate = true; }
    });
    N('WindowSky').material = new MeshBasicMaterial({ map: skyTexture(), toneMapped: false });

    const chips = [...document.querySelectorAll('[data-matcher] button[data-name]')];
    const words = chips.length ? chips.map((b) => b.textContent.trim()) : ['Robotics', 'Medicine', 'Design'];
    const cardBg = ['#EEF4FF', '#C6F432', '#FFFFFF'];
    S.cards = [1, 2, 3].map((i) => N('Card' + i));
    S.cards.forEach((card, i) => {
      const lab = N(`Card${i + 1}Label`);
      lab.material = new MeshStandardMaterial({ map: labelTexture(words[i] || words[0], cardBg[i]), roughness: 0.85 });
      lab.userData.word = words[i];
      card.userData.baseScale = card.scale.clone();
    });

    screen = makeScreen();
    S.screen = N('Screen');
    S.screen.material = new MeshBasicMaterial({ map: screen.tex, toneMapped: false });
    S.lid = N('LidPivot');
    S.openLid = S.lid.rotation.x;
    S.closedLid = Math.PI / 2;
    S.plane = N('PaperPlane');
    S.planeRest = { pos: S.plane.position.clone(), quat: S.plane.quaternion.clone() };
    S.em = N('Em');
    S.emBase = S.em.position.clone();
    S.pupils = [N('EmPupilL'), N('EmPupilR')];
    S.pupils.forEach((p) => { p.rotation.order = 'YXZ'; });
    S.bulb = N('Bulb');
    S.lampParts = ['LampHead', 'LampShade', 'LampShadeInner', 'Bulb', 'LampBase', 'LampElbow', 'LampArmA0', 'LampArmA2', 'LampArmB0', 'LampArmB2']
      .map(N).filter(Boolean);
    S.laptop = N('Laptop');

    // lamp light comes from the bulb, aimed where the shade points
    model.updateMatrixWorld(true);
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
    scene.add(spot, spot.target, glow);
    lamp = { on: true, spot, glow, mat: S.bulb.material, emissive: S.bulb.material.emissiveIntensity };

    // camera bookmarks from the GLB, plus a close-up of the open screen
    keys = ['Hero', 'Step1', 'Step2'].map((k) => {
      const c = N('Cam' + k);
      return { pos: c.getWorldPosition(new Vector3()), tgt: N('Tgt' + k).getWorldPosition(new Vector3()),
        fov: c.userData.fov || 34, shift: c.userData.shift || 0 };
    });
    S.lid.rotation.x = S.openLid;
    model.updateMatrixWorld(true);
    const sc = S.screen.getWorldPosition(new Vector3());
    const sn = new Vector3(0, 0, 1).applyQuaternion(S.screen.getWorldQuaternion(new Quaternion()));
    keys.push({ pos: sc.clone().addScaledVector(sn, 0.58).add(new Vector3(0, 0.03, 0)), tgt: sc.clone(), fov: 34, shift: -0.17 });
    S.screenPos = sc; S.screenNormal = sn;

    // paper airplane route: up off the desk, a lazy loop past the pinboard, then into the screen
    const p0 = S.planeRest.pos;
    S.route = new CatmullRomCurve3([
      p0.clone(),
      p0.clone().add(new Vector3(-0.05, 0.16, 0.06)),
      new Vector3(-0.32, 0.5, -0.12),
      new Vector3(-0.05, 0.62, -0.28),
      new Vector3(0.22, 0.42, 0.05),
      sc.clone().addScaledVector(sn, 0.2),
      sc.clone().addScaledVector(sn, 0.01),
    ], false, 'centripetal');

    document.fonts && document.fonts.ready.then(() => { screen.reset(); S.cards.forEach((card, i) => {
      const lab = N(`Card${i + 1}Label`); lab.material.map = labelTexture(words[i] || words[0], cardBg[i]); lab.material.needsUpdate = true;
    }); });

    hookScroll();
    hookPointer();
    resize();
    new ResizeObserver(resize).observe(stage);
    gsap.ticker.add(frame);
  }

  function planarUV(mesh) {
    const g = mesh.geometry;
    if (g.attributes.uv) return;
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 1.9 + 0.5; uv[i * 2 + 1] = p.getZ(i) / 0.86 + 0.5 + p.getY(i) * 0.6; }
    g.setAttribute('uv', new BufferAttribute(uv, 2));
  }

  // ------------------------------------------------ scroll: s goes 0 (hero) -> 3 (video call)
  let sTarget = 0, s = 0;
  const steps = [...root.querySelectorAll('.m-step')];
  const progress = steps.map(() => 0);
  function hookScroll() {
    steps.forEach((el, i) => ScrollTrigger.create({
      trigger: el, start: 'top 85%', end: 'top 5%',
      onUpdate: (st) => { progress[i] = st.progress; sTarget = progress.reduce((a, b) => a + b, 0); },
      onRefresh: (st) => { progress[i] = st.progress; sTarget = progress.reduce((a, b) => a + b, 0); },
    }));
    s = sTarget;
    ScrollTrigger.refresh();
  }

  // ------------------------------------------------ pointer: parallax, Em's eyes, clickable things
  let hovered = null;
  function hookPointer() {
    addEventListener('pointermove', (e) => {
      pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    }, { passive: true });
    canvasEl.addEventListener('click', () => {
      if (!hovered) return;
      if (hovered === 'lamp') toggleLamp();
      else if (hovered === 'em') { hop(); document.querySelector('.em-launch')?.click(); }
      else if (hovered === 'laptop') lenis.scrollTo(steps[2], { offset: -innerHeight * 0.05 });
      else if (hovered.startsWith('card')) {
        const i = Number(hovered.slice(4));
        wiggle(S.cards[i]);
        document.querySelectorAll('[data-matcher] button[data-name]')[i]?.click();
      }
    });
    document.addEventListener('mm:match', (e) => { match = e.detail; wiggle(S.cards[e.detail.index]); });
  }

  function pick() {
    if (!model) return null;
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(model, true)[0];
    if (!hit) return null;
    for (let o = hit.object; o; o = o.parent) {
      if (o === S.em) return 'em';
      if (o === S.laptop) return s > 1.2 && s < 2.2 ? 'laptop' : null;
      const ci = S.cards.indexOf(o);
      if (ci >= 0) return o.visible && o.scale.x > 0.5 ? 'card' + ci : null;
      if (S.lampParts.includes(o)) return 'lamp';
    }
    return null;
  }

  function toggleLamp() {
    lamp.on = !lamp.on;
    gsap.to(lamp.spot, { intensity: lamp.on ? 9 : 0, duration: 0.25 });
    gsap.to(lamp.glow, { intensity: lamp.on ? 0.35 : 0, duration: 0.25 });
    gsap.to(lamp.mat, { emissiveIntensity: lamp.on ? lamp.emissive : 0.05, duration: 0.25 });
  }

  function hop() {
    gsap.timeline()
      .to(S.em.position, { y: S.emBase.y + 0.05, duration: 0.18, ease: 'power2.out' })
      .to(S.em.position, { y: S.emBase.y, duration: 0.35, ease: 'bounce.out' });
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

  // ------------------------------------------------ per-frame
  let match = null, last = performance.now(), firstFrame = true;
  const camPos = new Vector3(), camTgt = new Vector3(), tmp = new Vector3(), right = new Vector3(), up = new Vector3();
  const m4 = new Matrix4(), qa = new Quaternion();

  function currentMatch() {
    if (match) return match;
    const b = document.querySelector('[data-matcher] button.on') || document.querySelector('[data-matcher] button');
    if (!b) return { name: 'Your mentor', title: 'Professional', initials: 'M', color: '#1E4FD8', score: 96, tag: 'Your interest' };
    return { name: b.dataset.name, title: b.dataset.title, initials: b.dataset.initials, color: b.dataset.color,
      score: Number(b.dataset.score), tag: b.textContent.trim() };
  }

  function frame() {
    if (!inView.on || !keys.length) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    s += (sTarget - s) * (1 - Math.exp(-dt * 7));
    if (Math.abs(sTarget - s) < 0.0005) s = sTarget;

    // camera: ease between bookmarks, then add pointer parallax
    const i = Math.min(Math.floor(s), keys.length - 2), t = easeInOut(clamp01(s - i));
    const A = keys[i], B = keys[i + 1];
    camPos.lerpVectors(A.pos, B.pos, t);
    camTgt.lerpVectors(A.tgt, B.tgt, t);
    let fov = MathUtils.lerp(A.fov, B.fov, t);
    let shift = MathUtils.lerp(A.shift, B.shift, t);
    pointerSmooth.lerp(pointer, 1 - Math.exp(-dt * 4));
    camera.position.copy(camPos);
    camera.lookAt(camTgt);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const par = 0.035 * (1 - range(s, 2.3, 3) * 0.7);
    camera.position.addScaledVector(right, pointerSmooth.x * par).addScaledVector(up, pointerSmooth.y * par * 0.6);
    camera.lookAt(camTgt);

    const aspect = W / H;
    let yShift = 0;
    if (aspect < 1.1) {           // phones: center the subject above the step card
      fov = Math.min(64, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) * 1.45 / aspect)));
      shift = 0;
      yShift = s > 0.5 ? 0.16 : 0.06;
    } else if (aspect < 1.7) {
      fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) * 1.7 / aspect));
      shift *= 0.7;
    }
    camera.fov = fov;
    if (shift || yShift) camera.setViewOffset(W, H, shift * W, yShift * H, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();

    // cards pop onto the board on the way to step 1
    S.cards.forEach((card, k) => {
      const p = range(s, 0.3 + k * 0.14, 0.62 + k * 0.14);
      const sc = p <= 0 ? 0 : backOut(p);
      card.visible = sc > 0.001;
      card.scale.copy(card.userData.baseScale).multiplyScalar(Math.max(0.001, sc));
    });

    // lid opens, the airplane flies in, the screen wakes up
    const lidT = smooth(range(s, 1.15, 1.7));
    S.lid.rotation.x = MathUtils.lerp(S.closedLid, S.openLid, lidT);
    const f = range(s, 1.2, 1.95);
    if (f <= 0) {
      S.plane.visible = true;
      S.plane.position.copy(S.planeRest.pos);
      S.plane.quaternion.copy(S.planeRest.quat);
      S.plane.scale.setScalar(1);
    } else {
      const u = easeInOut(f);
      S.route.getPointAt(u, S.plane.position);
      S.route.getPointAt(Math.min(1, u + 0.02), tmp);
      if (tmp.distanceToSquared(S.plane.position) > 1e-10) {
        m4.lookAt(S.plane.position, tmp, new Vector3(0, 1, 0));
        qa.setFromRotationMatrix(m4);
        S.plane.quaternion.slerpQuaternions(S.planeRest.quat, qa, smooth(range(f, 0, 0.12)));
      }
      S.plane.scale.setScalar(1 - smooth(range(f, 0.86, 1)));
      S.plane.visible = f < 1;
    }
    const m = currentMatch();
    screen.draw(lidT < 0.05 ? 'off' : f < 0.97 ? 'boot' : s < 2.45 ? 'match' : 'call', m);

    // Em watches the pointer
    ray.setFromCamera(pointerSmooth, camera);
    const look = ray.ray.at(0.9, tmp);
    S.pupils.forEach((p) => {
      const local = p.parent.worldToLocal(look.clone()).sub(p.position).normalize();
      p.rotation.y = MathUtils.clamp(Math.atan2(local.x, local.z), -0.55, 0.55);
      p.rotation.x = MathUtils.clamp(-Math.asin(MathUtils.clamp(local.y, -1, 1)), -0.45, 0.45);
    });

    // the hero darkening fades out as the story starts
    if (shade) shade.style.opacity = String(1 - smooth(range(s, 0.05, 0.6)));

    // hover state (cheap enough per frame for this scene)
    const h = pick();
    if (h !== hovered) { hovered = h; canvasEl.style.cursor = h ? 'pointer' : ''; }

    renderer.render(scene, camera);
    if (firstFrame) { firstFrame = false; root.classList.add('h3d-ready'); }
  }
}

// --------------------------------------------------------------- field tiles tilt toward the pointer
function tiltTiles() {
  if (reduceMotion || !matchMedia('(hover: hover)').matches) return;
  document.querySelectorAll('.m-tile').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(700px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg) translateY(-4px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
