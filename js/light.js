// A round, soft light glides after the pointer. It dims while the page scrolls and when the pointer rests.
export function createLight(el) {
  let x = 0, y = 0, tx = 0, ty = 0, on = false, last = 0, started = false, rest, scrolling;

  function frame(now) {
    const k = 1 - Math.exp(-Math.min(0.05, (now - last) / 1000) * 9);
    last = now;
    x += (tx - x) * k;
    y += (ty - y) * k;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    on = Math.abs(tx - x) + Math.abs(ty - y) > 0.3;
    if (on) requestAnimationFrame(frame);
  }
  const dim = () => el.classList.remove('lit');

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    tx = e.clientX; ty = e.clientY;
    if (!started) { started = true; x = tx; y = ty; }
    if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); }
    clearTimeout(rest);
    if (!scrolling) { el.classList.add('lit'); rest = setTimeout(dim, 1200); }
  }, { passive: true });
  addEventListener('scroll', () => {
    dim();
    clearTimeout(scrolling);
    scrolling = setTimeout(() => { scrolling = 0; }, 220);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', dim);
}
