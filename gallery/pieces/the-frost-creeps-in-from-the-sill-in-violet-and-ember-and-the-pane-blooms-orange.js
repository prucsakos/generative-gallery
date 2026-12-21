// The Frost Creeps In from the Sill in Violet and Ember and the Pane Blooms Orange: a reaction diffusion simulation read as
// frost on a window, in a sunset gradient from violet to orange. Reaction diffusion (here the Gray-Scott model) is two
// chemicals spreading across a grid, one of which feeds on the other: where a little of the second is dropped, it eats
// the first, spreads outward and settles into branching, splitting fingers. Here seeds of the second chemical are
// dropped along the four edges of the pane, one after another, the way frost starts at the cold frame of a window and
// creeps in, so branching crystals grow inward from every side and meet in the middle. A thin film of the pane's own
// glass lies dark violet, and the growth is coloured by how much of the second chemical lies there: violet at its
// outer edge, through rose and ember, to a pale orange at the crowded heart of each branch.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const BUDGET = 70000;
  const STEPS = 2; // simulation steps per frame
  const DU = 0.2097;
  const DV = 0.105;
  const FEED = 0.0545;
  const KILL = 0.062;
  const SEEDS_PER_SECOND = 0.35;

  // Sunset ramp from the concentration of the second chemical: glass, violet, rose, ember, pale orange.
  const STOPS = [
    [16, 8, 38],
    [74, 38, 140],
    [190, 68, 140],
    [246, 118, 60],
    [255, 214, 150],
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
  let seedDebt = 0;
  let xm = null;
  let xp = null;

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

  function edgeSeed() {
    const side = Math.floor(rng.next() * 4);
    const r = 2 + Math.floor(rng.next() * 2);
    if (side === 0) dropSeed(rng.range(0, gw), 1, r);
    else if (side === 1) dropSeed(rng.range(0, gw), gh - 2, r);
    else if (side === 2) dropSeed(1, rng.range(0, gh), r);
    else dropSeed(gw - 2, rng.range(0, gh), r);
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
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) { xm[x] = Math.max(0, x - 1); xp[x] = Math.min(gw - 1, x + 1); }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    seedDebt = 0;
    for (let i = 0; i < 6; i++) edgeSeed();
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(8, 3, 20, 0)');
    g.addColorStop(1, 'rgba(8, 3, 20, 0.5)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  // The grid does not wrap: the frame of the pane is a wall, so the frost has an edge to start from.
  function step() {
    for (let y = 0; y < gh; y++) {
      const up = Math.max(0, y - 1) * gw;
      const mid = y * gw;
      const dn = Math.min(gh - 1, y + 1) * gw;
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
    seedDebt += SEEDS_PER_SECOND * stepT;
    while (seedDebt >= 1) { seedDebt -= 1; edgeSeed(); }

    for (let s = 0; s < STEPS; s++) step();

    const d = image.data;
    const n = gw * gh;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      let c = v[i] * 2.6;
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
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150,
    setup: setup,
    draw: draw,
  });
})();
