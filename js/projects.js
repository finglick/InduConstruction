// The project model: every listed project as a massing model, all at one scale.
import * as THREE from '../vendor/three.module.min.js';
import { skyReflection } from './tower.js';
import { crownGeometry } from './nature.js';
import { createPace } from './pace.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const F = 0.34; // one storey
const row = (n, floors, w, d, cols, gap, z0 = 0) => Array.from({ length: n }, (_, i) => ({
  x: ((i % cols) - (cols - 1) / 2) * (w + gap), z: Math.floor(i / cols) * (d + gap) + z0, w, d, floors,
}));

// Facts from the firm's IndiaMART listing. No height listed means outline only: `floors` is then a stand-in.
export const PROJECTS = [
  { year: 1991, name: 'Navre Nagar', place: 'Ambernath', height: '33 buildings of ground + 3, and 2 of ground + 7', area: '5,00,000 sq ft', partner: 'Raghunath Associates', role: 'Partner',
    blocks: [...row(33, 4, 1.35, 1, 7, 0.75, -4.2), ...row(2, 8, 1.35, 1, 2, 2.85, 5.4)] },
  { year: 1994, name: 'Kalyan homes', place: 'Kalyan', height: '6 buildings of stilt + 7, and 2 of ground + 3', area: '1,50,000 sq ft', partner: 'Gagangiri Builders & Developers', role: 'Partner',
    blocks: [...row(6, 8, 1.9, 1.5, 3, 1.3, -2.8), ...row(2, 4, 2.4, 1.3, 2, 1.3, 2.6)] },
  { year: 1995, name: 'Kalyan, near Bhadridal', place: 'Kalyan', height: 'Stilt + 7', area: '40,000 sq ft', partner: 'Gagangiri Associates', role: 'Partner',
    blocks: row(1, 8, 3, 2, 1, 0) },
  { year: 1999, name: 'Commercial building', place: 'Goregaon', height: '', area: '25,000 sq ft', partner: 'Supreme Industries', role: 'Project management consultant',
    blocks: row(1, 5, 3.6, 2.2, 1, 0) },
  { year: 2000, name: 'Kingston Tower', place: 'Goregaon', height: 'Ground + 34', area: '2,00,000 sq ft', partner: 'Siroya Developers', role: 'Partner',
    blocks: row(1, 35, 3.2, 2.2, 1, 0) },
  { year: 2001, name: 'Veera Desai Road homes', place: 'Andheri', height: 'Stilt + 7', area: '70,000 sq ft', partner: 'Emerald Developers', role: 'Contractor',
    blocks: row(1, 8, 4.4, 2.2, 1, 0) },
  { year: 2002, name: 'Commercial galas', place: 'Sakinaka', height: '', area: '50,000 sq ft', partner: 'Vijaya Synthetic Mill', role: 'Project management consultant',
    blocks: row(1, 4, 5.4, 2.8, 1, 0) },
  { year: 2003, name: 'Shanti Heights', place: 'Naigaon, Dadar', height: '', area: '1,80,000 sq ft', partner: 'Prime Developers', role: 'Project management consultant',
    blocks: row(1, 14, 3.4, 2.4, 1, 0) },
];

const THEMES = {
  light: { plate: 0xffffff, slab: 0xffffff, glass: 0x5f8fe6, line: 0x1d4fbe, leaf: 0x7fa85a, sun: 2.1, sky: 2 },
  dark: { plate: 0x0f2c63, slab: 0xb9c9e6, glass: 0x2a5bc4, line: 0x9dbcff, leaf: 0x2f6b58, sun: 1.9, sky: 1.7 },
};

