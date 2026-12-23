// The hero scene: particles gather into the Indu mark, then the mark becomes a tower as you scroll.
import * as THREE from '../vendor/three.module.min.js';
import { createNature, createTrails } from './nature.js';
import { createPace } from './pace.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const step = (a, b, x) => smoothstep(x, a, b);

// Proportions measured from the logo. It is drawn from below, turned 35 degrees and tilted 28.
const W = 4.64, D = 2.61, H = 5.32, T = 0.14;
const LOGO_TURN = -0.613, LOGO_TILT = -0.487;

const FLOORS = 35; // ground + 34, the listed height of Kingston Tower
const FLOOR_H = 0.42;
const TOP = FLOORS * FLOOR_H;

const PANELS = [
  // colour, then [x, y, z, width, height, depth] in the mark and in the tower
  { color: 0x3c6cd8, mark: [-W / 2, H / 2, 0, T, H - 0.1, D], tower: [-W / 2 - 0.22, TOP / 2, 0, 0.2, TOP, D + 0.5] },
  { color: 0x5b90e8, mark: [0.04, H, 0, W - 0.2, T, D], tower: [0, TOP + 0.14, 0, W + 0.7, 0.24, D + 0.56] },
  { color: 0x1d4fbe, mark: [W / 2, H - 0.86, 0, T, 1.56, D], tower: [W / 2 + 0.22, TOP - 2.4, 0, 0.2, 4.8, D + 0.5] },
  { color: 0x5b90e8, mark: [0.04, 0, 0, W - 0.1, T, D], tower: [0, 0.06, 0, W + 0.7, 0.24, D + 0.56] },
  { color: 0x1d4fbe, mark: [W / 2, 0.82, 0, T, 1.5, D], tower: [W / 2 + 0.22, 2.1, 0, 0.2, 4.2, D + 0.5] },
  { color: 0xcc0000, mark: [-W / 2, H + 0.93, 0, T, 1.72, D], tower: [-W / 2 - 0.22, TOP + 1.65, 0, 0.2, 2.8, D + 0.5] },
];
const RED = 5;

const THEMES = {
  light: { bg: 0xcfe2f7, skyTop: 0x2f7ad9, sea: 0x1f6f9e, hill: 0x6f9a7c, leaf: 0x6f9d45, bark: 0x7a5f48, lawn: 0x8fb45f, road: 0x8d97a8, ground: 0xd9dde3, city: 0xffffff, slab: 0xc4cfe2, line: 0x3c6cd8, glass: 0x7fa6ea, dust: 0x3c6cd8, sun: 2.1, sky: 1.75, env: 1.0, glow: 0 },
  dark: { bg: 0x14284f, skyTop: 0x030b20, sea: 0x04122e, hill: 0x0c2142, leaf: 0x1d4a40, bark: 0x1a2744, lawn: 0x123a3a, road: 0x0a1630, ground: 0x142b55, city: 0x31476f, slab: 0x9fb4d8, line: 0x7fa8f5, glass: 0x1b3f8c, dust: 0x8fb4ff, sun: 1.5, sky: 1.5, env: 0.55, glow: 1 },
};

