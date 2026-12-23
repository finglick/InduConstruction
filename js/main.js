import { createTower } from './tower.js';
import { createModel, PROJECTS } from './projects.js';
import { createDots, createMap } from './drawings.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 820px)').matches;
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
root.classList.toggle('still', still);

// 3D pieces return null where WebGL is missing, and the page still reads without them
const attempt = (fn) => { try { return fn(); } catch (e) { console.warn('3D unavailable', e); return null; } };
const tower = attempt(() => createTower($('#tower'), { small, still }));
const model = attempt(() => createModel($('#model'), { small, still }));
const dots = createDots($('#dots'), { still, mouse });
const map = createMap($('#map'), { still });
const pieces = [tower, model, dots, map].filter(Boolean);
if (!tower) { $('.fallback').hidden = false; $('#tower').hidden = true; }

// ---- Day and night
function setTheme(name, instant) {
  root.dataset.theme = name;
  const dark = name === 'dark';
  pieces.forEach((x) => x.setTheme(dark, instant));
  $$('[data-theme-switch]').forEach((b) => (b.dataset.flip === undefined ? b.setAttribute('aria-pressed', dark) : (b.textContent = dark ? 'day' : 'night')));
  if (still) tower?.settle();
}
$$('[data-theme-switch]').forEach((b) => b.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  try { localStorage.setItem('indu-theme', next); } catch (e) {}
}));

// ---- Menu on phones
const burger = $('.burger'), menu = $('#menu');
const toggleMenu = (open) => { menu.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); burger.textContent = open ? 'Close' : 'Menu'; };
burger.addEventListener('click', () => toggleMenu(!menu.classList.contains('open')));
menu.addEventListener('click', () => toggleMenu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleMenu(false); });

// ---- Scroll
const rise = $('.rise'), stage = $('.stage'), mapBox = $('.map'), notes = $$('[data-from]'), film = $('.film'), process = $('.process'), reel = $('.reel');
const through = (el) => { const r = el.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))); };
function onScroll() {
  const p = still ? 1 : through(rise);
  tower?.setProgress(p);
  if (!still) notes.forEach((n) => { const on = p >= +n.dataset.from && p < +n.dataset.to; n.classList.toggle('on', on); n.inert = !on; });
  map.setProgress(still ? 1 : through(mapBox));
  const r = film.getBoundingClientRect(), open = still ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.35 - r.top) / (r.height - innerHeight * 1.15)));
  film.style.setProperty('--o', open * open * (3 - 2 * open));
  stage.style.setProperty('--back', still ? 0 : 1 - Math.min(1, Math.max(0, (p - 0.02) / 0.1)));
  if (!small && !still) {
    const q = through(process), run = reel.scrollWidth - reel.clientWidth;
    reel.scrollLeft = q * run;
    process.style.setProperty('--q', q);
  }
  root.classList.toggle('scrolled', scrollY > 40);
}
addEventListener('scroll', onScroll, { passive: true });

// ---- Tower: pointer and floor tag
const tag = $('.tag');
if (tower) {
  tower.onTag = (floor, x, y) => {
    tag.hidden = floor < 0;
    if (floor < 0) return;
    tag.textContent = floor === 0 ? 'Ground' : 'Floor ' + floor;
    tag.style.transform = `translate(${Math.min(x, innerWidth - 96)}px, ${y}px) translateY(-50%)`;
  };
  for (const type of ['pointermove', 'pointerdown']) stage.addEventListener(type, (e) => {
    const r = stage.getBoundingClientRect();
    tower.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    stage.style.setProperty('--mx', e.clientX - r.left + 'px');
    stage.style.setProperty('--my', e.clientY - r.top + 'px');
    if (still) tower.settle();
  });
  stage.addEventListener('pointerleave', () => tower.clearPointer());
}

// ---- Projects
const list = $('.list'), facts = $('.facts');
list.innerHTML = PROJECTS.map((p) => `<li><button type="button"><b>${p.year}</b><span>${p.name}<small>${p.place}</small></span></button></li>`).join('');
const rows = $$('button', list);
let current = -1, wait;
function pick(i) {
  clearTimeout(wait);
  if (i === current) return;
  current = i;
  const p = PROJECTS[i];
  rows.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  model?.show(i);
  if (small) list.scrollTo({ left: rows[i].offsetLeft - list.offsetLeft - 60, behavior: still ? 'auto' : 'smooth' });
  facts.innerHTML = [['Height', p.height || 'Not listed, so shown as an outline'], ['Built area', 'About ' + p.area], ['With', p.partner], ['Our role', p.role]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}
rows.forEach((b, i) => {
  b.addEventListener('click', () => pick(i));
  // Only a real mouse move selects, not the list scrolling under a resting pointer
  if (mouse) b.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) { clearTimeout(wait); wait = setTimeout(pick, 140, i); } });
});
$$('[data-project]').forEach((b) => b.addEventListener('click', () => {
  pick(+b.dataset.project);
  $('#work').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
}));
list.addEventListener('pointerleave', () => clearTimeout(wait));

// ---- Draw only what is on screen
const watch = new IntersectionObserver((es) => es.forEach((e) => {
  const piece = { tower, model, dots, map }[e.target.id];
  piece?.run(e.isIntersecting);
  if (e.target.id === 'model' && e.isIntersecting && current < 0) pick(4);
}), { rootMargin: '80px' });
['tower', 'model', 'dots', 'map'].forEach((id) => watch.observe($('#' + id)));
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { threshold: 0.35 });
$$('.panels article').forEach((a) => seen.observe(a));

