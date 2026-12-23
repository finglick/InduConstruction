// Two ribbons of light follow the pointer, blue with red woven through it, and shed a few welding sparks.
const NODES = 28, GLOW = 64;

function glow(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = GLOW;
  const g = c.getContext('2d'), r = g.createRadialGradient(GLOW / 2, GLOW / 2, 0, GLOW / 2, GLOW / 2, GLOW / 2);
  for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(${rgb},${(1 - i / 8) ** 2.4})`);
  g.fillStyle = r;
  g.fillRect(0, 0, GLOW, GLOW);
  return c;
}

export function createTrail(canvas) {
  const g = canvas.getContext('2d'), blue = glow('70,130,255'), ember = glow('255,70,40');
  const chain = Array.from({ length: NODES }, () => ({ x: 0, y: 0 })), weave = chain.map(() => ({ x: 0, y: 0 })), sparks = [];
  let ratio = 1, tx = 0, ty = 0, last = 0, on = false, started = false, dirty = null;

  function resize() {
    ratio = Math.min(devicePixelRatio, 2);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    dirty = null;
  }

  // One closed shape through the midpoints, so there are no corners and no overlapping joints
  function ribbon(line, width, fill) {
    const left = [], right = [];
    for (let i = 0; i < NODES; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(NODES - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const w = (width * Math.sin(Math.PI * Math.min(1, 0.12 + (i / (NODES - 1)) * 0.88) ** 0.6)) / 2;
      left.push([line[i].x - (dy / len) * w, line[i].y + (dx / len) * w]);
      right.unshift([line[i].x + (dy / len) * w, line[i].y - (dx / len) * w]);
    }
    const ring = [...left, ...right], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    g.beginPath();
    g.moveTo(...mid(ring[ring.length - 1], ring[0]));
    ring.forEach((p, i) => g.quadraticCurveTo(...p, ...mid(p, ring[(i + 1) % ring.length])));
    g.fillStyle = fill;
    g.fill();
  }

  function paint(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let length = 0, x = tx, y = ty;
    chain.forEach((n, i) => {
      const k = 1 - Math.exp(-dt * (i ? 62 : 34));
      n.x += (x - n.x) * k;
      n.y += (y - n.y) * k;
      if (i) length += Math.hypot(n.x - x, n.y - y);
      ({ x, y } = n);
    });
    if (dirty) g.clearRect(...dirty);
    dirty = null;

    const dark = document.documentElement.dataset.theme === 'dark', power = Math.min(1, Math.max(0, (length - 6) / 150));
    const xs = [], ys = [];
    g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    if (power > 0) {
      chain.forEach((n, i) => {
        const a = chain[Math.max(0, i - 1)], b = chain[Math.min(NODES - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        const off = Math.sin(i * 0.42 - now * 0.006) * 9 * power * Math.sin((Math.PI * i) / (NODES - 1));
        weave[i].x = n.x - (dy / len) * off;
        weave[i].y = n.y + (dx / len) * off;
        xs.push(n.x); ys.push(n.y);
      });
      const beads = Math.min(70, Math.ceil(length / 9));
      for (let i = 0; i < beads; i++) {
        const f = (i / beads) * (NODES - 1), a = chain[Math.floor(f)], b = chain[Math.ceil(f)], t = f % 1, fade = 1 - i / beads, size = 30 + 64 * fade * power;
        g.globalAlpha = (dark ? 0.2 : 0.13) * fade * power;
        g.drawImage(blue, a.x + (b.x - a.x) * t - size / 2, a.y + (b.y - a.y) * t - size / 2, size, size);
      }
      g.globalAlpha = power;
      ribbon(chain, 9 * power, dark ? 'rgba(70,130,255,.55)' : 'rgba(60,108,216,.5)');
      ribbon(weave, 3.4 * power, dark ? 'rgba(255,58,40,.9)' : 'rgba(204,0,0,.85)');
      ribbon(chain, 3 * power, dark ? 'rgba(225,238,255,.95)' : 'rgba(0,36,132,.85)');
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt * 1.7;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.vy += 420 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const size = 4 + 9 * s.life;
      g.globalAlpha = s.life;
      g.drawImage(ember, s.x - size / 2, s.y - size / 2, size, size);
      xs.push(s.x); ys.push(s.y);
    }
    g.globalAlpha = 1;
    if (xs.length) { // next frame wipes only the part that was painted
      const l = Math.min(...xs) - 60, t = Math.min(...ys) - 60;
      dirty = [l, t, Math.max(...xs) + 60 - l, Math.max(...ys) + 60 - t];
    }
    on = length > 1 || sparks.length > 0;
    if (on) requestAnimationFrame(paint);
  }

  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => {
    const far = Math.hypot(e.clientX - tx, e.clientY - ty);
    tx = e.clientX; ty = e.clientY;
    if (!started) { started = true; chain.forEach((n) => { n.x = tx; n.y = ty; }); return; }
    if (far > 14 && sparks.length < 36 && Math.random() < 0.4) sparks.push({ x: tx, y: ty, vx: (Math.random() - 0.5) * 170, vy: -Math.random() * 130, life: 0.6 + Math.random() * 0.4 });
    if (!on) { on = true; last = performance.now(); requestAnimationFrame(paint); }
  }, { passive: true });
  resize();
}