export function createTower(canvas, { small, still }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.shadowMap.enabled = !small;
  renderer.shadowMap.autoUpdate = false; // redrawn only while the building changes
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(12, 1, 1, 400);
  scene.fog = new THREE.Fog(0xffffff, 1, 100);

  // Theme palette, blended so the switch reads as day turning to night
  const pal = {};
  for (const k in THEMES.dark) pal[k] = k === 'sun' || k === 'sky' || k === 'env' || k === 'glow' ? 0 : new THREE.Color();
  const cA = new THREE.Color(), cB = new THREE.Color();
  let night = 1, nightTarget = 1;
  function blendPalette() {
    for (const k in pal) {
      if (pal[k].isColor) pal[k].copy(cA.set(THEMES.light[k])).lerp(cB.set(THEMES.dark[k]), night);
      else pal[k] = lerp(THEMES.light[k], THEMES.dark[k], night);
    }
  }

  const sky = new THREE.HemisphereLight(0xffffff, 0x9db4de, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(-16, 30, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 20, bottom: -10, near: 5, far: 80 });
  sun.shadow.bias = -0.001;
  scene.add(sky, sun);

  // ---- The mark's six panels
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const unitEdges = new THREE.EdgesGeometry(unit);
  const panels = PANELS.map((p) => {
    const mesh = new THREE.Mesh(unit, new THREE.MeshStandardMaterial({
      color: p.color, emissive: p.color, emissiveIntensity: 0.42, roughness: 0.45, metalness: 0.1, transparent: true,
    }));
    mesh.castShadow = true;
    const edges = new THREE.LineSegments(unitEdges, new THREE.LineBasicMaterial({ transparent: true }));
    mesh.add(edges);
    scene.add(mesh);
    return { ...p, mesh, edges };
  });
  // The logo bevels the bar and the red block, so those two get its facets
  const bevels = [
    addBevel(panels[0].mesh, 0.2, [0x4b83e4, 0x3c77de, 0x0a379a, 0x1a4bb6]),
    addBevel(panels[RED].mesh, 0.44, [0xd40000, 0xbb0008, 0x7c0003, 0xa30004]),
  ];

  // ---- Blueprint: slab outlines and columns, drawn from the ground up
  const cols = [];
  for (const x of [-1, -0.33, 0.33, 1]) for (const z of [-1, 1]) cols.push([x * (W / 2 - 0.18), z * (D / 2 - 0.18)]);
  const pts = [];
  for (let f = 0; f < FLOORS; f++) {
    const y = f * FLOOR_H, x = W / 2, z = D / 2;
    pts.push(-x, y, z, x, y, z, x, y, z, x, y, -z, x, y, -z, -x, y, -z, -x, y, -z, -x, y, z);
    for (const [cx, cz] of cols) pts.push(cx, y, cz, cx, y + FLOOR_H, cz);
  }
  const blueprint = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
    new THREE.LineBasicMaterial({ transparent: true }));
  blueprint.scale.set(1.006, 1, 1.01); // just clear of the slab edges
  scene.add(blueprint);

  // ---- Structure
  const concrete = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(W, 0.07, D), concrete, FLOORS);
  const columns = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, FLOOR_H, 0.13), concrete, FLOORS * cols.length);
  slabs.castShadow = columns.castShadow = true;
  slabs.frustumCulled = columns.frustumCulled = false;
  scene.add(slabs, columns);

  // ---- Glass, one instance per window so each can lock in and light up by itself
  const wins = [];
  const BAYS = 9, SIDE = 5;
  for (let f = 0; f < FLOORS; f++) {
    for (let b = 0; b < BAYS; b++) for (const s of [1, -1])
      wins.push({ f, x: ((b + 0.5) / BAYS - 0.5) * W, z: (s * D) / 2, nx: 0, nz: s, w: W / BAYS, turn: 0 });
    for (let b = 0; b < SIDE; b++)
      wins.push({ f, x: W / 2, z: ((b + 0.5) / SIDE - 0.5) * D, nx: 1, nz: 0, w: D / SIDE, turn: Math.PI / 2 });
  }
  const glassGeo = new THREE.BoxGeometry(0.94, FLOOR_H - 0.09, 0.03);
  glassGeo.setAttribute('aFloor', new THREE.InstancedBufferAttribute(new Float32Array(wins.map((w) => w.f)), 1));
  glassGeo.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(wins.map(() => (Math.random() < 0.5 ? 0.35 + Math.random() * 0.65 : 0.03))), 1));
  glassGeo.setAttribute('aTone', new THREE.InstancedBufferAttribute(new Float32Array(wins.map(() => Math.random())), 1));
  const glassU = { uDay: { value: 0 }, uGlow: { value: 0 }, uLitTo: { value: 0 }, uHover: { value: -9 } };
  const glassMat = new THREE.MeshStandardMaterial({ metalness: 0.75, roughness: 0.16, envMap: skyReflection(renderer) });
  glassMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, glassU);
    s.vertexShader = 'attribute float aFloor, aLit, aTone; varying float vFloor, vLit, vTone; varying vec3 vAt;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloor = aFloor; vLit = aLit; vTone = aTone; vAt = (instanceMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = 'uniform float uGlow, uLitTo, uHover, uDay; varying float vFloor, vLit, vTone; varying vec3 vAt;\n' +
      s.fragmentShader.replace('#include <color_fragment>', `
        // By day each pane catches the sky a little differently, with cloud across the whole face
        float bank = sin(vAt.y * .62 + vAt.x * .9 + sin(vAt.x * 1.7 - vAt.z + vAt.y * .23) * 1.5) * .5 + .5;
        vec3 pane = mix(vec3(.16, .3, .5), vec3(.5, .7, .92), clamp(vAt.y / ${TOP.toFixed(1)} * .7 + (vTone - .5) * .5, 0., 1.));
        pane = mix(pane, vec3(.95, .98, 1.), smoothstep(.55, 1., bank) * .75);
        diffuseColor.rgb = mix(diffuseColor.rgb, pane, uDay);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vec3(vTone - .5, fract(vTone * 17.) - .5, 0.) * .09);`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vec3(1.0, .82, .56) * vLit * uGlow * step(vFloor, uLitTo);
        totalEmissiveRadiance += vec3(.1, .32, 1.0) * (1.0 - smoothstep(.3, .6, abs(vFloor - uHover)));`);
  };
  const glass = new THREE.InstancedMesh(glassGeo, glassMat, wins.length);
  glass.frustumCulled = false;
  scene.add(glass);

  // ---- The city around it
  const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 48), new THREE.MeshStandardMaterial({ roughness: 1, }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  const siteU = { uLawn: { value: pal.lawn }, uRoad: { value: pal.road } };
  ground.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, siteU);
    s.vertexShader = 'varying vec2 vXZ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = 'uniform vec3 uLawn, uRoad; varying vec2 vXZ;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      vec2 g = abs(mod(vXZ, 3.) - 1.5);
      float r = length(vXZ), street = 1. - smoothstep(.34, .38, min(g.x, g.y));
      float dash = (1. - smoothstep(.02, .06, fwidth(vXZ.x) + fwidth(vXZ.y))) * (1. - smoothstep(.012, .03, min(g.x, g.y))) * step(.5, fract((g.x < g.y ? vXZ.y : vXZ.x) * 1.6));
      vec3 town = mix(mix(diffuseColor.rgb, uLawn, .35), uRoad, street) + dash * street * .25;
      vec3 garden = mix(uLawn, diffuseColor.rgb, max(1. - smoothstep(4.1, 4.2, r), 1. - smoothstep(.55, .62, abs(vXZ.x))* 1.)); // paved court and approach
      diffuseColor.rgb = mix(garden, town, smoothstep(10.4, 10.6, r));`);
  };
  // Windows are painted by position, so every block gets storeys at the same scale
  const cityU = { uNightC: { value: 1 } };
  const cityMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  cityMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, cityU);
    s.vertexShader = 'varying vec3 vW, vNo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (instanceMatrix * vec4(position, 1.)).xyz; vNo = normal;');
    s.fragmentShader = `uniform float uNightC; varying vec3 vW, vNo;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n` +
      s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec2 cell = vec2(abs(vNo.x) > .5 ? vW.z : vW.x, vW.y) / vec2(.2, .24), f = abs(fract(cell) - .5);
        float side = 1. - step(.5, abs(vNo.y)), win = side * (1. - smoothstep(.26, .32, f.x)) * (1. - smoothstep(.24, .3, f.y));
        win *= 1. - smoothstep(.35, .9, max(fwidth(cell.x), fwidth(cell.y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .36, .52) * mix(1., .25, uNightC), win * .8);`)
      .replace('#include <emissivemap_fragment>', `
        float lit = step(.62, h21(floor(cell) + floor(vW.xz * 2.) * 0.));
        totalEmissiveRadiance += vec3(1., .74, .42) * win * lit * uNightC * .85;`);
  };
  const N = small ? 260 : 520;
  const city = new THREE.InstancedMesh(unit, cityMat, N);
  city.frustumCulled = false;
  city.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const lights = [];
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = 9 + Math.pow(Math.random(), 0.8) * 58;
    // Keep streets by snapping blocks to a grid
    const x = Math.round((Math.cos(a) * r) / 3) * 3, z = Math.round((Math.sin(a) * r) / 3) * 3;
    const near = Math.hypot(x, z) < 11.5 || z < -28; // garden and bay stay clear
    const h = near ? 0.001 : 0.5 + Math.pow(Math.random(), 3) * (r > 26 ? 9 : 1.6);
    const w = 1.5 + Math.random() * 0.9, d = 1.5 + Math.random() * 0.9;
    city.setMatrixAt(i, m.compose(v.set(x, h / 2, z), q.identity(), sc.set(near ? 0 : w, h, near ? 0 : d)));
    city.setColorAt(i, cA.setHSL(0.08 + Math.random() * 0.06, Math.random() * 0.25, 0.72 + Math.random() * 0.25));
    if (!near) for (let k = 0; k < 1; k++) {
      const s = Math.random() < 0.5;
      lights.push(x + (s ? (Math.random() - 0.5) * w : (w / 2 + 0.03) * Math.sign(Math.random() - 0.5)), Math.random() * h, z + (s ? (d / 2 + 0.03) * Math.sign(Math.random() - 0.5) : (Math.random() - 0.5) * d));
    }
  }
  const cityLights = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lights, 3)),
    new THREE.PointsMaterial({ color: 0xffdfae, size: 1.8, sizeAttenuation: false, transparent: true }));
  const surroundings = new THREE.Group();
  surroundings.add(ground, city, cityLights);
  scene.add(surroundings);
  const nature = createNature(scene, { small, pal });
  const trails = createTrails(scene, { small });

  // While the city fades in, it is drawn first and dimmed as one picture, so the film shows through evenly
  const CITY = 1;
  for (const root of [surroundings, ...nature.roots]) root.traverse((o) => o.layers.set(CITY));
  sky.layers.enable(CITY);
  sun.layers.enable(CITY);
  const dim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uKeep: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform float uKeep; void main() { gl_FragColor = vec4(0., 0., 0., uKeep); }',
  }));
  dim.frustumCulled = false;
  const dimScene = new THREE.Scene(), camera2d = new THREE.Camera();
  dimScene.add(dim);
  renderer.autoClear = false;

  // ---- Crane, sunk below ground so it climbs with the frame
  const craneMat = new THREE.LineBasicMaterial({ transparent: true });
  const crane = new THREE.Group(), jib = new THREE.Group();
  const mast = lattice(20, 0.3, craneMat);
  mast.rotation.z = -Math.PI / 2;
  const arm = lattice(7.5, 0.26, craneMat), back = lattice(2.4, 0.26, craneMat);
  back.rotation.y = Math.PI;
  const cable = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute([5.4, 0, 0, 5.4, -1.7, 0, 0, 1.4, 0, 6.5, 0.1, 0, 0, 1.4, 0, -2.2, 0.1, 0, 0, 0, 0, 0, 1.4, 0], 3)), craneMat);
  const load = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.6), concrete);
  load.position.set(5.4, -1.72, 0);
  jib.add(arm, back, cable, load);
  crane.add(mast, jib);
  crane.position.set(W / 2 + 1.0, 0, -D / 2 - 0.9);
  scene.add(crane);

  // ---- Particles: each one has a loose position and a place on the mark
  const COUNT = small ? 4200 : 11000;
  const loose = new Float32Array(COUNT * 3), home = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
  const areas = PANELS.map((p) => p.mark[3] * p.mark[4] + p.mark[4] * p.mark[5] + p.mark[3] * p.mark[5]);
  const total = areas.reduce((a, b) => a + b);
  for (let i = 0; i < COUNT; i++) {
    let pick = Math.random() * total, k = 0;
    while (pick > areas[k]) pick -= areas[k++];
    const [x, y, z, w, h, d] = PANELS[k].mark;
    home.set([x + (Math.random() - 0.5) * w, y + (Math.random() - 0.5) * h, z + (Math.random() - 0.5) * d], i * 3);
    const a = Math.random() * 6.283, r = 3 + Math.random() * 15;
    loose.set([Math.cos(a) * r, Math.random() * 22 - 5, Math.sin(a) * r], i * 3);
    seed[i] = k === RED ? 1 + Math.random() : Math.random(); // red block gathers last
  }
  const dustU = {
    uGather: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uMouse: { value: new THREE.Vector2(9, 9) },
    uAspect: { value: 1 }, uSize: { value: 1 }, uBlue: { value: new THREE.Color() }, uNight: { value: 1 },
  };
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(loose, 3));
  dustGeo.setAttribute('aHome', new THREE.BufferAttribute(home, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: dustU, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 aHome; attribute float aSeed;
      uniform float uGather, uTime, uFade, uAspect, uSize, uNight; uniform vec2 uMouse;
      varying float vA, vRed;
      void main() {
        vRed = step(1.0, aSeed);
        float s = fract(aSeed);
        float g = smoothstep(0.0, 1.0, clamp(uGather * 2.2 - s * .8 - vRed * .4, 0.0, 1.0));
        float free = step(.93, s);              // a few always stay loose as site dust
        g *= 1.0 - free;
        vec3 drift = vec3(sin(uTime * .3 + s * 40.), cos(uTime * .22 + s * 70.), sin(uTime * .26 + s * 90.)) * .5;
        vec3 p = mix(position + drift, aHome, g);
        p.xz += vec2(sin(g * 3.14 + s * 6.), cos(g * 3.14 + s * 6.)) * sin(g * 3.14) * 1.6;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        vec2 ndc = gl_Position.xy / gl_Position.w, away = (ndc - uMouse) * vec2(uAspect, 1.0);
        float dist = length(away), push = smoothstep(.26, 0.0, dist) * .13;
        gl_Position.xy += normalize(away + .0001) / vec2(uAspect, 1.0) * push * gl_Position.w;
        vA = mix(uFade, 1.0, max(free * mix(.3, .6, uNight), push * 5.0 * step(.001, uFade))) * mix(.75, 1.0, g);
        gl_PointSize = uSize * (1.6 + s * 1.8 + free * 2.4 * fract(s * 97.));
      }`,
    fragmentShader: `
      uniform vec3 uBlue; varying float vA, vRed;
      void main() {
        float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(mix(uBlue, vec3(.8, 0., 0.), vRed), vA * pow(smoothstep(.5, .05, d), 1.3));
        #include <colorspace_fragment>
      }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // ---- Welding sparks while the frame rises
  const SPARKS = 160, spark = [];
  const sparkPos = new Float32Array(SPARKS * 3).fill(-99);
  for (let i = 0; i < SPARKS; i++) spark.push({ life: 0, v: new THREE.Vector3() });
  const sparkGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xff3b1f, size: 3, sizeAttenuation: false, transparent: true, fog: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  let nextSpark = 0;

  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2020, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  scene.add(beacon);

  // ---- State
  let landed = -1, p = 0, target = 0, gather = still ? 1 : 0, builtFor = -1, vw = 1, vh = 1, running = false, last = 0;
  const mouse = new THREE.Vector2(), ease = new THREE.Vector2(), pointer = new THREE.Vector2(9, 9);
  const ray = new THREE.Raycaster(), hull = new THREE.Box3(new THREE.Vector3(-W / 2, 0, -D / 2), new THREE.Vector3(W / 2, TOP, D / 2));
  const tagAt = new THREE.Vector3();
  const api = { onTag: null, onLand: null };

  function build(p) {
    const drawn = step(0.17, 0.36, p), frame = clamp((p - 0.34) / 0.27, 0, 1), skin = clamp((p - 0.58) / 0.2, 0, 1);
    blueprint.geometry.setDrawRange(0, Math.floor((drawn * pts.length) / 3 / 2) * 2);
    const level = frame * (FLOORS + 2);
    let ci = 0;
    q.identity();
    for (let f = 0; f < FLOORS; f++) {
      const k = step(0, 1, clamp(level - f, 0, 1));
      slabs.setMatrixAt(f, m.compose(v.set(0, f * FLOOR_H + (1 - k) * 1.2, 0), q, sc.setScalar(k || 0.0001)));
      for (const [cx, cz] of cols) {
        const c = clamp(level - f - 0.4, 0, 1) || 0.0001;
        columns.setMatrixAt(ci++, m.compose(v.set(cx, (f + c / 2) * FLOOR_H, cz), q, sc.set(1, c, 1)));
      }
    }
    slabs.instanceMatrix.needsUpdate = columns.instanceMatrix.needsUpdate = true;
    slabs.visible = columns.visible = frame > 0;

    glass.visible = skin > 0;
    if (glass.visible) {
      const reach = skin * (FLOORS + 7);
      for (let i = 0; i < wins.length; i++) {
        const w = wins[i], k = step(0, 1, clamp((reach - w.f - ((i * 7) % 5) * 0.5) / 4, 0, 1)), out = (1 - k) * 2.2;
        q.setFromAxisAngle(v.set(0, 1, 0), w.turn + (1 - k) * 0.9);
        glass.setMatrixAt(i, m.compose(v.set(w.x + w.nx * out, (w.f + 0.55) * FLOOR_H + out * 0.3, w.z + w.nz * out), q, sc.set(k * w.w || 0.0001, k || 0.0001, 1)));
      }
      glass.instanceMatrix.needsUpdate = true;
    }
    api.level = Math.min(FLOORS - 1, Math.floor(level));
    api.framing = frame > 0.01 && frame < 0.97;
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    pace(now);
    render(now);
  }

  function render(now) {
    const t = now / 1000, dt = Math.min(0.05, t - last);
    last = t;
    p = still ? target : lerp(p, target, 1 - Math.exp(-dt * 7));
    if (Math.abs(p - target) < 0.0004) p = target;
    night = Math.abs(night - nightTarget) < 0.004 ? nightTarget : lerp(night, nightTarget, 1 - Math.exp(-dt * 3.5));
    gather = Math.min(1, gather + dt / 2.6);
    ease.lerp(mouse, 1 - Math.exp(-dt * 4));
    blendPalette();
    if (p !== builtFor || gather < 1) renderer.shadowMap.needsUpdate = true;
    if (p !== builtFor) { build(p); builtFor = p; }

    // Panels: solid mark, then outlines, then solid again as the finished building
    const open = step(0.02, 0.19, p), solidMark = step(0.72, 0.98, gather) * (1 - step(0.02, 0.13, p));
    panels.forEach((pn, i) => {
      const a = pn.mark, b = pn.tower;
      pn.mesh.position.set(lerp(a[0], b[0], open), lerp(a[1], b[1], open), lerp(a[2], b[2], open));
      pn.mesh.scale.set(lerp(a[3], b[3], open), lerp(a[4], b[4], open), lerp(a[5], b[5], open));
      const late = i === RED ? step(0.86, 0.93, p) : step(0.74 + i * 0.012, 0.83 + i * 0.012, p);
      if (i === RED) pn.mesh.position.y += (1 - step(0.8, 1, gather)) * 3 + (p > 0.5 ? (1 - late) * 3 : 0);
      const o = Math.max(solidMark, late);
      pn.mesh.material.opacity = o;
      pn.mesh.material.depthWrite = o > 0.5;
      pn.mesh.castShadow = o > 0.5;
      pn.edges.material.opacity = step(0.03, 0.1, p) * (1 - late) * (i === RED && p > 0.5 ? 0 : 0.9);
      pn.edges.material.color.copy(i === RED ? cA.set(0xe01818) : pal.line);
    });

    for (const b of bevels) { b.material.opacity = b.parent.material.opacity; b.visible = b.material.opacity > 0.01; }

    blueprint.material.color.copy(pal.line);
    blueprint.material.opacity = 0.75 * (1 - step(0.5, 0.66, p));
    blueprint.visible = p > 0.16 && p < 0.67;
    concrete.color.copy(pal.slab);
    glassMat.color.copy(pal.glass);
    glassMat.envMapIntensity = pal.env * 1.5;
    glassU.uDay.value = 1 - night;
    glassU.uGlow.value = pal.glow * 0.95;
    glassU.uLitTo.value = step(0.76, 0.95, p) * (FLOORS + 1) - 1;

    const land = step(0.115, 0.2, p), grow = 0.3 + 0.7 * land; // starts once the camera is above ground
    if (land !== landed) { landed = land; api.onLand?.(land); }
    surroundings.visible = land > 0;
    ground.material.color.copy(pal.ground);
    cityMat.color.copy(pal.city);
    cityU.uNightC.value = night;
    city.scale.y = cityLights.scale.y = grow;
    cityLights.material.opacity = pal.glow * 0.8;
    sky.intensity = pal.sky;
    sun.intensity = pal.sun;
    scene.fog.color.copy(pal.bg);

    // Crane
    const craneIn = step(0.3, 0.36, p) * (1 - step(0.66, 0.74, p));
    crane.visible = craneIn > 0.01;
    craneMat.color.copy(pal.line);
    craneMat.opacity = craneIn;
    load.scale.setScalar(craneIn || 0.001);
    const level = clamp((p - 0.34) / 0.27, 0, 1) * TOP;
    jib.position.y = level + 3.2;
    mast.position.y = level + 3.2;
    jib.rotation.y = 2.6 + Math.sin(t * 0.35) * 0.5 + p * 7;

    // Sparks
    for (let i = 0; i < SPARKS; i++) {
      const s = spark[i];
      if (s.life <= 0) continue;
      s.life -= dt; s.v.y -= 9 * dt;
      sparkPos[i * 3] += s.v.x * dt; sparkPos[i * 3 + 1] += s.v.y * dt; sparkPos[i * 3 + 2] += s.v.z * dt;
      if (s.life <= 0) sparkPos[i * 3 + 1] = -99;
    }
    if (api.framing && !still && Math.random() < dt * 9) {
      const [cx, cz] = cols[Math.floor(Math.random() * cols.length)];
      for (let n = 0; n < 14; n++) {
        const i = nextSpark++ % SPARKS;
        sparkPos.set([cx, level, cz], i * 3);
        spark[i].life = 0.35 + Math.random() * 0.5;
        spark[i].v.set((Math.random() - 0.5) * 3.4, Math.random() * 3.2, (Math.random() - 0.5) * 3.4);
      }
    }
    sparkGeo.attributes.position.needsUpdate = true;

    // Dust
    dustU.uTime.value = t;
    dustU.uGather.value = gather;
    dustU.uFade.value = (1 - step(0.9, 1, gather) * 0.85) * (1 - step(0.02, 0.1, p));
    dustU.uBlue.value.copy(pal.dust);
    dustU.uNight.value = night;
    dustU.uMouse.value.lerp(pointer, 1 - Math.exp(-dt * 10));

    // Beacon
    beacon.position.set(-W / 2 - 0.22, TOP + 3.2, 0);
    const on = step(0.92, 0.97, p) * (0.35 + 0.65 * night);
    beacon.material.opacity = on * (still ? 0.8 : 0.45 + 0.55 * Math.pow(Math.sin(t * 1.7) * 0.5 + 0.5, 2));
    beacon.scale.setScalar(3.2);

    // Camera: exactly the logo's own viewpoint first, then a walk around the site
    const walk = step(0.03, 0.2, p), climb = step(0.02, 0.115, p), sway = still ? 0 : 1;
    const turn = lerp(LOGO_TURN, -0.5, walk) + Math.sin(clamp((p - 0.2) / 0.62, 0, 1) * Math.PI) * 1.15
      + ease.x * 0.16 * sway + (1 - step(0, 1, gather)) * -1.6;
    const tilt = lerp(LOGO_TILT, lerp(0.19, 0.13, step(0.5, 0.9, p)), climb) - ease.y * 0.08 * sway;
    const fov = lerp(9, 26, walk), aspect = vw / vh;
    const view = lerp(Math.max(small ? 13.5 : 11.5, 8.4 / aspect), (aspect > 1 ? lerp(28, 26, step(0.6, 0.95, p)) : 34), walk);
    const dist = view / 2 / Math.tan((fov * Math.PI) / 360);
    const ty = lerp((H + 1.7) / 2, 9.4, walk);
    camera.fov = fov;
    camera.near = Math.max(1, dist - 60);
    camera.far = dist + 160;
    camera.position.set(Math.sin(turn) * Math.cos(tilt) * dist, ty + Math.sin(tilt) * dist, Math.cos(turn) * Math.cos(tilt) * dist);
    camera.position.y = lerp(camera.position.y, Math.max(0.6, camera.position.y), climb);
    camera.lookAt(0, ty, 0);
    const shiftX = aspect > 1 ? lerp(-0.25, -0.2, walk) : 0, shiftY = aspect > 1 ? 0 : 0.17;
    camera.setViewOffset(vw, vh, shiftX * vw, shiftY * vh, vw, vh);
    camera.updateProjectionMatrix();
    scene.fog.near = dist + 14;
    scene.fog.far = dist + 95;
    nature.update({ t, shown: land > 0, grow, n: night, camera, fog: scene.fog });
    trails.update({ t, night, alpha: Math.max(solidMark * step(0.9, 1, gather), step(0.8, 0.92, p)) * (still ? 0 : 1), x: lerp(3.6, 4.1, open), height: lerp(H + 2.4, TOP + 3, open), base: lerp(-0.7, 0, open) });

    // Floor tag: the floor being built, or the floor under the pointer
    let floor = -1;
    if (api.framing) floor = api.level;
    else if (p > 0.8 && pointer.x < 2) {
      ray.setFromCamera(pointer, camera);
      const hit = ray.ray.intersectBox(hull, tagAt);
      if (hit) floor = clamp(Math.floor(hit.y / FLOOR_H), 0, FLOORS - 1);
    }
    glassU.uHover.value = p > 0.8 ? floor : -9;
    if (floor >= 0) {
      camera.updateMatrixWorld();
      tagAt.set(W / 2 + 0.4, (floor + 0.5) * FLOOR_H, D / 2).project(camera);
      api.onTag?.(floor, ((tagAt.x + 1) / 2) * vw, ((1 - tagAt.y) / 2) * vh);
    } else api.onTag?.(-1);

    renderer.clear();
    if (land > 0 && land < 1) {
      camera.layers.set(CITY);
      renderer.render(scene, camera);
      dim.material.uniforms.uKeep.value = land;
      renderer.render(dimScene, camera2d);
      camera.layers.set(0);
      renderer.shadowMap.needsUpdate = true; // the next full picture needs shadows from both halves
    } else camera.layers.enableAll();
    renderer.render(scene, camera);
  }

  Object.assign(api, {
    setProgress(x) { target = x; },
    setTheme(dark, instant) { nightTarget = dark ? 1 : 0; if (instant) night = nightTarget; },
    setPointer(x, y) { pointer.set(x, y); mouse.set(x, y); },
    clearPointer() { pointer.set(9, 9); mouse.set(0, 0); },
    resize() {
      vw = canvas.clientWidth; vh = canvas.clientHeight;
      renderer.setSize(vw, vh, false);
      camera.aspect = vw / vh;
      dustU.uAspect.value = vw / vh;
      dustU.uSize.value = renderer.getPixelRatio();
    },
    run(on) {
      if (on === running) return;
      running = on;
      if (on) { last = performance.now() / 1000; requestAnimationFrame(frame); }
    },
    // Jump straight to a settled frame (reduced motion)
    settle() { gather = 1; p = target; last = performance.now() / 1000; render(performance.now()); },
  });
  const pace = createPace(renderer, api.resize);
  return api;
}

function lattice(len, w, mat) {
  const a = [], h = w / 2, n = Math.round(len / (w * 1.6));
  for (const [y, z] of [[h, h], [h, -h], [-h, h], [-h, -h]]) a.push(0, y, z, len, y, z);
  for (let i = 0; i < n; i++) {
    const x = (i / n) * len, x2 = ((i + 1) / n) * len;
    a.push(x, -h, h, x2, h, h, x, h, -h, x2, -h, -h, x, h, h, x2, h, -h, x, h, h, x, -h, h, x, h, -h, x, -h, -h);
  }
  return new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3)), mat);
}

// Four facets rising to a ridge on the panel's outer face: top, right, bottom, left
function addBevel(mesh, inset, colors) {
  const o = -0.52, x = -0.95, t = 0.5 - inset;
  const A = [o, 0.5, -0.5], B = [o, 0.5, 0.5], C = [o, -0.5, 0.5], E = [o, -0.5, -0.5], R1 = [x, t, 0], R2 = [x, -t, 0];
  const faces = [[A, B, R1], [B, C, R2, B, R2, R1], [C, E, R2], [E, A, R1, E, R1, R2]];
  const pos = [], col = [], c = new THREE.Color();
  faces.forEach((f, i) => f.forEach((v) => { pos.push(...v); col.push(...c.set(colors[i]).toArray()); }));
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const bevel = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, fog: false }));
  mesh.add(bevel);
  return bevel;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.12, 'rgba(255,255,255,.7)'); r.addColorStop(0.4, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// A painted sky for the glass to reflect
export function skyReflection(renderer) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 128);
  r.addColorStop(0, '#2c5cc4'); r.addColorStop(0.42, '#a9c6f7'); r.addColorStop(0.5, '#ffffff'); r.addColorStop(0.54, '#6f8fc8'); r.addColorStop(1, '#17356f');
  g.fillStyle = r; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(255,255,255,.8)';
  for (const [x, y, w] of [[20, 44, 50], [96, 36, 34], [150, 50, 70], [215, 40, 26]]) { g.beginPath(); g.ellipse(x, y, w / 2, 4, 0, 0, 7); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(tex).texture;
  pm.dispose(); tex.dispose();
  return env;
}
