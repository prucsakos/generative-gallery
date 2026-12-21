// The Glass Pools Its Plum and Burgundy Dark and the Copper Runs Bright Along Each Fold: a reaction diffusion simulation, read as molten
// glass, in burgundy and plum with brushed copper. Reaction diffusion here is the Gray-Scott model: two chemicals share a grid, one is
// eaten by the other as it spreads, and both are slowly fed and removed. From that alone, round drops grow, pinch in the middle and
// split in two, then press against each other and settle, the way drops of molten glass flow and part. The second chemical sets
// the height of the glass: where it is thick the glass is raised into a burgundy swell, and plum shows in the thin places between.
// The surface is then lit from the upper left, working out which way each patch of it faces from the slope of the chemical, so every
// swell has a soft shadow on one side and a sheet of brushed copper light on the other, streaked along the grain by fine horizontal
// lines. A little new seed is dropped every few seconds, so the glass is never quite still.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2323;
  const BUDGET = 48000;
  const STEPS = 4;
  const DU = 0.2097;
  const DV = 0.105;
  const F0 = 0.0385;
  const K0 = 0.0634;
  const DROP_EVERY = 5; // seconds between new seeds
  const CYCLE = 240;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let u = null;
  let v = null;
  let u2 = null;
  let v2 = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let streak = null; // a fixed brushed grain, one value for each row of the grid
  let grain = null;
  let nextDrop = 0;
  let ramp = null;

  function dropSeed(cx, cy, r) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        const gx = Math.floor(cx) + x;
        const gy = Math.floor(cy) + y;
        if (gx < 0 || gx >= gw || gy < 0 || gy >= gh) continue;
        v[gy * gw + gx] = 0.5;
        u[gy * gw + gx] = 0.25;
      }
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    u = new Float32Array(gw * gh).fill(1);
    v = new Float32Array(gw * gh);
    u2 = new Float32Array(gw * gh);
    v2 = new Float32Array(gw * gh);
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    for (let i = 0; i < 26; i++) dropSeed(rng.range(0.05, 0.95) * gw, rng.range(0.05, 0.95) * gh, 3 + Math.floor(rng.next() * 3));
    nextDrop = DROP_EVERY;
    streak = new Float32Array(gh);
    for (let y = 0; y < gh; y++) streak[y] = 0.55 + 0.45 * rng.next();
    // Colour of the glass from the height of the second chemical: dark plum, plum, burgundy, deep red.
    ramp = Gallery.createRamp([[16, 5, 18], [62, 20, 66], [112, 24, 70], [160, 30, 56], [190, 52, 60]]);
    grain = Gallery.layer(ctx, function (c) {
      const n = Math.round(Gallery.clamp((w * h) / 20, 6000, 50000));
      for (let i = 0; i < n; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 190, 140,' + rng.range(0.015, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.06, 0.16) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, rng.range(1, 3), 1);
      }
      const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      vg.addColorStop(0, 'rgba(10, 0, 8, 0)');
      vg.addColorStop(1, 'rgba(10, 0, 8, 0.6)');
      c.fillStyle = vg;
      c.fillRect(0, 0, w, h);
    });
  }

  function step(F, K) {
    for (let y = 0; y < gh; y++) {
      const up = Math.max(0, y - 1) * gw;
      const mid = y * gw;
      const dn = Math.min(gh - 1, y + 1) * gw;
      for (let x = 0; x < gw; x++) {
        const xl = x > 0 ? x - 1 : 0;
        const xr = x < gw - 1 ? x + 1 : gw - 1;
        const i = mid + x;
        const a = u[i];
        const b = v[i];
        const lu = u[up + x] + u[dn + x] + u[mid + xl] + u[mid + xr] - 4 * a;
        const lv = v[up + x] + v[dn + x] + v[mid + xl] + v[mid + xr] - 4 * b;
        const r = a * b * b;
        u2[i] = a + DU * lu - r + F * (1 - a);
        v2[i] = b + DV * lv + r - (F + K) * b;
      }
    }
    let t = u; u = u2; u2 = t;
    t = v; v = v2; v2 = t;
  }

  function draw(ctx, size, dt, time) {
    // The feed and kill rates breathe a little, so the drops swell and thin.
    const F = F0 + 0.0012 * Math.sin(time * 0.05);
    const K = K0 + 0.0006 * Math.sin(time * 0.037 + 1.3);
    for (let s = 0; s < STEPS; s++) step(F, K);
    if (time >= nextDrop) {
      nextDrop = time + DROP_EVERY;
      dropSeed(rng.range(0.05, 0.95) * gw, rng.range(0.05, 0.95) * gh, 3);
    }

    const d = image.data;
    for (let y = 0; y < gh; y++) {
      const up = Math.max(0, y - 1) * gw;
      const dn = Math.min(gh - 1, y + 1) * gw;
      const mid = y * gw;
      for (let x = 0; x < gw; x++) {
        const i = mid + x;
        const xl = x > 0 ? x - 1 : 0;
        const xr = x < gw - 1 ? x + 1 : gw - 1;
        let c = v[i] * 2.4;
        c = c > 1 ? 1 : c < 0 ? 0 : c;
        const idx = (c * 255) | 0;
        let r = ramp[idx * 3];
        let g = ramp[idx * 3 + 1];
        let b = ramp[idx * 3 + 2];
        // The slope of the glass: lit from the upper left.
        const sx = v[mid + xr] - v[mid + xl];
        const sy = v[dn + x] - v[up + x];
        const light = -(sx * 0.62 + sy * 0.78) * 9; // positive where the surface faces up and to the left
        if (light > 0) {
          const spec = Math.min(1, light * light * 1.4) * streak[y];
          r += (238 - r) * spec;
          g += (156 - g) * spec;
          b += (96 - b) * spec;
        } else {
          const sh = Math.min(0.55, -light * 0.5);
          r *= 1 - sh;
          g *= 1 - sh;
          b *= 1 - sh;
        }
        const o = i * 4;
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 255;
      }
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(grain, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
