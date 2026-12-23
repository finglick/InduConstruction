// The two flat drawings: square footage as dots, and the founder's route home.
import { LAND } from './land.js';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.min(1, Math.max(0, x));

function setup(canvas) {
  const g = canvas.getContext('2d'), dpr = Math.min(devicePixelRatio, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

const DONE = 170, UNDERWAY = 800; // one dot = 10,000 sq ft

export function createDots(canvas, { still, mouse }) {
  let g, w, h, pitch, dots = [], running = false, arrived = still ? 1 : 0;
  const at = { x: -999, y: -999 };

  function draw() {
    g.clearRect(0, 0, w, h);
    if (running && arrived < 1) arrived = Math.min(1, arrived + 0.012);
    const r = pitch * 0.33, reach = Math.max(90, pitch * 6);
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineWidth = Math.max(1, pitch * 0.09);
    for (const d of dots) {
      const k = clamp(arrived * 2 - d.s), e = 1 - (1 - k) ** 3;
      let tx = mix(d.fx, d.x, e), ty = mix(d.fy, d.y, e);
      const dx = tx - at.x, dy = ty - at.y, dist = Math.hypot(dx, dy) || 1;
      const push = dist < reach ? (1 - dist / reach) ** 2 * reach * 0.55 : 0;
      tx += (dx / dist) * push; ty += (dy / dist) * push;
      if (still) { d.px = tx; d.py = ty; } else { d.px += (tx - d.px) * 0.16; d.py += (ty - d.py) * 0.16; }
      g.beginPath();
      g.arc(d.px, d.py, r, 0, 6.2832);
      if (d.done) g.fill(); else g.stroke();
    }
  }
  const loop = () => { if (running) { requestAnimationFrame(loop); draw(); } };

  if (mouse) {
    const host = canvas.parentElement;
    host.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); at.x = e.clientX - r.left; at.y = e.clientY - r.top; if (still) draw(); });
    host.addEventListener('pointerleave', () => { at.x = at.y = -999; });
  }
  return {
    setTheme() {},
    resize() {
      ({ g, w, h } = setup(canvas));
      // Pick the row count whose blocks fill the space best
      let rows = 1;
      const layout = (n) => { const a = Math.ceil(DONE / n), b = Math.ceil(UNDERWAY / n); return { a, b, pitch: w / (a + b + 2) }; };
      while (layout(rows + 1).pitch * (rows + 1) <= h) rows++;
      const L = layout(rows);
      pitch = L.pitch;
      canvas.parentElement.style.setProperty('--split', (L.a + 2) * pitch + 'px');
      dots = Array.from({ length: DONE + UNDERWAY }, (_, i) => {
        const done = i < DONE, n = done ? i : i - DONE;
        const x = (Math.floor(n / rows) + (done ? 0 : L.a + 2) + 0.5) * pitch, y = h - ((n % rows) + 0.5) * pitch;
        const fx = x + (Math.random() - 0.5) * 300, fy = -40 - Math.random() * h;
        return { x, y, fx, fy, px: still ? x : fx, py: still ? y : fy, s: Math.random() * 0.5 + (n % rows) / rows * 0.5, done };
      });
      draw();
    },
    run(on) { if (still || on === running) return; running = on; if (on) requestAnimationFrame(loop); },
  };
}

const STOPS = [
  { name: 'United Arab Emirates', lon: 54.6, lat: 24.4 },
  { name: 'Saudi Arabia', lon: 46.7, lat: 24.7 },
  { name: 'Kuwait', lon: 47.8, lat: 29.4 },
  { name: 'Mumbai', lon: 72.9, lat: 19.1 },
];

