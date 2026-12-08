// The space half of the intro: stars, the Earth (textures baked by
// tools/earth_textures.py), its atmosphere, glowing arcs for mentor
// connections around the world, and a bank of clouds to dive through.

import {
  Scene, Group, Mesh, Points, Sprite, Line, SphereGeometry, BufferGeometry, Float32BufferAttribute,
  MeshStandardMaterial, ShaderMaterial, PointsMaterial, SpriteMaterial, LineBasicMaterial, TextureLoader,
  CanvasTexture, SRGBColorSpace, AdditiveBlending, BackSide, Vector3, Color, DirectionalLight, HemisphereLight,
  LineSegments,
} from 'three';

export const EARTH_R = 10;
export const EARTH_AT = new Vector3(15, -10, -34);

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function glowTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

function cloudTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rng(5);
  for (let i = 0; i < 26; i++) {
    const X = 128 + (r() - 0.5) * 120, Y = 128 + (r() - 0.5) * 70, R = 30 + r() * 48;
    const g = x.createRadialGradient(X, Y, 0, X, Y, R);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

export function buildSpace(renderer) {
  const scene = new Scene();
  const r = rng(42);

  // light: a warm sun from the upper left, a cool sky fill so the night side isn't black
  const sun = new DirectionalLight('#fff3e0', 3.0);
  sun.position.set(-8, 6, 10);
  scene.add(sun, new HemisphereLight('#8fb2ff', '#0b1430', 0.55));
  const rim = new DirectionalLight('#5ab8ff', 1.6);
  rim.position.set(6, 2, -10);
  scene.add(rim);

  // --- stars: three shells with different sizes, tinted white/blue/teal
  const starTex = glowTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]);
  const stars = new Group();
  [[2200, 0.55], [700, 1.0], [120, 1.8]].forEach(([n, size]) => {
    const pos = [], col = [];
    const tints = [new Color('#ffffff'), new Color('#cfe0ff'), new Color('#9ff0e0'), new Color('#ffe6c4')];
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, rad = 120 + r() * 60, q = Math.sqrt(1 - u * u);
      pos.push(Math.cos(a) * q * rad, u * rad, Math.sin(a) * q * rad);
      const c = tints[Math.floor(r() * tints.length)]; const b = 0.55 + r() * 0.45;
      col.push(c.r * b, c.g * b, c.b * b);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    stars.add(new Points(g, new PointsMaterial({ size, map: starTex, vertexColors: true, transparent: true, depthWrite: false,
      blending: AdditiveBlending, sizeAttenuation: true, toneMapped: false })));
  });
  scene.add(stars);

  // --- the Earth
  const loader = new TextureLoader();
  const earth = new Group();
  earth.position.copy(EARTH_AT);
  earth.rotation.set(0.38, 0, 0.12);
  scene.add(earth);
  const surfaceMap = loader.load('/img/3d/earth.webp');
  surfaceMap.colorSpace = SRGBColorSpace;
  surfaceMap.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const surface = new Mesh(new SphereGeometry(EARTH_R, 128, 64),
    new MeshStandardMaterial({ map: surfaceMap, roughness: 0.78, metalness: 0.0 }));
  surface.name = 'Earth';
  earth.add(surface);
  const cloudMap = loader.load('/img/3d/earth-clouds.webp');
  const clouds = new Mesh(new SphereGeometry(EARTH_R * 1.012, 96, 48),
    new MeshStandardMaterial({ color: '#ffffff', alphaMap: cloudMap, transparent: true, depthWrite: false, roughness: 1 }));
  earth.add(clouds);

  // atmosphere: a soft fresnel halo around the limb
  const atmo = new Mesh(new SphereGeometry(EARTH_R * 1.07, 96, 48), new ShaderMaterial({
    side: BackSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { glow: { value: new Color('#59b6ff') }, power: { value: 1.0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 glow; uniform float power; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(clamp(0.78 + dot(vN, vV), 0.0, 1.0), 4.0); gl_FragColor = vec4(glow * f * 1.6 * power, f * power); }`,
  }));
  atmo.position.copy(EARTH_AT);
  scene.add(atmo);
  const haze = new Mesh(new SphereGeometry(EARTH_R * 1.002, 96, 48), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { glow: { value: new Color('#7cc8ff') } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 glow; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.0 - clamp(dot(vN, vV), 0.0, 1.0), 2.6); gl_FragColor = vec4(glow * f * 0.9, f); }`,
  }));
  earth.add(haze);

  // --- mentor connections: arcs between points on the globe, each with a bright spark travelling along it
  const arcs = [];
  const dotTex = glowTexture([[0, 'rgba(160,255,235,1)'], [0.3, 'rgba(95,242,214,.65)'], [1, 'rgba(95,242,214,0)']]);
  const spot = () => { const u = r() * 1.5 - 0.75, a = -0.4 + r() * 2.4, q = Math.sqrt(1 - u * u); return new Vector3(Math.cos(a) * q, u, Math.sin(a) * q); };
  for (let i = 0; i < 9; i++) {
    const a = spot(), b = spot();
    if (a.angleTo(b) < 0.35) { i--; continue; }
    const pts = [], n = 64, lift = 0.06 + a.angleTo(b) * 0.12;
    for (let k = 0; k <= n; k++) {
      const t = k / n, p = a.clone().lerp(b, t).normalize();
      pts.push(p.multiplyScalar(EARTH_R * (1.01 + Math.sin(Math.PI * t) * lift)));
    }
    const line = new Line(new BufferGeometry().setFromPoints(pts),
      new LineBasicMaterial({ color: '#5ff2d6', transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    earth.add(line);
    const spark = new Sprite(new SpriteMaterial({ map: dotTex, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    spark.scale.setScalar(0.9);
    earth.add(spark);
    [a, b].forEach((p) => { const d = new Sprite(new SpriteMaterial({ map: dotTex, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      d.position.copy(p.clone().multiplyScalar(EARTH_R * 1.012)); d.scale.setScalar(0.55); earth.add(d); });
    arcs.push({ pts, spark, line, speed: 0.12 + r() * 0.12, phase: r() });
  }

  // --- cloud bank above the spot we dive into (the point of the globe facing the start camera)
  const cloudTex = cloudTexture();
  const entryNormal = new Vector3(0, 0, 6).sub(EARTH_AT).normalize();
  const entry = EARTH_AT.clone().addScaledVector(entryNormal, EARTH_R);
  const puffs = new Group();
  const tA = new Vector3(), tB = new Vector3();
  tA.crossVectors(entryNormal, new Vector3(0, 1, 0)).normalize();
  tB.crossVectors(entryNormal, tA).normalize();
  for (let i = 0; i < 70; i++) {
    const s = new Sprite(new SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0, color: '#ffffff' }));
    const alt = 0.15 + r() * 1.6, rad = Math.sqrt(r()) * 2.6, ang = r() * Math.PI * 2;
    s.position.copy(entry).addScaledVector(entryNormal, alt).addScaledVector(tA, Math.cos(ang) * rad).addScaledVector(tB, Math.sin(ang) * rad);
    s.scale.setScalar(0.9 + r() * 1.4);
    s.material.rotation = r() * Math.PI * 2;
    s.userData.base = 0.55 + r() * 0.45;
    puffs.add(s);
  }
  scene.add(puffs);

  // --- warp streaks: short lines around the camera that stream past during the dive
  const N = 260, seg = new Float32Array(N * 6), streakSeed = [];
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, rad = 0.6 + r() * 3.2;
    streakSeed.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad, z: -r() * 30, len: 0.4 + r() * 1.2 });
  }
  const streakGeo = new BufferGeometry();
  streakGeo.setAttribute('position', new Float32BufferAttribute(seg, 3));
  const streaks = new LineSegments(streakGeo, new LineBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0,
    blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  streaks.frustumCulled = false;

  function update(t, dt, dive, camera) {
    earth.rotation.y = 0.9 + t * 0.012;
    clouds.rotation.y = t * 0.006;
    stars.rotation.y = t * 0.002;
    arcs.forEach((a) => {
      const k = (t * a.speed + a.phase) % 1;
      const idx = k * (a.pts.length - 1), i0 = Math.floor(idx);
      a.spark.position.lerpVectors(a.pts[i0], a.pts[Math.min(i0 + 1, a.pts.length - 1)], idx - i0);
      a.spark.material.opacity = Math.sin(k * Math.PI);
      a.line.material.opacity = 0.35 + 0.2 * Math.sin(t * 1.5 + a.phase * 6);
    });
    // clouds appear as we get close, then thin out as we pass through
    const near = Math.max(0, Math.min(1, (dive - 0.55) / 0.25));
    puffs.children.forEach((p) => { p.material.opacity = p.userData.base * near; });
    // streaks ride with the camera
    if (!streaks.parent) scene.add(streaks);
    streaks.position.copy(camera.position);
    streaks.quaternion.copy(camera.quaternion);
    const speed = Math.sin(Math.min(1, dive / 0.9) * Math.PI);
    streaks.material.opacity = 0.55 * speed;
    const arr = streakGeo.attributes.position.array;
    streakSeed.forEach((s, i) => {
      s.z += dt * (6 + speed * 60);
      if (s.z > 0) s.z -= 30;
      const L = s.len * (0.3 + speed * 2.5);
      arr.set([s.x, s.y, s.z, s.x, s.y, s.z - L], i * 6);
    });
    streakGeo.attributes.position.needsUpdate = true;
  }

  return { scene, earth, surface, atmo, puffs, update, entry, entryNormal, sun };
}
