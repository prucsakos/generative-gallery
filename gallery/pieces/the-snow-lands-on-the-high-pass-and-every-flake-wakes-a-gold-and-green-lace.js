// The Snow Lands on the High Pass and Every Flake Wakes a Gold and Green Lace: a reaction diffusion simulation read as
// snow falling on a mountain pass, in muted greens and gold. Reaction diffusion (here the Gray-Scott model) is two
// chemicals spreading across a grid, one of which feeds on the other: where a little of the second chemical is
// dropped, it eats the first, spreads outward and settles into stripes, spots and branching lace. Here pale flakes
// drift down the window, and each flake that lands drops a seed of the second chemical into the grid. Every seed grows
// into its own spreading coil of lace, and as they meet the whole pass fills with a finely branched pattern. Low
// concentration is dark moss, then green and sage, and the strongest crests of the lace are gold.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9191;
  const BUDGET = 64000;
  const STEPS = 4; // simulation steps per frame
  const DU = 0.2097;
  const DV = 0.105;
  const FEED = 0.037;
  const KILL = 0.06;
  const FLAKES = 70;
  const LANDINGS_PER_SECOND = 1.0;

  // Colour ramp from the concentration of the second chemical: moss, green, sage, gold, pale gold.
  const STOPS = [
    [12, 20, 16],
    [38, 70, 48],
    [112, 138, 84],
    [210, 164, 74],
    [244, 222, 150],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    const e = f * f * (3 - 2 * f);
    for (let c = 0; c < 3; c++) RAMP[i * 3 + c] = STOPS[k][c] + (STOPS[k + 1][c] - STOPS[k][c]) * e;
  }

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let u = null;
  let v = null;
  let u2 = null;
  let v2 = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let flakes = [];
  let landDebt = 0;
  let xm = null;
  let xp = null;

  function dropSeed(cx, cy, r) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        const gx = (Math.floor(cx) + x + gw) % gw;
        const gy = (Math.floor(cy) + y + gh) % gh;
        v[gy * gw + gx] = 0.5;
        u[gy * gw + gx] = 0.25;
      }
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    u = new Float32Array(gw * gh).fill(1);
    v = new Float32Array(gw * gh);
    u2 = new Float32Array(gw * gh);
    v2 = new Float32Array(gw * gh);
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) { xm[x] = (x + gw - 1) % gw; xp[x] = (x + 1) % gw; }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    landDebt = 0;
    flakes = [];
    for (let k = 0; k < FLAKES; k++) {
      flakes.push({ x: rng.range(0, w), y: rng.range(-h, h), s: rng.range(0.8, 2.0), v: rng.range(14, 34), ph: rng.range(0, TAU) });
    }
    // One seed to begin with, so the first seconds are not empty.
    dropSeed(gw * rng.range(0.3, 0.7), gh * rng.range(0.4, 0.8), 5);
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(4, 8, 5, 0)');
    g.addColorStop(1, 'rgba(4, 8, 5, 0.6)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function step() {
    for (let y = 0; y < gh; y++) {
      const up = ((y + gh - 1) % gh) * gw;
      const mid = y * gw;
      const dn = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const i = mid + x;
        const a = u[i];
        const b = v[i];
        const lu = u[up + x] + u[dn + x] + u[mid + xm[x]] + u[mid + xp[x]] - 4 * a;
        const lv = v[up + x] + v[dn + x] + v[mid + xm[x]] + v[mid + xp[x]] - 4 * b;
        const r = a * b * b;
        u2[i] = a + DU * lu - r + FEED * (1 - a);
        v2[i] = b + DV * lv + r - (FEED + KILL) * b;
      }
    }
    let t = u; u = u2; u2 = t;
    t = v; v = v2; v2 = t;
  }

  function draw(ctx, size, dt, time) {
    const stepT = Math.min(dt, 0.05);
    // Flakes drift down; each one that lands drops a seed into the grid.
    landDebt += LANDINGS_PER_SECOND * stepT;
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k];
      f.y += f.v * stepT * unit;
      f.x += Math.sin(time * 0.5 + f.ph) * 6 * stepT * unit;
      if (f.y > h + 6) {
        f.y = -6 - rng.range(0, 40);
        f.x = rng.range(0, w);
      }
    }
    while (landDebt >= 1) {
      landDebt -= 1;
      dropSeed(rng.range(0, gw), rng.range(gh * 0.25, gh), 4 + Math.floor(rng.next() * 2));
    }

    for (let s = 0; s < STEPS; s++) step();

    const d = image.data;
    const n = gw * gh;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      let c = v[i] * 3.0;
      c = c > 1 ? 1 : c < 0 ? 0 : c;
      const idx = (c * 255) | 0;
      d[o] = RAMP[idx * 3];
      d[o + 1] = RAMP[idx * 3 + 1];
      d[o + 2] = RAMP[idx * 3 + 2];
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);

    ctx.fillStyle = 'rgba(246, 240, 222, 0.8)';
    ctx.beginPath();
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k];
      if (f.y < -4) continue;
      ctx.moveTo(f.x + f.s * unit, f.y);
      ctx.arc(f.x, f.y, f.s * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 120,
    setup: setup,
    draw: draw,
  });
})();