export function createModel(canvas, { small, still }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.autoUpdate = false; // redrawn only while a project goes up
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  const sky = new THREE.HemisphereLight(0xffffff, 0x9db4de, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(-10, 20, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 15, bottom: -13, near: 1, far: 60 });
  sun.shadow.bias = -0.001;
  scene.add(sky, sun);

  const plate = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 0.3, 80), new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  plate.position.y = -0.17;
  plate.receiveShadow = true;
  scene.add(plate);
  const rings = new THREE.Group();
  const ringMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.25 });
  for (const r of [3, 6, 9]) {
    const a = [];
    for (let i = 0; i <= 80; i++) a.push(new THREE.Vector3(Math.cos((i / 80) * 6.2832) * r, 0.005, Math.sin((i / 80) * 6.2832) * r));
    rings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(a), ringMat));
  }
  scene.add(rings);

  const MAX = Math.max(...PROJECTS.map((p) => p.blocks.reduce((n, b) => n + b.floors, 0)));
  const box = new THREE.BoxGeometry(1, 1, 1);
  const slabMat = new THREE.MeshStandardMaterial({ roughness: 0.8 }), glassMat = new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.2, envMap: skyReflection(renderer) });
  const slabs = new THREE.InstancedMesh(box, slabMat, MAX), bodies = new THREE.InstancedMesh(box, glassMat, MAX);
  slabs.castShadow = bodies.castShadow = slabs.receiveShadow = true;
  slabs.frustumCulled = bodies.frustumCulled = false;
  const lineMat = new THREE.LineBasicMaterial({ transparent: true });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat);
  lines.frustumCulled = false;
  scene.add(slabs, bodies, lines);

  // Trees fill whatever part of the plate the project leaves free
  const spots = Array.from({ length: 130 }, () => { const a = Math.random() * 6.2832, r = 2 + Math.sqrt(Math.random()) * 7.1; return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 0.45 + Math.random() * 0.5, turn: Math.random() * 6 }; });
  const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
  const trees = new THREE.InstancedMesh(crownGeometry(), leafMat, spots.length);
  trees.castShadow = trees.receiveShadow = true;
  trees.frustumCulled = false;
  spots.forEach((_, i) => trees.setColorAt(i, new THREE.Color().setHSL(0.24 + Math.random() * 0.1, 0.4, 0.6 + Math.random() * 0.25)));
  scene.add(trees);
  const up = new THREE.Vector3(0, 1, 0);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), cA = new THREE.Color(), cB = new THREE.Color();
  let cells = [], dirty = true, solid = true, count = 0, age = 0, height = 3, spread = 5, viewH = 3, viewS = 5, spin = -0.6, spinV = 0, night = 1, nightTarget = 1, vw = 1, vh = 1, running = false, last = 0, drag = null;

  function show(i) {
    const p = PROJECTS[i];
    solid = !!p.height;
    cells = p.blocks.flatMap((b) => Array.from({ length: b.floors }, (_, f) => ({ ...b, f }))).sort((a, b) => a.f - b.f);
    for (const t of spots) t.free = p.blocks.every((b) => Math.abs(t.x - b.x) > b.w / 2 + 0.42 || Math.abs(t.z - b.z) > b.d / 2 + 0.42);
    height = Math.max(...p.blocks.map((b) => b.floors)) * F;
    spread = Math.max(...p.blocks.map((b) => Math.hypot(b.x, b.z) + b.w / 2));
    const a = [];
    for (const c of cells) {
      const x0 = c.x - c.w / 2, x1 = c.x + c.w / 2, z0 = c.z - c.d / 2, z1 = c.z + c.d / 2, y = c.f * F, y1 = y + F;
      for (const h of c.f === c.floors - 1 ? [y, y1] : [y]) a.push(x0, h, z0, x1, h, z0, x1, h, z0, x1, h, z1, x1, h, z1, x0, h, z1, x0, h, z1, x0, h, z0);
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) a.push(x, y, z, x, y1, z);
    }
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    count = a.length / 3;
    age = still ? 9 : 0;
    dirty = true;
    if (still) draw(performance.now());
  }

  function draw(now) {
    const t = now / 1000, dt = Math.min(0.05, t - last);
    last = t;
    age += dt;
    night = still ? nightTarget : lerp(night, nightTarget, 1 - Math.exp(-dt * 3.5));
    const L = THEMES.light, K = THEMES.dark;
    for (const [mat, key] of [[plate.material, 'plate'], [slabMat, 'slab'], [glassMat, 'glass'], [lineMat, 'line'], [ringMat, 'line'], [leafMat, 'leaf']])
      mat.color.copy(cA.set(L[key])).lerp(cB.set(K[key]), night);
    sun.intensity = lerp(L.sun, K.sun, night);
    sky.intensity = lerp(L.sky, K.sky, night);

    lines.geometry.setDrawRange(0, Math.floor((smoothstep(age, 0, 0.9) * count) / 2) * 2);
    lineMat.opacity = solid ? 1 - smoothstep(age, 1.3, 2.4) * 0.75 : 1;
    if (dirty) {
      const top = Math.max(...cells.map((c) => c.f)) + 1;
      slabs.count = bodies.count = solid ? cells.length : 0;
      if (solid) cells.forEach((c, i) => {
        const k = smoothstep(clamp((age - 0.6 - (c.f / top) * 1.1) / 0.45, 0, 1), 0, 1) || 0.0001;
        bodies.setMatrixAt(i, m.compose(v.set(c.x, (c.f + k / 2) * F, c.z), q, s.set((c.w - 0.12) * k, F * k, (c.d - 0.12) * k)));
        slabs.setMatrixAt(i, m.compose(v.set(c.x, (c.f + 1) * F - 0.03, c.z), q, s.set(c.w * k, 0.06 * k, c.d * k)));
      });
      spots.forEach((t, i) => {
        const k = t.free ? smoothstep(age - 0.3 - (i % 10) * 0.08, 0, 0.7) * t.h || 0.0001 : 0.0001;
        trees.setMatrixAt(i, m.compose(v.set(t.x, k * 0.45, t.z), q.setFromAxisAngle(up, t.turn), s.setScalar(k)));
      });
      q.identity();
      slabs.instanceMatrix.needsUpdate = bodies.instanceMatrix.needsUpdate = trees.instanceMatrix.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      dirty = age < 3;
    }

    const e = still ? 1 : 1 - Math.exp(-dt * 3);
    viewH = lerp(viewH, height, e);
    viewS = lerp(viewS, spread, e);
    if (drag === null) { spin += dt * 0.08 * (still ? 0 : 1) + spinV; spinV *= 0.93; }
    const size = Math.max(viewH + 6, 11.5, (19 * vh) / vw) + viewS * 0.2, dist = size / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const ty = viewH * 0.46 - 0.7, tilt = 0.36;
    camera.position.set(Math.sin(spin) * Math.cos(tilt) * dist, ty + Math.sin(tilt) * dist, Math.cos(spin) * Math.cos(tilt) * dist);
    camera.lookAt(0, ty, 0);
    renderer.render(scene, camera);
  }
  const loop = (now) => { if (running) { requestAnimationFrame(loop); pace(now); draw(now); } };

  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (drag === null) return;
    spinV = -(e.clientX - drag) * 0.007;
    spin += spinV;
    drag = e.clientX;
    if (still) draw(performance.now());
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });

  const api = {
    show,
    setTheme(dark, instant) { nightTarget = dark ? 1 : 0; if (instant) night = nightTarget; if (still && cells.length) draw(performance.now()); },
    resize() {
      vw = canvas.clientWidth; vh = canvas.clientHeight;
      renderer.setSize(vw, vh, false);
      camera.aspect = vw / vh;
      camera.updateProjectionMatrix();
      if (still && cells.length) draw(performance.now());
    },
    run(on) { if (on !== running && !still) { running = on; if (on) { last = performance.now() / 1000; requestAnimationFrame(loop); } } },
  };
  const pace = createPace(renderer, api.resize);
  return api;
}
