// The Lake Remembers Each Falling Drop: a Greenberg-Hastings cellular automaton,
// an excitable medium that behaves like still water taking rain. Each cell is
// at rest, excited, or recovering. A resting cell becomes excited when a
// neighbour is excited, then passes through a slow recovery before it rests
// again. Each raindrop excites a small patch, and rings spread outward from it.
// Fresh rings are gold, and they cool back into deep green as the lake recovers.
(function () {
  'use strict';

  const DEFAULT_SEED = 8080;
  const GRID_WIDTH = 220; // cells across; the height follows the window's shape
  const STATES = 16; // 0 rest, 1 excited, 2 to 15 recovering, so each ring cools gradually
  const STEP_EVERY = 10; // frames between automaton steps, so the rings move slowly
  const DROP_EVERY = 120; // frames between raindrops, sparse enough that rings stay distinct
  const DROP_RADIUS = 2; // cells
  const REST = [22, 51, 40];
  const REACH = 2.2; // a resting cell is excited by excited cells within this many cells, so fronts stay round

  // Offsets of every neighbour within REACH, leaving out the cell itself.
  const OFFSETS = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if ((dx !== 0 || dy !== 0) && dx * dx + dy * dy <= REACH * REACH) {
        OFFSETS.push([dx, dy]);
      }
    }
  }
  // Gold for a fresh ring, cooling through olive and moss into deep green.
  const RING_PALETTE = ['#e6c86a', '#c9a24a', '#9a9a4e', '#6f8b4e', '#4a6b44', '#2f4f3c'];

  // Add ?seed=<number> to the URL for a different rain.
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

  // Colour for each state, computed once: index 0 is the resting water.
  const stateColours = [];
  for (let s = 0; s < STATES; s++) {
    if (s === 0) {
      stateColours.push(REST);
    } else {
      const t = (s - 1) / (STATES - 2);
      const parts = Gallery.paletteAt(RING_PALETTE, t).match(/\d+/g).map(Number);
      stateColours.push(parts);
    }
  }

  const wrap = Gallery.wrap;

  // A raindrop: a small disc of cells excited at once.
  function dropRain() {
    const cx = random.range(0, w);
    const cy = random.range(0, h);
    for (let y = Math.floor(cy - DROP_RADIUS); y <= Math.ceil(cy + DROP_RADIUS); y++) {
      for (let x = Math.floor(cx - DROP_RADIUS); x <= Math.ceil(cx + DROP_RADIUS); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > DROP_RADIUS * DROP_RADIUS) continue;
        cells[wrap(y, h) * w + wrap(x, w)] = 1;
      }
    }
  }

  function setup(ctx, size) {
    w = GRID_WIDTH;
    h = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    cells = new Uint8Array(w * h);
    nextCells = new Uint8Array(w * h);
    frame = 0;
    dropRain();

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // One step over every cell. Edges wrap, so rings pass smoothly across them.
  function step() {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const s = cells[i];
        let next;
        if (s === 0) {
          let excited = false;
          for (let k = 0; k < OFFSETS.length && !excited; k++) {
            const j = wrap(y + OFFSETS[k][1], h) * w + wrap(x + OFFSETS[k][0], w);
            if (cells[j] === 1) excited = true;
          }
          next = excited ? 1 : 0;
        } else {
          next = (s + 1) % STATES;
        }
        nextCells[i] = next;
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
    if (frame % DROP_EVERY === 0 && frame > 0) {
      dropRain();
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
