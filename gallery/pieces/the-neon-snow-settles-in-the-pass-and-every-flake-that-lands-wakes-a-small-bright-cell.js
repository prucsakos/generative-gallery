// The Neon Snow Settles in the Pass and Every Flake That Lands Wakes a Small Bright Cell: a reaction diffusion simulation,
// read as snow falling on a mountain pass, in neon colours on near black. Reaction diffusion (here the Gray-Scott model)
// is two chemicals spreading across a grid, one of which feeds on the other: where a little of the second is dropped, it
// eats the first and spreads, and what it leaves behind depends on how fast the first is fed. Here the feed rate changes
// down the window. High in the sky it is set so that the second chemical forms separate round cells, which split in two
// and spread like drifting snow. Lower down, on the slopes, it is set so that the cells join into winding ridges, like
// snow banked on the rock. Pale flakes fall through the sky and each one that lands drops a seed into the grid. The
// concentration is coloured violet, magenta and cyan to a white-hot core, over near black, and the dark rock of the pass
// rises across the foot of the window with one violet line along its crest.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7373;
  const BUDGET = 70000;
  const STEPS = 3; // simulation steps per frame
  const DU = 0.2097;
  const DV = 0.105;
  const FLAKES = 80;
  const LANDINGS_PER_SECOND = 1.1;
  // Feed and kill rates: round cells high in the window, ridges lower down.
  const SPOTS = { f: 0.0367, k: 0.0649 };
  const RIDGES = { f: 0.0545, k: 0.062 };

  // Neon ramp from the concentration of the second chemical.
  const STOPS = [
    [5, 5, 12],
    [78, 26, 190],
    [250, 38, 150],
    [40, 232, 255],
    [225, 255, 255],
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
  let rowF = null;
  let rowK = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let rock = null;
  let ridgeY = null; // the crest of the pass, in pixels, at each column of the window
  let flakes = [];
  let landDebt = 0;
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
    rowF = new Float32Array(gh);
    rowK = new Float32Array(gh);
    for (let y = 0; y < gh; y++) {
      let m = (y / gh - 0.15) / 0.6;
      m = m < 0 ? 0 : m > 1 ? 1 : m;
      m = m * m * (3 - 2 * m);
      rowF[y] = SPOTS.f + (RIDGES.f - SPOTS.f) * m;
      rowK[y] = SPOTS.k + (RIDGES.k - SPOTS.k) * m;
    }
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) { xm[x] = Math.max(0, x - 1); xp[x] = Math.min(gw - 1, x + 1); }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    landDebt = 0;
    flakes = [];
    for (let k = 0; k < FLAKES; k++) flakes.push({ x: rng.range(0, w), y: rng.range(-h, h), s: rng.range(0.8, 2.0), v: rng.range(14, 36), ph: rng.range(0, TAU) });
    for (let i = 0; i < 5; i++) dropSeed(gw * rng.range(0.15, 0.85), gh * rng.range(0.1, 0.6), 4);

    // The pass: a V of dark rock, jagged, across the foot of the window.
    const ph1 = rng.range(0, TAU);
    const ph2 = rng.range(0, TAU);
    ridgeY = new Float32Array(Math.ceil(w) + 1);
    for (let x = 0; x <= w; x++) {
      const t = x / w;
      const vee = Math.abs(t - 0.5) * 2; // 0 at the pass, 1 at the sides
      ridgeY[x] = h * (0.8 - 0.14 * vee * vee) - h * 0.045 * (Math.sin(t * 17 + ph1) * 0.5 + Math.sin(t * 41 + ph2) * 0.25) * (0.3 + vee);
    }
    // The rock hides the lower grid, so the pattern appears to end at the crest.
    rock = document.createElement('canvas');
    rock.width = ctx.canvas.width;
    rock.height = ctx.canvas.height;
    const rc = rock.getContext('2d');
    rc.setTransform(ctx.getTransform());
    rc.beginPath();
    rc.moveTo(0, h);
    for (let x = 0; x <= w; x += 2) rc.lineTo(x, ridgeY[Math.min(w, x)]);
    rc.lineTo(w, h);
    rc.closePath();
    const g = rc.createLinearGradient(0, h * 0.62, 0, h);
    g.addColorStop(0, '#07060d');
    g.addColorStop(1, '#030308');
    rc.fillStyle = g;
    rc.fill();
    rc.strokeStyle = 'rgba(120, 70, 255, 0.9)';
    rc.lineWidth = Math.max(1.2, 1.8 * unit);
    rc.lineJoin = 'round';
    rc.beginPath();
    for (let x = 0; x <= w; x += 2) { const y = ridgeY[Math.min(w, x)]; if (x === 0) rc.moveTo(x, y); else rc.lineTo(x, y); }
    rc.stroke();
    rc.strokeStyle = 'rgba(120, 70, 255, 0.18)';
    rc.lineWidth = 7 * unit;
    rc.stroke();
    // The vignette.
    const vg = rc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    vg.addColorStop(0, 'rgba(2, 2, 6, 0)');
    vg.addColorStop(1, 'rgba(2, 2, 6, 0.55)');
    rc.fillStyle = vg;
    rc.fillRect(0, 0, w, h);
  }

  function step() {
    for (let y = 0; y < gh; y++) {
      const up = Math.max(0, y - 1) * gw;
      const mid = y * gw;
      const dn = Math.min(gh - 1, y + 1) * gw;
      const F = rowF[y];
      const K = rowK[y];
      for (let x = 0; x < gw; x++) {
        const i = mid + x;
        const a = u[i];
        const b = v[i];
        const lu = u[up + x] + u[dn + x] + u[mid + xm[x]] + u[mid + xp[x]] - 4 * a;
        const lv = v[up + x] + v[dn + x] + v[mid + xm[x]] + v[mid + xp[x]] - 4 * b;
        const r = a * b * b;
        u2[i] = a + DU * lu - r + F * (1 - a);
        v2[i] = b + DV * lv + r - (F + K) * b;
      }
    }
    let t = u; u = u2; u2 = t;
    t = v; v = v2; v2 = t;
  }

  function draw(ctx, size, dt, time) {
    const stepT = Math.min(dt, 0.05);
    landDebt += LANDINGS_PER_SECOND * stepT;
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k];
      f.y += f.v * stepT * unit;
      f.x += Math.sin(time * 0.5 + f.ph) * 6 * stepT * unit;
      if (f.y > h + 6) { f.y = -6 - rng.range(0, 40); f.x = rng.range(0, w); }
    }
    while (landDebt >= 1) {
      landDebt -= 1;
      // A flake lands somewhere in the sky above the crest.
      const gx = rng.range(0.02, 0.98) * gw;
      const crest = ridgeY[Math.min(Math.floor(gx / gw * w), Math.floor(w))] / h * gh;
      dropSeed(gx, rng.range(0.03, 1) * crest, 3 + Math.floor(rng.next() * 2));
    }

    for (let s = 0; s < STEPS; s++) step();

    const d = image.data;
    const n = gw * gh;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      let c = v[i] * 2.7;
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
    ctx.drawImage(rock, 0, 0, size.width, size.height);

    ctx.fillStyle = 'rgba(226, 250, 255, 0.85)';
    ctx.beginPath();
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k];
      if (f.y < -4) continue;
      const x = Math.min(w, Math.max(0, Math.floor(f.x)));
      if (f.y > ridgeY[x]) continue; // a flake that reaches the rock is gone
      ctx.moveTo(f.x + f.s * unit, f.y);
      ctx.arc(f.x, f.y, f.s * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 160,
    setup: setup,
    draw: draw,
  });
})();
