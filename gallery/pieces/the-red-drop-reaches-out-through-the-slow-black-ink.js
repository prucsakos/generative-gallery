// The Red Drop Reaches Out Through the Slow Black Ink: a Gray-Scott reaction-diffusion
// simulation, read as ink dropped in still white water. Two chemicals, U and V, spread
// across a grid and react: V feeds on U, and U is replenished, so a drop of V does not
// dissolve but creeps outward in winding black tendrils. A few drops land at the start and
// more land now and then, so new blooms push into old ones. One drop, the first, is red:
// the ink around it is red and the red slowly widens, a single colour among black and white.
(function () {
  'use strict';

  const DEFAULT_SEED = 3517;
  const CELL_BUDGET = 90000; // grid cells, shared across the window's shape
  const STEPS_PER_FRAME = 2;
  const FEED = 0.055; // these rates give branching, folding tendrils that leave the water clear
  const KILL = 0.062;
  const STRENGTH = 2.0; // how much V is brightened before it is shaded
  const DROP_EVERY = 13; // seconds between new black drops, on average
  const RED_GROW = 80; // seconds for the red to reach most of its reach
  const RED_REACH = 0.3; // red's final radius, as a fraction of the grid's short side
  const PAPER = [244, 241, 234];
  const BLACK = [12, 12, 14];
  const RED = [201, 36, 30];

  // Add ?seed=<number> to the URL for a different pool of ink.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: 2,
    seedRadiusMax: 4,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let distance = null; // each cell's distance from the red drop, in cells
  let redX = 0;
  let redY = 0;
  let nextDrop = 0;

  function smooth(a, b, v) {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // A drop of ink: a small disc of V set into the grid, wrapping at the edges.
  function dropInk(cx, cy, radius) {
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
    const grid = Gallery.gridForBudgetBySides(CELL_BUDGET, size, 2);
    const rng = Gallery.createRandom(seed);
    simulation.reset(grid.width, grid.height, rng, 0);
    const pixels = Gallery.createPixelBuffer(grid.width, grid.height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    // The red drop sits off centre; black drops fall around it.
    redX = grid.width * rng.range(0.58, 0.68);
    redY = grid.height * rng.range(0.36, 0.46);
    dropInk(redX, redY, 5);
    for (let i = 0; i < 5; i++) {
      dropInk(grid.width * rng.range(0.08, 0.92), grid.height * rng.range(0.1, 0.9), rng.range(2.5, 4.5));
    }
    distance = new Float32Array(grid.width * grid.height);
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        distance[y * grid.width + x] = Math.hypot(x - redX, y - redY);
      }
    }
    nextDrop = DROP_EVERY * 0.5;
  }

  // Shades each cell: white water where V is absent, ink where it is strong. Ink is red near
  // the first drop, in a soft disc that widens, and black everywhere else.
  function paint(width, height, time) {
    const v = simulation.v;
    const data = image.data;
    const reach = RED_REACH * Math.min(width, height);
    const radius = 9 + (reach - 9) * (1 - Math.exp(-time / RED_GROW));
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      const strength = smooth(0.05, 0.62, Math.min(1, v[i] * STRENGTH));
      if (strength <= 0) {
        data[o] = PAPER[0];
        data[o + 1] = PAPER[1];
        data[o + 2] = PAPER[2];
      } else {
        const red = 1 - smooth(0.55, 1, distance[i] / radius);
        const r = BLACK[0] + (RED[0] - BLACK[0]) * red;
        const g = BLACK[1] + (RED[1] - BLACK[1]) * red;
        const b = BLACK[2] + (RED[2] - BLACK[2]) * red;
        data[o] = PAPER[0] + (r - PAPER[0]) * strength;
        data[o + 1] = PAPER[1] + (g - PAPER[1]) * strength;
        data[o + 2] = PAPER[2] + (b - PAPER[2]) * strength;
      }
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    const dims = simulation.size();
    if (time >= nextDrop) {
      dropInk(random.range(0.08, 0.92) * dims.width, random.range(0.1, 0.9) * dims.height, random.range(2.5, 4.5));
      nextDrop = time + random.range(0.6, 1.4) * DROP_EVERY;
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) simulation.step();
    paint(dims.width, dims.height, time);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 110, // seconds before the water clears and the ink starts again, once the sheet is nearly full
    setup: setup,
    draw: draw,
  });
})();
