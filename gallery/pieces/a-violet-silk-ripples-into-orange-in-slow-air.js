// A Violet Silk Ripples into Orange in Slow Air: a Gray-Scott reaction-diffusion simulation, read as
// a silk scarf in slow air, in a sunset gradient from violet to orange. Two chemicals, U and V,
// spread across a grid and react: V feeds on U, and U is replenished. At these rates V makes
// long, winding stripes that fold and branch like the creases of cloth. The grid is half as wide
// as the window and stretched to fit, so every stripe is drawn twice as long as it is broad, the
// way folds run in a scarf. Each stripe is lit with the colour of the sunset at its height, deep
// violet at the top through rose to orange at the bottom, over a darker shade of the same, and now
// and then a soft puff of fresh V is blown in, as if a breath of air had disturbed the silk.
(function () {
  'use strict';

  const DEFAULT_SEED = 2602;
  const CELL_BUDGET = 70000; // grid cells, shared across the window's shape
  const STEPS_PER_FRAME = 4; // steps of the simulation per frame
  const SQUEEZE = 0.5; // the grid's width as a share of the window's, so stripes are drawn stretched sideways
  const FIRST_PUFFS = 22;
  const PUFF_RADIUS_MIN = 2;
  const PUFF_RADIUS_MAX = 5;
  const PUFF_EVERY = 7; // seconds between puffs of air, on average
  const FEED = 0.03; // these rates make long winding stripes
  const KILL = 0.0575;
  const STRENGTH = 2.4; // how much V is brightened before it is shaded
  const SUNSET = ['#3a1a63', '#7a3a8c', '#d65a7a', '#ff9a4c'];
  const SHADE = 0.16; // how dark the ground is, as a share of the stripe colour at the same height

  // Add ?seed=<number> to the URL for a different silk.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: PUFF_RADIUS_MIN,
    seedRadiusMax: PUFF_RADIUS_MAX,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let bright = []; // the sunset colour for each row of the grid
  let dark = []; // the shade of it used for the ground
  let nextPuff = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudgetBySides(CELL_BUDGET, { width: size.width * SQUEEZE, height: size.height }, 2);
    simulation.reset(grid.width, grid.height, Gallery.createRandom(seed), FIRST_PUFFS);
    const pixels = Gallery.createPixelBuffer(grid.width, grid.height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    bright = [];
    dark = [];
    for (let row = 0; row < grid.height; row++) {
      const c = Gallery.paletteRgb(SUNSET, row / (grid.height - 1));
      bright.push(c);
      dark.push([c[0] * SHADE, c[1] * SHADE, c[2] * SHADE]);
    }
    nextPuff = PUFF_EVERY;
  }

  // A puff of air: a soft disc of fresh V blown into the grid, wrapping at the edges.
  function puff() {
    const dims = simulation.size();
    const u = simulation.u;
    const v = simulation.v;
    const cx = random.range(0.05, 0.95) * dims.width;
    const cy = random.range(0.05, 0.95) * dims.height;
    const radius = random.range(PUFF_RADIUS_MIN, PUFF_RADIUS_MAX);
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

  // Colours each cell: the dark shade of the sunset at its height where V is absent, and the full
  // colour where the stripe is strong.
  function paint(width, height) {
    const v = simulation.v;
    const data = image.data;
    for (let y = 0; y < height; y++) {
      const b = bright[y];
      const d = dark[y];
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const s = Math.min(1, v[i] * STRENGTH);
        const o = i * 4;
        data[o] = d[0] + (b[0] - d[0]) * s;
        data[o + 1] = d[1] + (b[1] - d[1]) * s;
        data[o + 2] = d[2] + (b[2] - d[2]) * s;
        data[o + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    if (time >= nextPuff) {
      puff();
      nextPuff = time + random.range(0.6, 1.4) * PUFF_EVERY;
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      simulation.step();
    }
    const dims = simulation.size();
    paint(dims.width, dims.height);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
