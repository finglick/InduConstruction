// The opening film answers the pointer: it lights up around it, leans away from it, and time runs faster while it moves.
export function createFilm(stage, films) {
  const box = stage.querySelector('.backdrop').style;
  let x = 0.7, y = 0.4, tx = x, ty = y, lit = 0, rush = 0, over = false, on = false, last = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000), k = 1 - Math.exp(-dt * 5);
    last = now;
    x += (tx - x) * k;
    y += (ty - y) * k;
    lit += ((over ? 1 : 0) - lit) * k;
    rush *= Math.exp(-dt * 1.6);
    box.setProperty('--fx', (x * 100).toFixed(2) + '%');
    box.setProperty('--fy', (y * 100).toFixed(2) + '%');
    box.setProperty('--lit', lit.toFixed(3));
    box.setProperty('--panx', ((0.5 - x) * 44).toFixed(1) + 'px');
    box.setProperty('--pany', ((0.5 - y) * 28).toFixed(1) + 'px');
    const rate = Math.round((1 + rush * 2.5) * 4) / 4;
    films.forEach((f) => { if (f.playbackRate !== rate) f.playbackRate = rate; });
    on = rush > 0.02 || Math.abs(tx - x) + Math.abs(ty - y) > 0.001 || Math.abs((over ? 1 : 0) - lit) > 0.01;
    if (on) requestAnimationFrame(frame);
  }
  const wake = () => { if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); } };
  const follow = (e, push) => {
    const r = stage.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width, ny = (e.clientY - r.top) / r.height;
    rush = Math.min(1, rush + push + Math.hypot(nx - tx, ny - ty) * 0.9);
    tx = nx; ty = ny; over = true;
    wake();
  };
  stage.addEventListener('pointermove', (e) => follow(e, 0), { passive: true });
  stage.addEventListener('pointerdown', (e) => follow(e, 0.8), { passive: true });
  stage.addEventListener('pointerleave', () => { over = false; wake(); });
}