export function createMap(canvas, { still }) {
  let g, w, h, target = 0, p = 0, running = false, land = [], scale = 1, X, Y, narrow;

  function draw() {
    p = still ? target : p + (target - p) * 0.12;
    g.clearRect(0, 0, w, h);
    const css = getComputedStyle(canvas), ink = css.getPropertyValue('--ink'), blue = css.getPropertyValue('--link');
    g.fillStyle = css.getPropertyValue('--landdot');
    const r = scale * 0.25, end = h * 0.56;
    if (narrow) { // on phones the words pass behind the map, so they never cross the route
      const back = getComputedStyle(canvas.closest('section')).backgroundColor, fade = g.createLinearGradient(0, end - 70, 0, end), dots = g.fillStyle;
      fade.addColorStop(0, back);
      fade.addColorStop(1, back.replace('rgb(', 'rgba(').replace(')', ', 0)'));
      g.fillStyle = fade;
      g.fillRect(0, 0, w, end);
      g.fillStyle = dots;
    }
    for (const [x, y] of land) { // quieter behind the text
      g.globalAlpha = narrow ? clamp((end - y) / 90) : 0.22 + 0.78 * clamp((x / w - 0.3) / 0.12);
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;

    // Gulf stops during the second passage, the flight home during the third
    const seg = [0, clamp((p - 0.2) / 0.14), clamp((p - 0.34) / 0.14), clamp((p - 0.62) / 0.26)];
    g.lineWidth = 3; g.strokeStyle = blue; g.lineCap = 'round';
    STOPS.forEach((s, i) => {
      if (!i || !seg[i]) return;
      const a = STOPS[i - 1], ax = X(a.lon), ay = Y(a.lat), bx = X(s.lon), by = Y(s.lat);
      const cx = (ax + bx) / 2, cy = Math.min(ay, by) - Math.hypot(bx - ax, by - ay) * 0.22;
      g.beginPath(); g.moveTo(ax, ay);
      for (let t = 0; t <= seg[i] + 1e-6; t += 0.02) g.lineTo((1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx, (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by);
      g.stroke();
    });
    const shown = [1, seg[1], seg[2], seg[3]];
    g.font = `650 ${narrow ? 14 : 17}px Archivo, sans-serif`;
    STOPS.forEach((s, i) => {
      const k = clamp(shown[i] * 4 - 3), x = X(s.lon), y = Y(s.lat), home = i === 3;
      if (!k) return;
      g.globalAlpha = k;
      g.fillStyle = home ? '#cc0000' : blue;
      if (home) { // the red block of the mark marks home
        const u = narrow ? 9 : 14, d = (1 - k) * 60;
        g.beginPath(); g.moveTo(x - u, y - u * 1.1 - d); g.lineTo(x + u, y - u * 2.6 - d); g.lineTo(x + u, y - u * 0.2 - d); g.lineTo(x - u, y + u * 1.3 - d); g.fill();
      } else { g.beginPath(); g.arc(x, y, narrow ? 5 : 7, 0, 6.2832); g.fill(); }
      if (!still && !(shown[i + 1] > 0)) { // a ring spreads from the latest stop
        const u = (performance.now() / 1900) % 1;
        g.globalAlpha = k * (1 - u);
        g.lineWidth = 2;
        g.strokeStyle = home ? '#cc0000' : blue;
        g.beginPath(); g.arc(x, home ? y - (narrow ? 6 : 9) : y, 8 + u * (narrow ? 22 : 40), 0, 6.2832); g.stroke();
        g.globalAlpha = k;
      }
      g.fillStyle = ink;
      if (i === 1 || (narrow && i === 0)) { g.textAlign = 'center'; g.fillText(i ? s.name : 'UAE', x, y + (narrow ? 24 : 30)); }
      else { g.textAlign = i === 0 ? 'left' : 'right'; g.fillText(s.name, x + (i === 0 ? 14 : home ? -24 : -14), y + 6); }
      g.globalAlpha = 1;
    });
  }
  const loop = () => { if (running) { requestAnimationFrame(loop); draw(); } };
  return {
    setTheme() { if (g && !running) draw(); },
    setProgress(x) { target = x; if (still && g) draw(); },
    resize() {
      ({ g, w, h } = setup(canvas));
      narrow = w < 820;
      const [west, east] = narrow ? [40, 79] : [13, 83];
      const deg = w / (east - west);
      scale = deg * 0.8;
      X = (lon) => (lon - west) * deg;
      Y = (lat) => h * (narrow ? 0.26 : 0.48) - (lat - 23) * deg * 1.06;
      land = [];
      LAND.forEach((row, i) => { for (let j = 0; j < row.length; j++) if (row[j] === '#') { const x = X(10 + j * 0.8), y = Y(46 - i * 0.8); if (x > -9 && x < w + 9 && y > -9 && y < h + 9) land.push([x, y]); } });
      draw();
    },
    run(on) { if (still || on === running) return; running = on; if (on) requestAnimationFrame(loop); },
  };
}
