// The Green Pass Gathers Each Falling Grain Into a Gold Crystal: diffusion-limited aggregation,
// read as snow falling on a mountain pass. Thirteen seed grains sit along the ridge of the pass.
// Grains of snow are released above the growing crystals and wander by a random walk, one cell at
// a time, with no memory and no aim. A grain that touches the crystal freezes where it touches,
// and becomes part of it. Because a wandering grain meets the outermost tips first, the tips
// grow faster and the crystals thicken into branching, frost-like dendrites that reach up the
// window. Colour follows the length of the path from the ridge: deep muted green at the root,
// sage and olive up the stem, gold at the tips. Far ridges and a few drifting flakes sit behind.
//
// The window is filled when a crystal reaches near its top; the piece then fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 7042;
  const SEEDS = 13;
  const WALKERS = 1100;
  const STEPS_PER_FRAME = 5;
  const CELL = 2.3; // pixels per grid cell
  const SPAWN_ABOVE = 26; // rows above the highest crystal where grains are released

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let occ = null; // 0 for empty, otherwise path length from the ridge, plus one
  let ridgeRow = null; // the first row of ground in each column
  let wx, wy;
  let walkers = WALKERS;
  let topRow = 0;
  let rng = null;
  let crystal = null;
  let crystalCtx = null;
  let image = null;
  let backdrop = null;
  let veil = null;
  let flakes = [];
  let ramp = null;
  let dirty = false;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, f) {
    return a + (b - a) * f;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // Colour along the path from the ridge: green, sage, olive, gold.
  const STOPS = [
    [0.0, [74, 108, 84]],
    [0.35, [128, 164, 122]],
    [0.68, [186, 180, 104]],
    [1.0, [240, 202, 112]],
  ];
  function buildRamp() {
    ramp = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let k = 1;
      while (k < STOPS.length - 1 && t > STOPS[k][0]) k++;
      const a = STOPS[k - 1];
      const b = STOPS[k];
      const f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
      for (let c = 0; c < 3; c++) ramp[i * 3 + c] = mix(a[1][c], b[1][c], f);
    }
  }

  function respawn(i) {
    wx[i] = (rng.next() * gw) | 0;
    wy[i] = Math.max(0, topRow - SPAWN_ABOVE - ((rng.next() * 14) | 0));
  }

  function place(x, y, dist) {
    occ[y * gw + x] = dist + 1;
    const t = clamp(dist / (gh * 0.8), 0, 1);
    const k = ((t * 255) | 0) * 3;
    const o = (y * gw + x) * 4;
    image.data[o] = ramp[k];
    image.data[o + 1] = ramp[k + 1];
    image.data[o + 2] = ramp[k + 2];
    image.data[o + 3] = 255;
    if (y < topRow) topRow = y;
    dirty = true;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    rng = Gallery.createRandom(seed);
    buildRamp();
    const cellPx = CELL * unit * (thumb ? 2.2 : 1);
    gw = Math.ceil(w / cellPx);
    gh = Math.ceil(h / cellPx);
    occ = new Int16Array(gw * gh);
    ridgeRow = new Int16Array(gw);
    for (let x = 0; x < gw; x++) {
      const u = x / gw;
      // The foreground ridge: a low, wide saddle, the pass, with small rises either side.
      ridgeRow[x] = Math.round(gh * (0.9 + 0.035 * Math.cos(u * TAU) - 0.012 * Math.sin(u * 17 + 1) - 0.006 * Math.sin(u * 43)));
    }

    const pix = Gallery.createPixelBuffer(gw, gh);
    crystal = pix.canvas;
    crystalCtx = pix.ctx;
    image = pix.image;
    image.data.fill(0);
    topRow = gh;
    for (let i = 0; i < SEEDS; i++) {
      const x = clamp(Math.round(((i + 0.5) / SEEDS) * gw + rng.range(-0.25, 0.25) * (gw / SEEDS)), 2, gw - 3);
      place(x, ridgeRow[x] - 1, 0);
    }

    walkers = thumb ? 300 : WALKERS;
    wx = new Int16Array(walkers);
    wy = new Int16Array(walkers);
    for (let i = 0; i < walkers; i++) respawn(i);

    flakes = [];
    for (let i = 0; i < (thumb ? 30 : 150); i++) {
      flakes.push({
        x: rng.next(),
        y: rng.next(),
        v: rng.range(0.012, 0.03),
        sway: rng.range(0.004, 0.02),
        f: rng.range(0.2, 0.7),
        p: rng.range(0, TAU),
        r: rng.range(0.7, 2.2) * unit,
        a: rng.range(0.25, 0.7),
      });
    }

    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1411');
      g.addColorStop(0.65, '#15241d');
      g.addColorStop(1, '#1d3026');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A faint gold light low in the notch of the pass.
      const glow = c.createRadialGradient(w * 0.5, h * 0.82, 0, w * 0.5, h * 0.82, Math.max(w, h) * 0.5);
      glow.addColorStop(0, 'rgba(214, 178, 96, 0.22)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      // Far ridges, paler with distance, as stacked silhouettes.
      const ridges = [
        { base: 0.66, amp: 0.07, f: 3.1, p: 0.4, col: '#263b31' },
        { base: 0.76, amp: 0.06, f: 4.3, p: 2.1, col: '#1d3027' },
        { base: 0.84, amp: 0.04, f: 6.2, p: 4.0, col: '#15241d' },
      ];
      for (const r of ridges) {
        c.fillStyle = r.col;
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) {
          const u = x / w;
          c.lineTo(x, h * (r.base + r.amp * Math.sin(u * r.f + r.p) * Math.cos(u * 2.3) + 0.018 * Math.sin(u * 23 + r.p)));
        }
        c.lineTo(w, h);
        c.fill();
      }
      // The foreground ridge, where the crystals root.
      c.fillStyle = '#0d1612';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x < gw; x++) c.lineTo((x / gw) * w, (ridgeRow[x] / gh) * h);
      c.lineTo(w, h);
      c.fill();
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(3, 7, 5, 0.66)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    dirty = true;
  }

  // Walks every grain on by one step; a grain that touches the crystal freezes.
  function walk() {
    for (let i = 0; i < walkers; i++) {
      let x = wx[i];
      let y = wy[i];
      const r = rng.next();
      // A step to one of the eight neighbours, no preference but a very slight fall.
      const dx = ((r * 3) | 0) - 1;
      const r2 = rng.next();
      const dy = r2 < 0.4 ? -1 : r2 < 0.55 ? 0 : 1;
      x = (x + dx + gw) % gw;
      y += dy;
      if (y < 0 || y >= ridgeRow[x] - 0) {
        if (y < 0) respawn(i);
        continue;
      }
      if (occ[y * gw + x]) continue;
      // Touching the crystal on any of four sides freezes the grain.
      let best = 32767;
      if (x > 0 && occ[y * gw + x - 1] && occ[y * gw + x - 1] < best) best = occ[y * gw + x - 1];
      if (x < gw - 1 && occ[y * gw + x + 1] && occ[y * gw + x + 1] < best) best = occ[y * gw + x + 1];
      if (y > 0 && occ[(y - 1) * gw + x] && occ[(y - 1) * gw + x] < best) best = occ[(y - 1) * gw + x];
      if (y < gh - 1 && occ[(y + 1) * gw + x] && occ[(y + 1) * gw + x] < best) best = occ[(y + 1) * gw + x];
      if (best !== 32767) {
        place(x, y, best); // best is already path length + 1, so the new cell is one further
        respawn(i);
      } else {
        wx[i] = x;
        wy[i] = y;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) walk();
    if (dirty) {
      crystalCtx.putImageData(image, 0, 0);
      dirty = false;
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    // The crystal, with a soft gold halo.
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    ctx.filter = 'blur(' + 5 * unit + 'px)';
    ctx.drawImage(crystal, 0, 0, size.width, size.height);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(crystal, 0, 0, size.width, size.height);

    // The wandering grains near the crystal tops, faint.
    ctx.fillStyle = 'rgba(244, 232, 190, 0.5)';
    ctx.beginPath();
    const sx = size.width / gw;
    const sy = size.height / gh;
    for (let i = 0; i < walkers; i++) ctx.rect(wx[i] * sx, wy[i] * sy, 1.4 * unit, 1.4 * unit);
    ctx.fill();

    // Falling flakes, in front.
    ctx.fillStyle = 'rgb(246, 238, 204)';
    for (const f of flakes) {
      const y = ((f.y + f.v * time) % 1.06) - 0.03;
      const x = f.x + f.sway * Math.sin(time * f.f + f.p);
      ctx.globalAlpha = f.a * (0.65 + 0.35 * Math.sin(time * 0.8 + f.p));
      ctx.beginPath();
      ctx.arc(x * size.width, y * size.height, f.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () {
      return topRow < gh * 0.14; // a crystal has reached near the top of the window
    },
    cycle: 260, // seconds, in case the crystals grow too slowly to get there
  });
})();
