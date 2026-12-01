// Teal Ink Spreads Its Pale Coral Through the Dark: a Gray-Scott reaction-diffusion simulation,
// read as ink dropped in water, in charcoal with teal and pale silver. Two chemicals, U and V,
// spread across a grid and react: V feeds on U, and U is replenished. At these rates a drop of V
// does not simply dissolve but grows outward in branching, folding ridges, like ink creeping
// through still water. Every so often another drop lands somewhere new, so fresh blooms push
// into the old ones and the pattern is never finished. The strength of V is shaded from charcoal
// through teal to pale silver, so the thickest ink glows silver.
(function () {
  'use strict';

  const DEFAULT_SEED = 8764;
  const CELL_BUDGET = 78000; // grid cells, shared across the window's shape
  const STEPS_PER_FRAME = 4; // steps of the simulation per frame
  const FIRST_DROPS = 7; // drops in the water at the start
  const DROP_RADIUS_MIN = 2;
  const DROP_RADIUS_MAX = 4;
  const DROP_EVERY = 9; // seconds between new drops, on average
  const FEED = 0.055; // these rates make branching coral
  const KILL = 0.062;
  const STRENGTH = 2.0; // how much V is brightened before it is shaded
  const CHARCOAL = [18, 22, 24];
  const PALETTE = ['#12171a', '#18292c', '#1f4b50', '#2d8386', '#7dbcbc', '#e2ecec'];

  // Add ?seed=<number> to the URL for a different pool of ink.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: DROP_RADIUS_MIN,
    seedRadiusMax: DROP_RADIUS_MAX,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;
  let nextDrop = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudgetBySides(CELL_BUDGET, size, 2);
    simulation.reset(grid.width, grid.height, Gallery.createRandom(seed), FIRST_DROPS);
    const pixels = Gallery.createPixelBuffer(grid.width, grid.height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = Gallery.paletteTable(PALETTE, 256);
    nextDrop = DROP_EVERY;
  }

  // A new drop of ink: a small disc of V set into the grid, wrapping at the edges.
  function dropInk() {
    const dims = simulation.size();
    const u = simulation.u;
    const v = simulation.v;
    const cx = random.range(0.1, 0.9) * dims.width;
    const cy = random.range(0.1, 0.9) * dims.height;
    const radius = random.range(DROP_RADIUS_MIN, DROP_RADIUS_MAX);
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

  // Colours each cell by the strength of V: charcoal where it is absent, then teal, then silver.
  function paint(width, height) {
    const v = simulation.v;
    const data = image.data;
    for (let i = 0; i < width * height; i++) {
      const strength = Math.min(1, v[i] * STRENGTH);
      const c = strength < 0.04 ? CHARCOAL : lut[Math.floor(strength * 255)];
      const o = i * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    if (time >= nextDrop) {
      dropInk();
      nextDrop = time + random.range(0.6, 1.4) * DROP_EVERY;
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
    cycle: 140, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
