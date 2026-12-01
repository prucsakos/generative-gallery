// Violet Spines Fade to Orange Along the Unread Shelf: a Gray-Scott reaction-diffusion simulation, read as
// a library of unread books, in a sunset gradient from violet to orange. Two chemicals, U and V,
// spread across a grid and react: V feeds on U, and U is replenished. At these rates V makes
// long, winding stripes. The grid is half as tall as the window and stretched to fit, so every
// stripe is drawn twice as tall as it is broad, like the spines of books standing close together. The
// stripes are lit with the colour of the sunset along the shelf, deep violet at the left through
// rose to orange at the right, over a darker shade of the same, and dark shelf boards run across
// the window, five rows of books one above another. Now and then a small puff of fresh V is blown in,
// as if a book had been taken down and put back. When the shelves are full the piece fades and the
// spines grow again.
(function () {
  'use strict';

  const DEFAULT_SEED = 3318;
  const CELL_BUDGET = 70000; // grid cells, shared across the window's shape
  const STEPS_PER_FRAME = 4; // steps of the simulation per frame
  const SQUEEZE = 0.5; // the grid's height as a share of the window's, so stripes are drawn stretched upward
  const FIRST_PUFFS = 24;
  const PUFF_RADIUS_MIN = 2;
  const PUFF_RADIUS_MAX = 5;
  const PUFF_EVERY = 8; // seconds between puffs, on average
  const FEED = 0.03; // these rates make long winding stripes
  const KILL = 0.0575;
  const STRENGTH = 2.4; // how much V is brightened before it is shaded
  const SUNSET = ['#3a1a63', '#7a3a8c', '#d65a7a', '#ff9a4c'];
  const SHADE = 0.14; // how dark the ground is, as a share of the stripe colour in the same column
  const SHELVES = 5;
  const BOARD = 'rgba(8, 4, 12, 0.92)';
  const BOARD_EDGE = 'rgba(255, 154, 76, 0.28)';

  // Add ?seed=<number> to the URL for a different shelf.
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
  let bright = []; // the sunset colour for each column of the grid
  let dark = []; // the shade of it used for the ground
  let nextPuff = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudgetBySides(CELL_BUDGET, { width: size.width, height: size.height * SQUEEZE }, 2);
    simulation.reset(grid.width, grid.height, Gallery.createRandom(seed), FIRST_PUFFS);
    const pixels = Gallery.createPixelBuffer(grid.width, grid.height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    bright = [];
    dark = [];
    for (let x = 0; x < grid.width; x++) {
      const c = Gallery.paletteRgb(SUNSET, x / (grid.width - 1));
      bright.push(c);
      dark.push([c[0] * SHADE, c[1] * SHADE, c[2] * SHADE]);
    }
    nextPuff = PUFF_EVERY;
  }

  // A puff of fresh V blown into the grid, wrapping at the edges.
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

  // Colours each cell: the dark shade of the sunset in its column where V is absent, and the full
  // colour where the stripe is strong.
  function paint(width, height) {
    const v = simulation.v;
    const data = image.data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const b = bright[x];
        const d = dark[x];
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

  // Dark shelf boards across the window, with a thin warm edge, so the stripes read as rows of books.
  function drawShelves(ctx, size) {
    const row = size.height / SHELVES;
    const thick = Math.max(6, size.height * 0.018);
    for (let s = 1; s <= SHELVES; s++) {
      const y = s * row - thick;
      ctx.fillStyle = BOARD;
      ctx.fillRect(0, y, size.width, thick);
      ctx.fillStyle = BOARD_EDGE;
      ctx.fillRect(0, y, size.width, 1);
    }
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
    drawShelves(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
