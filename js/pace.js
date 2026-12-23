// Keeps a 3D scene smooth: if frames run slow, it draws fewer pixels. Call the result once a frame.
export function createPace(renderer, resize) {
  let last = 0, sum = 0, n = 0, warm = 0, cuts = 0;
  return (now) => {
    const gap = now - last;
    last = now;
    if (gap > 250) { sum = n = warm = 0; return; } // just came back on screen
    if (++warm < 40) return; // the first frames load shaders
    sum += gap;
    if (++n < 45) return;
    const ratio = renderer.getPixelRatio();
    if (sum / n > 24 && ratio > 0.85 && cuts < 2) { cuts++; renderer.setPixelRatio(Math.max(0.85, ratio * 0.7)); resize(); warm = 0; }
    sum = n = 0;
  };
}
