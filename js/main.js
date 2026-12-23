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
const rise = $('.rise'), stage = $('.stage'), mapBox = $('.map'), notes = $$('[data-from]'), film = $('.film');
const through = (el) => { const r = el.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))); };
function onScroll() {
  const p = still ? 1 : through(rise);
  tower?.setProgress(p);
  if (!still) notes.forEach((n) => { const on = p >= +n.dataset.from && p < +n.dataset.to; n.classList.toggle('on', on); n.inert = !on; });
  map.setProgress(still ? 1 : through(mapBox));
  const r = film.getBoundingClientRect(), open = still ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.35 - r.top) / (r.height - innerHeight * 1.15)));
  film.style.setProperty('--o', open * open * (3 - 2 * open));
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
  if (mouse) b.addEventListener('pointerenter', () => { clearTimeout(wait); wait = setTimeout(pick, 140, i); });
});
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

// ---- Site film: plays only on screen, and stays paused once the visitor pauses it
const site = $('#site'), pause = $('#pause');
let wanted = !still;
const label = () => { pause.textContent = wanted ? 'Pause film' : 'Play film'; };
new IntersectionObserver(([e]) => { if (e.isIntersecting && wanted) site.play().catch(() => { wanted = false; label(); }); else site.pause(); }).observe(site);
pause.addEventListener('click', () => { wanted = !wanted; if (wanted) site.play(); else site.pause(); label(); });
label();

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
