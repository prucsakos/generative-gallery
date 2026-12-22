// The Plate Hums Beneath the Falling Sand and the Grains Find the Still Lines: two techniques from the gallery, joined. From the falling-sand
// pieces, grains that pour from above and settle. From the Chladni pieces, a vibrating plate: when a thin plate hums at one of its resonant
// notes, some lines of it stay perfectly still (the nodal lines) while the rest shakes, and grains scattered on it are thrown about wherever it
// shakes and come to rest only where it does not. Here the grains first pour down from the top of the window and land at random over the plate.
// Then the plate begins to hum. Each grain is jolted at every moment by a random amount in proportion to how hard the plate shakes under it, so
// grains random-walk away from the loud places and collect on the still lines, and the sand slowly draws the figure of the note. The note itself
// then drifts toward another, the old lines start to shake and shed their sand, and the grains walk on to the new pattern. Falling sand alone
// only piles up, and a bare Chladni plate has no sand to show its lines; together, the sand is the picture.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const CYCLE = 300;
  const GRAINS = 26000;
  const POUR_SECONDS = 22; // grains start falling over this time
  const HUM_AFTER = 18; // the plate begins to hum this long after the start
  const MORPH_SECONDS = 70; // time to drift from one note to the next
  const NOTES = [[3, 7], [4, 9], [5, 8], [2, 7], [6, 9]];
  const SHAKE = 5.5; // largest jolt of a grain in one step, in pixels

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gx = null;
  let gy = null;
  let gv = null;
  let gl = null; // the time a grain is released
  let gland = null; // where a falling grain lands
  let landed = null;
  let buffer = null;
  let ground = null;
  let front = null;
  let backdrop = null;
  let order = [];

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    gx = new Float32Array(GRAINS);
    gy = new Float32Array(GRAINS);
    gv = new Float32Array(GRAINS);
    gl = new Float32Array(GRAINS);
    gland = new Float32Array(GRAINS);
    landed = new Uint8Array(GRAINS);
    for (let i = 0; i < GRAINS; i++) {
      gx[i] = rng.range(0, w);
      gy[i] = -4;
      gl[i] = rng.range(0, POUR_SECONDS);
      gland[i] = rng.range(h * 0.04, h * 0.98);
    }
    order = [];
    // The plate's order of notes depends on the seed, so ?seed= gives other figures.
    for (let k = 0; k < NOTES.length; k++) order.push(NOTES[(k + (seed % NOTES.length)) % NOTES.length]);
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0e1112');
      g.addColorStop(1, '#171b1c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    // The plate, kept as raw pixels: the ground colour, and the grains are added on top each frame.
    const cw = Math.max(1, Math.round(w));
    const ch = Math.max(1, Math.round(h));
    buffer = Gallery.createPixelBuffer(cw, ch);
    ground = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
      const base = 14 + 8 * (y / ch);
      for (let x = 0; x < cw; x++) {
        const p = (y * cw + x) * 4;
        ground[p] = base;
        ground[p + 1] = base + 3;
        ground[p + 2] = base + 4;
        ground[p + 3] = 255;
      }
    }
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 4, 4, 0)');
      v.addColorStop(1, 'rgba(2, 4, 4, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const r = Gallery.createRandom(seed + 8);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(240, 236, 224,' + r.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + r.range(0.08, 0.18) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
  }

  // How hard the plate shakes at (u, v), each from 0 to 1: a blend of two notes, which slowly changes.
  function mode(n, m, u, v) {
    return Math.cos(n * Math.PI * u) * Math.cos(m * Math.PI * v) - Math.cos(m * Math.PI * u) * Math.cos(n * Math.PI * v);
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    const cw = buffer.canvas.width;
    const ch = buffer.canvas.height;
    const data = buffer.image.data;
    data.set(ground);
    // Which two notes are blended, and in what proportion.
    const humTime = Math.max(0, time - HUM_AFTER);
    const stage = humTime / MORPH_SECONDS;
    const k0 = Math.floor(stage) % order.length;
    const k1 = (k0 + 1) % order.length;
    const mix = stage - Math.floor(stage);
    const e = mix * mix * (3 - 2 * mix);
    const A = order[k0];
    const B = order[k1];
    const power = Gallery.clamp((time - HUM_AFTER) / 6, 0, 1); // the plate swells up to full hum
    const jolt = SHAKE * unit * power;
    const gravity = 520 * unit;
    for (let i = 0; i < GRAINS; i++) {
      if (time < gl[i]) continue;
      let x = gx[i];
      let y = gy[i];
      if (!landed[i]) {
        gv[i] += gravity * d;
        y += gv[i] * d;
        if (y >= gland[i]) { y = gland[i]; landed[i] = 1; }
      } else if (jolt > 0) {
        const u = x / w;
        const v = y / h;
        const f = (1 - e) * mode(A[0], A[1], u, v) + e * mode(B[0], B[1], u, v);
        const amp = Math.min(1, Math.abs(f));
        // Two small jolts per frame, each random in direction and in proportion to the shaking.
        x += (rng.next() - 0.5) * 2 * jolt * amp;
        y += (rng.next() - 0.5) * 2 * jolt * amp;
        if (x < 0) x = -x; else if (x > w - 1) x = 2 * (w - 1) - x;
        if (y < 0) y = -y; else if (y > h - 1) y = 2 * (h - 1) - y;
      }
      gx[i] = x;
      gy[i] = y;
      const px = x | 0;
      const py = y | 0;
      if (px < 0 || py < 0 || px >= cw || py >= ch) continue;
      const p = (py * cw + px) * 4;
      const add = 105;
      data[p] += add;
      data[p + 1] += add * 0.96;
      data[p + 2] += add * 0.86;
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
