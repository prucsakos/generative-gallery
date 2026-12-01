// The Glass Turns Its Slow Molten Spirals: a cyclic cellular automaton. Each cell
// holds one of several states arranged in a ring. A cell advances to the next
// state once enough of its neighbours have already reached it, so colour fronts
// roll through the grid and curl into slow spirals, like molten glass turning
// as it cools. The palette runs through muted greens and into gold at the
// hottest front.
(function () {
  'use strict';

  const DEFAULT_SEED = 9191;
  const GRID_WIDTH = 200; // cells across; the height follows the window's shape
  const STATES = 4; // states in the ring; four give coherent rolling fronts, more stay noisy
  const THRESHOLD = 2; // neighbours ahead of a cell needed to move it on
  const STEP_EVERY = 9; // frames between automaton steps, so the spirals turn slowly
  const PALETTE = ['#1f3b2c', '#2f5139', '#3d5a3e', '#6f8b4e', '#9a9a4e', '#c9a24a', '#e6c86a'];

  // Add ?seed=<number> to the URL for a different glass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let cells = null;
  let nextCells = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let frame = 0;

  // Colour of each state, computed once from the palette.
  const stateColours = [];
  for (let s = 0; s < STATES; s++) {
    const parts = Gallery.paletteAt(PALETTE, s / (STATES - 1)).match(/\d+/g).map(Number);
    stateColours.push(parts);
  }

  function setup(ctx, size) {
    w = GRID_WIDTH;
    h = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    cells = new Uint8Array(w * h);
    nextCells = new Uint8Array(w * h);
    for (let i = 0; i < cells.length; i++) {
      cells[i] = Math.floor(random.next() * STATES);
    }
    frame = 0;

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // One step: a cell moves to the next state if enough of its eight neighbours
  // already hold that state. Edges wrap, so the spirals run across the window.
  function step() {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const state = cells[i];
        const next = (state + 1) % STATES;
        let ahead = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const j = Gallery.wrap(y + dy, h) * w + Gallery.wrap(x + dx, w);
            if (cells[j] === next) ahead++;
          }
        }
        nextCells[i] = ahead >= THRESHOLD ? next : state;
      }
    }
    const swap = cells;
    cells = nextCells;
    nextCells = swap;
  }

  function draw(ctx, size, dt, time) {
    if (frame % STEP_EVERY === 0) {
      step();
    }
    frame++;

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const colour = stateColours[cells[i]];
      data[i * 4] = colour[0];
      data[i * 4 + 1] = colour[1];
      data[i * 4 + 2] = colour[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);

    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
