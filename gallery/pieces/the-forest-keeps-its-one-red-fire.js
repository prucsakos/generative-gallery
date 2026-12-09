// The Forest Keeps Its One Red Fire: a forest-fire cellular automaton. Each cell
// is bare ground, a tree, or burning. Bare ground slowly grows trees. A tree
// catches fire when a neighbour burns, and a rare strike of lightning sets one
// alight. Fire leaves bare ground behind and the forest grows back. The palette
// is black ground, white trees that brighten with age, and one red for fire.
//
// The automaton steps on a fixed 60 Hz clock, so it keeps its pace at any refresh
// rate. Each frame shows growing and ageing trees part way from their last
// colour to their new one, so the forest grows smoothly rather than in jumps.
// Fire still flares and goes out on the step, so its red stays full.
(function () {
  'use strict';

  const DEFAULT_SEED = 1717;
  const GRID_WIDTH = 200; // cells across; the height follows the window's shape
  const STEP_EVERY = 9; // ticks of a 60 Hz clock between automaton steps, so the forest changes slowly
  const GROW = 0.06; // chance per step that bare ground next to a tree becomes a tree, so forests clump
  const SPREAD = 0.55; // chance per step that a tree next to a burning cell catches fire, so fronts stay round
  const LIGHTNING = 0.000002; // chance per cell per step that lightning sets a tree alight
  const GROUND = [10, 10, 11];
  const TREE_LOW = 110; // grey level of a young tree
  const TREE_HIGH = 226; // grey level of an old tree
  const TREE_AGE_RISE = 2; // how much brighter a tree gets each step it lives
  const FIRE = [214, 38, 30]; // the one red
  const EMPTY = 0;
  const TREE = 1;
  const BURNING = 2;

  // Add ?seed=<number> to the URL for a different forest.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let cells = null;
  let nextCells = null;
  let ages = null;
  let nextAges = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let frame = 0; // ticks of the 60 Hz clock since setup
  const ticker = Gallery.createTicker(60);
  const from = [0, 0, 0];
  const to = [0, 0, 0];

  // A forest that is already partly grown, so the first frames are not bare.
  function seedForest() {
    for (let i = 0; i < cells.length; i++) {
      if (random.next() < 0.3) {
        cells[i] = TREE;
        ages[i] = Math.floor(random.range(0, 60));
      }
    }
  }

  function setup(ctx, size) {
    w = GRID_WIDTH;
    h = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    cells = new Uint8Array(w * h);
    nextCells = new Uint8Array(w * h);
    ages = new Uint8Array(w * h);
    nextAges = new Uint8Array(w * h);
    frame = 0;
    ticker.reset();
    seedForest();
    // The first step happens at once, as it did on the first frame before.
    step();

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // One step over every cell. Edges wrap, so fire can cross the window's edge.
  // After the swap, nextCells and nextAges hold the step before, for blending.
  function step() {
    for (let y = 0; y < h; y++) {
      const up = Gallery.wrap(y - 1, h) * w;
      const row = y * w;
      const down = Gallery.wrap(y + 1, h) * w;
      for (let x = 0; x < w; x++) {
        const left = Gallery.wrap(x - 1, w);
        const right = Gallery.wrap(x + 1, w);
        const i = row + x;
        const state = cells[i];
        let next = state;
        let age = 0;

        // Counts burning and tree neighbours among all eight around the cell.
        let burningNear = 0;
        let treesNear = 0;
        const rows = [up, row, down];
        const columns = [left, x, right];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            if (r === 1 && c === 1) continue;
            const s = cells[rows[r] + columns[c]];
            if (s === BURNING) burningNear++;
            else if (s === TREE) treesNear++;
          }
        }

        if (state === BURNING) {
          next = EMPTY;
        } else if (state === TREE) {
          const caught =
            (burningNear > 0 && random.next() < SPREAD) || random.next() < LIGHTNING;
          if (caught) {
            next = BURNING;
          } else {
            age = Math.min(255, ages[i] + 1);
          }
        } else if (treesNear > 0 && random.next() < GROW) {
          next = TREE;
        }

        nextCells[i] = next;
        nextAges[i] = age;
      }
    }
    const swapCells = cells;
    cells = nextCells;
    nextCells = swapCells;
    const swapAges = ages;
    ages = nextAges;
    nextAges = swapAges;
  }

  // Colour for a cell, written into `out`: black ground, a white tree that
  // brightens as it ages, or the one red of fire.
  function colourInto(out, state, age) {
    if (state === BURNING) {
      out[0] = FIRE[0];
      out[1] = FIRE[1];
      out[2] = FIRE[2];
    } else if (state === TREE) {
      const level = Math.min(TREE_HIGH, TREE_LOW + age * TREE_AGE_RISE);
      out[0] = level;
      out[1] = level;
      out[2] = level;
    } else {
      out[0] = GROUND[0];
      out[1] = GROUND[1];
      out[2] = GROUND[2];
    }
  }

  function draw(ctx, size, dt, time) {
    // One step every STEP_EVERY ticks of the 60 Hz clock, whatever the refresh rate.
    for (let n = ticker.ticks(dt); n > 0; n--) {
      frame++;
      if (frame % STEP_EVERY === 0) step();
    }
    // How far the clock is from the last step to the next, from 0 to 1.
    const mixAt = Math.min(1, ((frame % STEP_EVERY) + ticker.fraction()) / STEP_EVERY);

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      colourInto(to, cells[i], ages[i]);
      // Fire is never blended: a burning cell lives one step, and blended it would
      // only ever show a dull part of the one red. It flares and goes out at once.
      const mix = cells[i] === BURNING || nextCells[i] === BURNING ? 1 : mixAt;
      colourInto(from, nextCells[i], nextAges[i]);
      data[i * 4] = from[0] + (to[0] - from[0]) * mix;
      data[i * 4 + 1] = from[1] + (to[1] - from[1]) * mix;
      data[i * 4 + 2] = from[2] + (to[2] - from[2]) * mix;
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