// ---- Films play only on screen, and all stay paused once the visitor pauses one
const films = $$('video'), pauses = $$('.pause'), showing = new Set();
let wanted = !still;
const sync = () => {
  films.forEach((f) => { if (wanted && showing.has(f)) f.play().catch(() => {}); else f.pause(); });
  pauses.forEach((b) => { b.textContent = wanted ? 'Pause film' : 'Play film'; });
};
const cinema = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? showing.add(e.target) : showing.delete(e.target))); sync(); });
films.forEach((f) => cinema.observe(f));
pauses.forEach((b) => b.addEventListener('click', () => { wanted = !wanted; sync(); }));

// ---- Client names on a slow belt, listed twice so it loops without a gap
const names = [...new Set(PROJECTS.map((p) => p.partner))].map((n) => `<li>${n}</li>`).join('');
$('.belt').innerHTML = `<ul>${names}</ul>` + (still ? '' : `<ul aria-hidden="true">${names}</ul>`);

// ---- Headings and pictures arrive once, figures count up
// (the parent is watched, because a clipped element never counts as visible)
const arrive = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  arrive.unobserve(e.target);
  e.target.querySelectorAll(':scope > .arrive').forEach((x) => x.classList.add('here'));
  e.target.querySelectorAll('[data-count]').forEach((n) => {
    const end = +n.dataset.count, from = performance.now(), places = end % 1 ? 1 : 0;
    const tick = (now) => { const k = Math.min(1, (now - from) / 1800); n.textContent = (end * (1 - (1 - k) ** 3)).toFixed(places); if (k < 1) requestAnimationFrame(tick); };
    if (!still) requestAnimationFrame(tick);
  });
}), { rootMargin: '0px 0px -18% 0px' });
$$('main section:not(.rise, .film) h2, .tile').forEach((x) => { x.classList.add('arrive'); arrive.observe(x.parentElement); });
arrive.observe($('.counts'));

// ---- Tiles tilt with the pointer and light up along the nearest edge
if (mouse && !still) $$('.tile').forEach((t) => {
  t.addEventListener('pointermove', (e) => {
    const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    t.style.cssText = `--rx:${(0.5 - y) * 7}deg;--ry:${(x - 0.5) * 7}deg;--gx:${x * 100}%;--gy:${y * 100}%`;
  });
  t.addEventListener('pointerleave', () => { t.style.cssText = ''; });
});

// ---- A light trail behind the pointer, like traffic seen at night
const trail = $('#trail');
if (mouse && !still) {
  const g = trail.getContext('2d'), pts = [];
  let on = false;
  const fit = () => { trail.width = innerWidth; trail.height = innerHeight; };
  fit();
  addEventListener('resize', fit);
  const paint = (now) => {
    while (pts.length && now - pts[0].t > 520) pts.shift();
    g.clearRect(0, 0, trail.width, trail.height);
    const dark = root.dataset.theme === 'dark';
    g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    g.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = 1 - (now - b.t) / 520;
      for (const [w, c, o] of [[16, dark ? '60,108,216' : '60,108,216', 0.12], [7, dark ? '110,160,255' : '29,79,190', 0.25], [2, dark ? '255,255,255' : '204,0,0', 0.85]]) {
        g.strokeStyle = `rgba(${c},${o * k * k})`;
        g.lineWidth = w * k + 0.5;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    }
    if (pts.length) requestAnimationFrame(paint); else on = false;
  };
  addEventListener('pointermove', (e) => {
    pts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (!on) { on = true; requestAnimationFrame(paint); }
  }, { passive: true });
}

// ---- Photos: a colour window follows the pointer over the blue print
if (mouse) $$('.shot').forEach((s) => {
  const host = s.closest('article') || s;
  host.addEventListener('pointermove', (e) => {
    const r = s.getBoundingClientRect();
    s.style.setProperty('--px', e.clientX - r.left + 'px');
    s.style.setProperty('--py', e.clientY - r.top + 'px');
  });
});

// ---- Buttons lean towards the pointer
if (mouse && !still) $$('.btn').forEach((b) => {
  b.addEventListener('pointermove', (e) => {
    const r = b.getBoundingClientRect();
    b.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.14}px ${(e.clientY - r.top - r.height / 2) * 0.22}px`;
  });
  b.addEventListener('pointerleave', () => { b.style.translate = ''; });
});

// ---- Enquiry becomes a WhatsApp message
function compose() {
  const name = $('#f-name').value.trim(), what = $('#f-what').value, where = $('#f-where').value.trim();
  const thing = { Homes: 'homes', 'A commercial building': 'a commercial building', 'A redevelopment': 'a redevelopment', 'Something else': 'a project' }[what];
  const text = `Hello Indu Construction${name ? `, this is ${name}` : ''}. I would like to discuss ${thing}${where ? ` in ${where}` : ''}.`;
  $('#bubble').textContent = text;
  // No number yet: WhatsApp asks who to send it to. Add the firm's number after wa.me/ at launch.
  $('#send').href = 'https://wa.me/?text=' + encodeURIComponent(text);
}
$('#enquiry').addEventListener('input', compose);
$('#enquiry').addEventListener('submit', (e) => e.preventDefault());
compose();

let sized;
function resize() { pieces.forEach((x) => x.resize()); onScroll(); if (still) tower?.settle(); }
addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(resize, 80); });
setTheme(root.dataset.theme, true);
resize();
