// The Plum Orchard Seeds Its Copper Blossom Row by Row: a Gray-Scott reaction-diffusion
// simulation, read as an orchard in bloom at night. Two chemicals, U and V, spread over a grid and
// react: V feeds on U, and U is replenished. With these rates a drop of V does not creep as a
// tendril, it divides: each spot swells, pinches in two, and its daughters push apart until the
// whole sheet is a lattice of spots, near-regular, like trees planted in rows. Each spot is shaded
// as a blossom: a rim of plum, a body of burgundy, a heart of brushed copper (fine horizontal
// streaks that catch the light) with a pale core. The sky behind is a plum night with a faint
// moon, and a few copper petals drift down.
(function () {
  'use strict';

  const DEFAULT_SEED = 8206;
  const TAU = Math.PI * 2;
  const CELL_BUDGET = 130000; // grid cells, shared across the window's shape
  const THUMB_BUDGET = 40000;
  const STEPS_PER_FRAME = 2;
  const FEED = 0.039; // these rates give spots that divide and fill the sheet
  const KILL = 0.058;
  const DROP_EVERY = 6; // seconds between new seeds of bloom, on average, until the sheet is full
  const PETALS = 150;

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const thumb = document.documentElement.classList.contains('is-thumb');
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: 2,
    seedRadiusMax: 4,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let streak = null; // the brushed grain, one value per grid row, with a slow drift along it
  let streakPhase = null;
  let sky = null;
  let veil = null;
  let petals = [];
  let nextDrop = 0;
  let unit = 1;

  // The blossom colours: from the plum rim to the pale heart, 256 steps.
  const STOPS = [
    [0.0, [92, 28, 76]],
    [0.3, [148, 34, 72]],
    [0.62, [208, 118, 74]],
    [0.85, [236, 164, 104]],
    [1.0, [255, 226, 184]],
  ];
  const BLOOM = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 1;
    while (k < STOPS.length - 1 && t > STOPS[k][0]) k++;
    const a = STOPS[k - 1];
    const b = STOPS[k];
    const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    for (let c = 0; c < 3; c++) BLOOM[i * 3 + c] = a[1][c] + (b[1][c] - a[1][c]) * f;
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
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

  // A drop of V: a small disc set into the grid, wrapping at the edges.
  function dropBloom(cx, cy, radius) {
    const dims = simulation.size();
    const u = simulation.u;
    const v = simulation.v;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = Gallery.wrap(y, dims.height) * dims.width + Gallery.wrap(x, dims.width);
        v[i] = 1;
        u[i] = 0.5;
      }
    }
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const grid = Gallery.gridForBudgetBySides(thumb ? THUMB_BUDGET : CELL_BUDGET, size, 2);
    const rng = Gallery.createRandom(seed);
    simulation.reset(grid.width, grid.height, rng, 0);
    const pixels = Gallery.createPixelBuffer(grid.width, grid.height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    for (let i = 0; i < 9; i++) {
      dropBloom(grid.width * rng.range(0.08, 0.92), grid.height * rng.range(0.1, 0.9), rng.range(2.5, 4.5));
    }
    nextDrop = DROP_EVERY * 0.6;

    streak = new Float32Array(grid.height);
    streakPhase = new Float32Array(grid.height);
    for (let y = 0; y < grid.height; y++) {
      streak[y] = 0.8 + 0.4 * rng.next();
      streakPhase[y] = rng.range(0, TAU);
    }

    petals = [];
    for (let i = 0; i < (thumb ? 40 : PETALS); i++) {
      petals.push({
        x: rng.next(),
        y: rng.next(),
        v: rng.range(0.006, 0.016), // heights per second
        sway: rng.range(0.01, 0.03),
        f: rng.range(0.3, 0.9),
        p: rng.range(0, TAU),
        r: rng.range(1.4, 3.6),
        a: rng.range(0.3, 0.75),
      });
    }

    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(10, 2, 10, 0)');
      v.addColorStop(1, 'rgba(10, 2, 10, 0.62)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    sky = layer(ctx, function (c) {
      // A faint moon, high and to the right, glowing through the plum.
      const m = c.createRadialGradient(w * 0.8, h * 0.16, 0, w * 0.8, h * 0.16, Math.max(w, h) * 0.45);
      m.addColorStop(0, 'rgba(255, 190, 170, 0.22)');
      m.addColorStop(0.3, 'rgba(200, 90, 120, 0.09)');
      m.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = m;
      c.fillRect(0, 0, w, h);
    });
  }

  // Shades every cell. Where V is absent: the night ground, plum above, near black below.
  // Where V is strong: a blossom, lit from the upper left, with brushed grain in its copper.
  function paint(width, height) {
    const v = simulation.v;
    const data = image.data;
    for (let y = 0; y < height; y++) {
      const yf = y / height;
      // The night ground: plum at the top fading to deep burgundy-black.
      const gr = 40 - 30 * yf;
      const gg = 13 - 10 * yf;
      const gb = 36 - 26 * yf;
      const row = y * width;
      const grain = streak[y];
      const gp = streakPhase[y];
      for (let x = 0; x < width; x++) {
        const i = row + x;
        const o = i * 4;
        // In these rates the sheet fills with V and the blossoms are the holes in it.
        const s = clamp(1 - v[i] / 0.3, 0, 1.15);
        const a = smooth(0.08, 0.5, s);
        if (a <= 0) {
          data[o] = gr;
          data[o + 1] = gg;
          data[o + 2] = gb;
        } else {
          // Light from the upper left: the slope of V toward the left is bright.
          const left = x > 0 ? v[i - 1] : v[i];
          const right = x < width - 1 ? v[i + 1] : v[i];
          const up = y > 0 ? v[i - width] : v[i];
          const down = y < height - 1 ? v[i + width] : v[i];
          const slope = (right - left + (down - up)) * 2.4;
          const lit = clamp(s + slope * 0.5, 0, 1);
          const k = ((lit * 255) | 0) * 3;
          // The brushed grain: horizontal streaks that ride on the copper highlights.
          const brush = grain * (0.88 + 0.12 * Math.sin(x * 0.09 + gp));
          const cop = smooth(0.4, 0.8, lit);
          const f = 1 + (brush - 1) * (0.4 + 0.9 * cop);
          data[o] = gr + (clamp(BLOOM[k] * f, 0, 255) - gr) * a;
          data[o + 1] = gg + (clamp(BLOOM[k + 1] * f, 0, 255) - gg) * a;
          data[o + 2] = gb + (clamp(BLOOM[k + 2] * f, 0, 255) - gb) * a;
        }
        data[o + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    const dims = simulation.size();
    if (time >= nextDrop) {
      dropBloom(random.range(0.06, 0.94) * dims.width, random.range(0.08, 0.92) * dims.height, random.range(2.5, 4.5));
      nextDrop = time + random.range(0.6, 1.4) * DROP_EVERY;
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) simulation.step();
    paint(dims.width, dims.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    Gallery.drawStretched(ctx, offscreen, size, true);

    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // Petals: small copper ellipses drifting down and swaying, each lit a little.
    ctx.fillStyle = 'rgb(236, 160, 100)';
    for (const p of petals) {
      const y = ((p.y + p.v * time) % 1.08) - 0.04;
      const x = p.x + p.sway * Math.sin(time * p.f + p.p);
      ctx.globalAlpha = p.a * (0.7 + 0.3 * Math.sin(time * 0.9 + p.p));
      ctx.beginPath();
      ctx.ellipse(x * size.width, y * size.height, p.r * unit, p.r * unit * 0.55, time * p.f * 0.6 + p.p, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 170, // seconds before the orchard fades and seeds itself again, once the sheet is full
    setup: setup,
    draw: draw,
  });
})();
