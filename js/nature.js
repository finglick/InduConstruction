// Natural surroundings for the tower: sky, sea, hills, gardens, trees, traffic and light trails.
import * as THREE from '../vendor/three.module.min.js';

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`;

const SHORE = -30; // the bay starts here and runs to the horizon
const SUN = new THREE.Vector3(0.5, 0.2, -1).normalize();

export function createNature(scene, { small, pal }) {
  const time = { value: 0 }, night = { value: 1 }, fade = { value: 0 };
  const shared = { uTime: time, uNight: night, uFade: fade, uTop: { value: pal.skyTop }, uLow: { value: pal.bg }, uSun: { value: SUN } };
  const all = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---- Sky with drifting cloud, a low sun by day and stars by night
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.BackSide, depthWrite: false, depthTest: false, // opaque pass, so it sits behind everything
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uNight, uFade; uniform vec3 uTop, uLow, uSun; varying vec3 vD; ${NOISE}
      void main() {
        vec3 d = normalize(vD); float h = max(d.y, 0.);
        vec3 col = mix(uLow, uTop, pow(clamp(h * 2.4, 0., 1.), .65));
        float s = max(dot(d, uSun), 0.);
        col += mix(vec3(1., .72, .42), vec3(.5, .2, .12), uNight) * (pow(s, 14.) * mix(.22, .1, uNight) + pow(s, 500.) * 1.2 * (1. - uNight)) ;
        col += mix(vec3(.05, .02, .0), vec3(.03, .011, .012), uNight) * exp(-h * 9.);
        float cl = smoothstep(.46, .8, fbm(d.xz / (d.y + .14) * 1.5 + uTime * .012)) * smoothstep(.015, .16, h);
        col = mix(col, mix(vec3(1.), vec3(.05, .09, .2), uNight), cl * mix(.85, .6, uNight));
        vec2 g = d.xy / max(-d.z, .2) * 90.; float st = hash(floor(g));
        col += uNight * step(.988, st) * (1. - cl) * smoothstep(.12, .3, h) * smoothstep(.45, .1, length(fract(g) - .5)) * (.5 + .5 * sin(uTime * 2. + st * 900.));
        gl_FragColor = vec4(col, uFade);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= uFade;
      }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---- The bay
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 150), new THREE.ShaderMaterial({
    uniforms: { ...shared, uFogA: { value: 1 }, uFogB: { value: 2 }, uSea: { value: pal.sea } }, transparent: true,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uNight, uFade, uFogA, uFogB; uniform vec3 uTop, uLow, uSun, uSea; varying vec3 vW; ${NOISE}
      void main() {
        vec2 p = vW.xz * vec2(.55, 1.1);
        float a = noise(p + uTime * vec2(.35, .5)), b = noise(p * 2.3 - uTime * vec2(.5, .3));
        vec3 n = normalize(vec3((a - .5) * .34, 1., (b - .5) * .34)), e = normalize(cameraPosition - vW);
        vec3 r = reflect(-e, n); float f = .25 + .6 * pow(1. - max(dot(n, e), 0.), 3.);
        vec3 col = mix(uSea, mix(uLow, uTop, clamp(r.y * 2., 0., 1.)), f);
        float g = pow(max(dot(r, uSun), 0.), 60.);
        col += mix(vec3(1., .86, .6), vec3(.9, .45, .25), uNight) * g * mix(1.3, .7, uNight);
        col += (1. - smoothstep(.0, .9, abs(vW.z - (${SHORE.toFixed(1)}) + .5 + a * .7))) * .28 * mix(1., .35, uNight); // surf
        col = mix(col, uLow, smoothstep(uFogA, uFogB, length(cameraPosition - vW)));
        gl_FragColor = vec4(col, uFade);
        #include <colorspace_fragment>
      }`,
  }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.04, SHORE - 75);
  all.add(sea);

  // ---- Hills across the water
  const hillMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const hillGeo = new THREE.IcosahedronGeometry(1, 3);
  roughen(hillGeo, 0.12);
  const hills = new THREE.InstancedMesh(hillGeo, hillMat, 9);
  for (let i = 0; i < 9; i++) hills.setMatrixAt(i, m.compose(v.set(-88 + i * 22 + rnd(-6, 6), -1.5, -78 - rnd(0, 14)), q.setFromAxisAngle(up, i), s.set(rnd(13, 22), rnd(3.5, 8.5), 9)));
  hills.frustumCulled = false;
  all.add(hills);

  // ---- Trees: round canopies in the streets and garden, palms by the water
  const spots = [];
  const total = small ? 230 : 560;
  while (spots.length < total) {
    const near = spots.length < total * 0.2;
    let x, z;
    if (near) {
      const a = Math.random() * 6.283, r = rnd(4.6, 10.4);
      x = Math.cos(a) * r; z = Math.sin(a) * r;
      if (Math.abs(x) < 4.4 && z > 0) continue; // keep the approach to the tower open
    } else {
      const lane = Math.round(rnd(-14, 14)) * 3 + 1.5, side = (Math.random() < 0.5 ? -1 : 1) * 0.52, along = rnd(SHORE + 1, 34);
      [x, z] = Math.random() < 0.5 ? [lane + side, along] : [along * 1.3, Math.max(SHORE + 1, lane * 0.72 + side)];
      if (Math.hypot(x, z) < 11) continue;
    }
    spots.push({ x, z, palm: z < SHORE + 5 || (near && Math.random() < 0.22), h: near ? rnd(0.6, 1) : rnd(0.7, 1.35) });
  }
  const leaf = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, side: THREE.DoubleSide }), bark = new THREE.MeshStandardMaterial({ roughness: 1 });
  const crownGeo = crownGeometry();
  const round = spots.filter((t) => !t.palm), palms = spots.filter((t) => t.palm);
  const crowns = new THREE.InstancedMesh(crownGeo, leaf, round.length * 3);
  const fronds = new THREE.InstancedMesh(palmGeometry(), leaf, palms.length);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.055, 1, 6), bark, spots.length);
  spots.forEach((t, i) => trunks.setMatrixAt(i, m.compose(v.set(t.x, t.h * (t.palm ? 0.75 : 0.35) - 0.08, t.z), q.identity(), s.set(1, t.h * (t.palm ? 1.5 : 0.7), 1))));
  round.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const w = t.h * rnd(0.6, 0.95) * (k ? 0.72 : 1);
      crowns.setMatrixAt(i * 3 + k, m.compose(v.set(t.x + (k ? rnd(-0.28, 0.28) : 0), t.h * (0.85 + (k ? rnd(-0.12, 0.3) : 0)), t.z + (k ? rnd(-0.28, 0.28) : 0)), q.setFromAxisAngle(up, Math.random() * 6), s.set(w, w * 0.85, w)));
      crowns.setColorAt(i * 3 + k, c.setHSL(rnd(0.24, 0.35), rnd(0.35, 0.5), rnd(0.55, 0.85)));
    }
  });
  palms.forEach((t, i) => {
    fronds.setMatrixAt(i, m.compose(v.set(t.x, t.h * 1.5 - 0.08, t.z), q.setFromAxisAngle(up, Math.random() * 6), s.setScalar(t.h * 0.8)));
    fronds.setColorAt(i, c.setHSL(rnd(0.24, 0.3), 0.45, rnd(0.6, 0.85)));
  });
  for (const t of [crowns, fronds, trunks]) { t.frustumCulled = false; t.castShadow = t.receiveShadow = !small; all.add(t); }

  // ---- Traffic: headlights one way, tail lights the other, drawn as streaks
  const CARS = small ? 120 : 320;
  const carGeo = new THREE.PlaneGeometry(1, 1);
  carGeo.rotateX(-Math.PI / 2);
  const lane = new Float32Array(CARS * 4), kind = new Float32Array(CARS);
  for (let i = 0; i < CARS; i++) {
    const dir = Math.random() < 0.5 ? 1 : -1, across = Math.random() < 0.5 ? 1 : 0;
    let at = Math.round(rnd(-9, 9)) * 3 + 1.5;
    if (across && at < SHORE + 2) at = -at;
    lane.set([across, at + dir * 0.14, Math.random(), dir * rnd(2.2, 5)], i * 4);
    kind[i] = dir;
  }
  carGeo.setAttribute('aLane', new THREE.InstancedBufferAttribute(lane, 4));
  carGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1));
  const traffic = new THREE.InstancedMesh(carGeo, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aLane; attribute float aKind; uniform float uTime; varying vec2 vU; varying float vK, vR;
      void main() {
        vU = vec2(aLane.w > 0. ? uv.x : 1. - uv.x, uv.y); vK = aKind;
        float lo = aLane.x > .5 ? -58. : -28., span = aLane.x > .5 ? 116. : 66.;
        float t = lo + mod(aLane.z * span + uTime * aLane.w, span) + position.x * 3.6;
        vec3 w = aLane.x > .5 ? vec3(t, .06, aLane.y + position.z * .42) : vec3(aLane.y + position.z * .42, .06, t);
        vR = length(w.xz);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: `uniform float uNight, uFade; varying vec2 vU; varying float vK, vR;
      void main() {
        float a = pow(vU.x, 1.5) * smoothstep(1., .93, vU.x) * smoothstep(.5, .1, abs(vU.y - .5)) * smoothstep(8.6, 10.5, vR);
        vec3 col = vK > 0. ? vec3(1., .86, .62) : vec3(1., .07, .03);
        gl_FragColor = vec4(col * 3., a * uFade * uNight);
        #include <colorspace_fragment>
      }`,
  }), CARS);
  for (let i = 0; i < CARS; i++) traffic.setMatrixAt(i, m.identity());
  traffic.frustumCulled = false;
  all.add(traffic);

  // ---- Birds, by day
  const BIRDS = 16, birds = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x24427f, transparent: true, fog: false }));
  const wing = new Float32Array(BIRDS * 12), flock = Array.from({ length: BIRDS }, (_, i) => ({ a: rnd(-0.5, 0.5) + i * 0.03, r: rnd(13, 19), y: rnd(11, 17), f: rnd(5, 8) }));
  birds.geometry.setAttribute('position', new THREE.BufferAttribute(wing, 3));
  birds.frustumCulled = false;
  all.add(birds);

  scene.add(all);

  return {
    group: all,
    update({ t, land, n, camera, fog }) {
      time.value = t; night.value = n; fade.value = land;
      sky.visible = all.visible = land > 0.002;
      sky.position.copy(camera.position);
      sea.material.uniforms.uFogA.value = fog.near;
      sea.material.uniforms.uFogB.value = fog.far;
      hillMat.color.copy(pal.hill); leaf.color.copy(pal.leaf); bark.color.copy(pal.bark);
      const grow = Math.max(0.001, land);
      crowns.scale.y = fronds.scale.y = trunks.scale.y = hills.scale.y = grow;
      birds.visible = n < 0.6;
      birds.material.opacity = land * (1 - n) * 0.8;
      if (birds.visible) flock.forEach((b, i) => {
        const a = b.a - t * 0.07, x = Math.sin(a) * b.r, z = -Math.cos(a) * b.r + 6, w = 0.32, lift = Math.sin(t * b.f + i) * 0.16, y = b.y + Math.sin(t * 0.5 + i) * 0.4;
        wing.set([x, y, z, x - w, y + lift, z + 0.08, x, y, z, x + w, y + lift, z + 0.08], i * 12);
      });
      birds.geometry.attributes.position.needsUpdate = true;
    },
  };
}

