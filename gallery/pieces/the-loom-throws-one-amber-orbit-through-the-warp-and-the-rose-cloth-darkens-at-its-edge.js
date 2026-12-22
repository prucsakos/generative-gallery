// The Loom Throws One Amber Orbit Through the Warp and the Rose Cloth Darkens at Its Edge: a strange attractor drawn point by point, read
// as a loom weaving cloth, in amber and rose fading into black. A strange attractor is the shape a simple rule settles into when it is
// applied again and again to a point: the point never repeats and never leaves, and the places it keeps returning to draw a delicate
// figure. The rule here is Clifford Pickover's, which moves a point (x, y) to (sin(a y) + c cos(a x), sin(b x) + d cos(b y)). Six points are
// followed one step at a time, as six shuttles, and each step adds a little light to the cell it lands in, so the cloth is built up
// from hundreds of thousands of passes: dark where the orbit seldom goes, rose where it goes often, amber and pale gold where it
// goes most, with the folds and crossings of the orbit standing as threads. The four numbers drift very slowly, so the weave
// shifts, and light that is not renewed fades back into black.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1515;
  const CYCLE = 280;
  const SHUTTLES = 6;
  const PER_FRAME = 60000;
  const CELL = 2; // css pixels per histogram cell
  const RAMP = Gallery.createRamp([[3, 1, 3], [60, 12, 36], [150, 40, 80], [226, 96, 112], [255, 170, 76], [255, 226, 168], [255, 246, 226]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let hist = null;
  let tx = null;
  let ty = null;
  let small = null;
  let sctx = null;
  let img = null;
  let front = null;
  let phase = [0, 0, 0, 0];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cell = CELL * unit;
    gw = Math.ceil(w / cell);
    gh = Math.ceil(h / cell);
    hist = new Float32Array(gw * gh);
    small = document.createElement('canvas');
    small.width = gw;
    small.height = gh;
    sctx = small.getContext('2d');
    img = sctx.createImageData(gw, gh);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    tx = new Float32Array(SHUTTLES);
    ty = new Float32Array(SHUTTLES);
    for (let i = 0; i < SHUTTLES; i++) { tx[i] = rng.range(-1, 1); ty[i] = rng.range(-1, 1); }
    front = Gallery.layer(ctx, function (c) {
      // The warp: faint vertical threads.
      for (let x = 2; x < w; x += 5 * unit) {
        c.fillStyle = 'rgba(255, 190, 150,' + (0.012 + 0.02 * rng.next()).toFixed(3) + ')';
        c.fillRect(x, 0, 1, h);
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(3, 1, 3, 0)');
      v.addColorStop(1, 'rgba(3, 1, 3, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 220, 190,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    // The four numbers drift slowly, so the weave shifts.
    const a = -1.4 + 0.1 * Math.sin(time * 0.019 + phase[0]);
    const b = 1.6 + 0.1 * Math.sin(time * 0.023 + phase[1]);
    const c = 1.0 + 0.08 * Math.sin(time * 0.017 + phase[2]);
    const d = 0.7 + 0.08 * Math.sin(time * 0.021 + phase[3]);
    const sx = gw / (2 * (1 + Math.abs(c) + 0.08));
    const sy = gh / (2 * (1 + Math.abs(d) + 0.08));
    const cx = gw / 2;
    const cy = gh / 2;
    const per = Math.round(PER_FRAME / SHUTTLES);
    for (let i = 0; i < SHUTTLES; i++) {
      let x = tx[i];
      let y = ty[i];
      for (let m = 0; m < per; m++) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + d * Math.cos(b * y);
        x = nx;
        y = ny;
        const X = (cx + x * sx) | 0;
        const Y = (cy + y * sy) | 0;
        if (X >= 0 && X < gw && Y >= 0 && Y < gh) hist[Y * gw + X] += 1;
      }
      tx[i] = x;
      ty[i] = y;
    }
    // Draw the density, with the light of old passes fading.
    const data = img.data;
    const n = gw * gh;
    const gain = 0.007;
    for (let k = 0, p = 0; k < n; k++, p += 4) {
      const v = hist[k];
      hist[k] = v * 0.9995;
      const tt = Math.min(1, Math.log(1 + v * gain) / 3.9);
      const ci = ((tt * 255) | 0) * 3;
      data[p] = RAMP[ci];
      data[p + 1] = RAMP[ci + 1];
      data[p + 2] = RAMP[ci + 2];
      data[p + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, gw * CELL * unit, gh * CELL * unit);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
