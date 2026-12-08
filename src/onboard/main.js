// Onboarding cutscene: 3D Em on the rocket, floating in the dusk sky next to
// the questions (views/onboarding/cutscene.ejs). Em reacts to what the student
// does through events from public/js/onboard.js:
//   ob:step   a barrel roll into the next question, and a pose for it
//   ob:pick   a cheer: arms up, happy eyes, a hop in the seat
//   ob:launch the rocket pitches up and blasts off before the form submits
// Same model as the home intro (public/models/em.glb). Em never leaves the seat.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Vector2, Vector3, Quaternion, Matrix4, Euler, MathUtils,
  MeshBasicMaterial, AdditiveBlending, DirectionalLight, HemisphereLight, PMREMGenerator, SRGBColorSpace,
  NeutralToneMapping, Sprite, SpriteMaterial, CanvasTexture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const root = document.querySelector('[data-obx]');
const canvas = root && root.querySelector('[data-obx-canvas]');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const webgl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
if (canvas && webgl && !reduce) start();

function start() {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  scene.add(new HemisphereLight('#d6e2ff', '#ffb89c', 1.3));
  const key = new DirectionalLight('#fff0e2', 2.6); key.position.set(2.5, 3.5, 4); scene.add(key);
  const rim = new DirectionalLight('#8fb6ff', 2.4); rim.position.set(-3, 2.5, -3.5); scene.add(rim);
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const target = new Vector3(0, 0.18, 0);

  // fit the rocket in whatever shape the stage is (tall half-screen on desktop, wide strip on phones)
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tv = Math.tan(MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect;
    const dist = Math.max(1.65 / th, 1.25 / tv);
    camera.position.set(0, 0.5, dist);
    target.y = 0.18 + (h > w ? -0.05 : 0.1);   // leave room for Em's bubble above
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------------------------------------------------------------- the rig
  const E = {};
  const seatM = new Matrix4(), seatPos = new Vector3(), seatQ = new Quaternion(), seatS = new Vector3();
  new GLTFLoader().load('/models/em.glb', (gltf) => {
    const N = (n) => gltf.scene.getObjectByName(n);
    E.em = N('Em'); E.rocket = N('Rocket'); E.seat = N('RocketSeat');
    E.head = N('EmHead'); E.armL = N('EmArmL'); E.armR = N('EmArmR'); E.cape = N('EmCape');
    E.eyes = [N('EmEyeL'), N('EmEyeR')]; E.smiles = [N('EmSmileL'), N('EmSmileR')];
    E.flame = N('Flame'); E.core = N('FlameCore');
    if (!E.em || !E.rocket || !E.seat) return;
    E.smiles.forEach((o) => { o.visible = false; });
    [[E.flame, '#ff7a2e', 0.9], [E.core, '#ffd36b', 1.0]].forEach(([g, col, op]) => g.traverse((m) => {
      if (m.isMesh) m.material = new MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    }));
    E.group = new Group();
    E.group.add(E.rocket, E.em);
    E.seatLocal = new Matrix4().compose(new Vector3(0, -0.07, 0), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.55), new Vector3(0.62, 0.62, 0.62));
    scene.add(E.group);
    puffs();
    renderer.compileAsync(scene, camera).catch(() => {}).finally(() => {
      root.classList.add('is-3d');
      requestAnimationFrame(frame);
    });
  }, undefined, () => {});

  // exhaust puffs: soft sprites shed from the nozzle
  const P = [];
  function puffs() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,214,170,.95)'); g.addColorStop(1, 'rgba(255,140,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
    for (let i = 0; i < 40; i++) {
      const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0, toneMapped: false }));
      s.userData = { life: 0, vel: new Vector3(), size: 0.2 };
      E.group.add(s); P.push(s);
    }
  }
  let puffI = 0, puffClock = 0;
  const nozzle = new Vector3(), backDir = new Vector3(), jitter = new Vector3();
  function exhaust(dt, power) {
    puffClock += dt;
    if (puffClock > 0.045 / power) {
      puffClock = 0;
      const p = P[puffI++ % P.length];
      nozzle.set(-0.95, 0, 0).applyMatrix4(E.rocket.matrixWorld);
      backDir.set(-1, 0, 0).transformDirection(E.rocket.matrixWorld);
      p.position.copy(nozzle);
      p.userData.vel.copy(backDir).multiplyScalar(1.4 * power).add(jitter.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.3));
      p.userData.life = 1; p.userData.size = (0.2 + Math.random() * 0.12) * Math.min(2, power);
    }
    P.forEach((p) => {
      if (p.userData.life <= 0) { p.material.opacity = 0; return; }
      p.userData.life -= dt * 1.6;
      p.position.addScaledVector(p.userData.vel, dt);
      const l = Math.max(0, p.userData.life);
      p.material.opacity = l * 0.5;
      p.scale.setScalar(p.userData.size * (1.7 - l));
    });
  }

  // ---------------------------------------------------------------- reactions
  const POSE = { hello: 'wave', grade: 'idle', fields: 'idle', major: 'think', goals: 'idle', meet: 'wave', extras: 'idle', launch: 'cheer' };
  let pose = 'wave', swoopT = 1, swoopDir = 1, cheerT = 1, launchT = -1, lastStep = 0;
  document.addEventListener('ob:step', (e) => {
    swoopDir = e.detail.index >= lastStep ? 1 : -1; lastStep = e.detail.index;
    swoopT = e.detail.index === 0 ? 1 : 0;
    pose = POSE[e.detail.name] || 'idle';
  });
  document.addEventListener('ob:pick', () => { cheerT = 0; });
  document.addEventListener('ob:launch', () => { launchT = 0; pose = 'cheer'; });

  const pointer = new Vector2(), pointerSmooth = new Vector2();
  addEventListener('pointermove', (e) => { pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });

  // ---------------------------------------------------------------- per frame
  const BASE = new Quaternion().setFromEuler(new Euler(0.1, -0.42, 0.2, 'YXZ'));
  const qRoll = new Quaternion(), qTilt = new Quaternion(), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const damp = (a, b, k, dt) => MathUtils.lerp(a, b, 1 - Math.exp(-k * dt));
  let last = performance.now(), upK = 0, waveK = 0, thinkK = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    pointerSmooth.lerp(pointer, 1 - Math.exp(-dt * 4));
    swoopT = Math.min(1, swoopT + dt / 1.05);
    cheerT = Math.min(1, cheerT + dt / 0.75);
    if (launchT >= 0) launchT = Math.min(1.6, launchT + dt / 1.35);

    // the rocket: bobbing, a barrel roll + little loop on each new question, a blast-off at the end
    const s = ease(swoopT), loop = Math.sin(s * Math.PI);
    const L = launchT > 0 ? launchT * launchT : 0;
    E.rocket.position.set(0.12 * swoopDir * loop + 3.2 * L, Math.sin(t * 1.5) * 0.06 + 0.3 * loop + 4.2 * L, -0.25 * loop);
    qRoll.setFromAxisAngle(X, swoopDir * s * Math.PI * 2 * (swoopT < 1 ? 1 : 0) + Math.sin(t * 1.1) * 0.06);
    qTilt.setFromAxisAngle(Z, Math.sin(t * 0.9) * 0.04 + 0.85 * Math.min(1, (launchT > 0 ? launchT : 0) * 1.6) - 0.1 * loop);
    E.rocket.quaternion.copy(BASE).multiply(qTilt).multiply(qRoll);
    E.rocket.updateMatrixWorld(true);

    // Em rides along in the seat
    seatM.multiplyMatrices(E.seat.matrixWorld, E.seatLocal).decompose(seatPos, seatQ, seatS);
    E.em.position.copy(seatPos); E.em.quaternion.copy(seatQ); E.em.scale.copy(seatS);
    const cheer = cheerT < 1 ? Math.sin(cheerT * Math.PI) : 0;
    if (cheer) E.em.position.y += cheer * 0.1 * seatS.x;
    upK = damp(upK, Math.max(cheer, pose === 'cheer' ? 1 : 0, loop * 0.8), 10, dt);
    waveK = damp(waveK, pose === 'wave' && upK < 0.5 ? 1 : 0, 6, dt);
    thinkK = damp(thinkK, pose === 'think' && upK < 0.5 ? 1 : 0, 6, dt);
    const wob = Math.sin(t * 12) * 0.12 * upK;
    E.armL.rotation.set(-0.9 * (1 - upK), 0, -2.3 * upK + wob);
    const wave = Math.sin(t * 9) * 0.32 * waveK;
    E.armR.rotation.set(-0.9 * (1 - upK) * (1 - waveK) * (1 - thinkK) - 1.2 * thinkK, 0, 2.3 * upK - wob + (2.1 + wave) * waveK + 1.5 * thinkK);
    const happy = upK > 0.5;
    E.smiles.forEach((o) => { o.visible = happy; });
    const blink = (t % 3.4) < 0.12 ? 0.15 : 1;
    E.eyes.forEach((o) => { o.visible = !happy; o.scale.y = blink; });
    // looks toward the questions (screen right), follows the pointer a little, tilts the head when thinking
    E.head.rotation.y = damp(E.head.rotation.y, -0.35 + pointerSmooth.x * 0.4, 5, dt);
    E.head.rotation.x = damp(E.head.rotation.x, -pointerSmooth.y * 0.18 - 0.12 * thinkK, 5, dt);
    E.head.rotation.z = damp(E.head.rotation.z, 0.22 * thinkK, 5, dt);
    E.cape.rotation.x = 0.12 + Math.sin(t * 9) * 0.06 * (1.4 + loop + L * 4);
    const fl = (0.85 + Math.sin(t * 31) * 0.08 + Math.sin(t * 17.3) * 0.07) * (1 + 0.6 * loop + 1.8 * Math.min(1, launchT > 0 ? launchT * 3 : 0));
    E.flame.scale.set(1, fl, 1); E.core.scale.set(1, fl * 0.95, 1);
    exhaust(dt, 1 + loop * 1.5 + (launchT > 0 ? 3 : 0));

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
}