// Ribbons of light that climb around the mark and the tower
export function createTrails(scene, { small }) {
  const group = new THREE.Group(), mats = [];
  [[0x4f8dff, 0], [0xff2a1a, 2.1], [0x9cc4ff, 4.2]].forEach(([color, start], i) => {
    const pts = [];
    for (let k = 0; k <= 120; k++) { const u = k / 120, a = start + u * Math.PI * 5; pts.push(new THREE.Vector3(Math.cos(a) * 1.18, u, Math.sin(a) * 1.18)); }
    const mat = new THREE.ShaderMaterial({
      uniforms: { uHead: { value: 0 }, uColor: { value: new THREE.Color(color) }, uAlpha: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uHead, uAlpha; uniform vec3 uColor; varying vec2 vU;
        void main() {
          float d = uHead - vU.x, a = step(0., d) * pow(max(0., 1. - d / .34), 2.4) * smoothstep(0., .08, vU.x) * smoothstep(1., .92, vU.x);
          gl_FragColor = vec4(mix(uColor, vec3(1.), pow(a, 6.) * .8), a * uAlpha);
          #include <colorspace_fragment>
        }`,
    });
    // Two shells: a bright thread and a soft glow around it
    for (const [r, k] of [[0.004, 1], [0.018, 0.25]]) {
      const shell = k === 1 ? mat : mat.clone();
      shell.userData = { k, i };
      mats.push(shell);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), small ? 180 : 320, r, 5), shell);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  });
  scene.add(group);
  return {
    update({ t, alpha, night, x, height, base }) {
      group.visible = alpha > 0.01;
      group.scale.set(x, height, x * 0.8);
      group.position.y = base;
      for (const mat of mats) {
        mat.blending = night > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending;
        mat.uniforms.uHead.value = ((t * 0.16 + mat.userData.i * 0.37) % 1) * 1.34;
        mat.uniforms.uAlpha.value = alpha * mat.userData.k;
      }
    },
  };
}

export function crownGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  roughen(geo, 0.16);
  return geo;
}

function roughen(geo, amount) {
  // Move shared corners together so the surface stays closed
  const p = geo.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((n) => n.toFixed(3)).join();
    if (!seen.has(key)) seen.set(key, 1 + (Math.random() - 0.5) * 2 * amount);
    const k = seen.get(key);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
}

function palmGeometry() {
  const pos = [];
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * 6.283, ca = Math.cos(a), sa = Math.sin(a);
    let px = 0, py = 0;
    for (let k = 1; k <= 4; k++) {
      const x = k * 0.2, y = 0.16 * Math.sin((k / 4) * 2.6) - (k / 4) ** 2 * 0.24, w0 = 0.075 * Math.sin(((k - 1) / 4) * 2.7 + 0.35), w1 = k === 4 ? 0 : 0.075 * Math.sin((k / 4) * 2.7 + 0.35);
      const P = (X, Y, Z) => [X * ca - Z * sa, Y, X * sa + Z * ca];
      pos.push(...P(px, py, -w0), ...P(x, y, -w1), ...P(px, py, w0), ...P(px, py, w0), ...P(x, y, -w1), ...P(x, y, w1));
      px = x; py = y;
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
