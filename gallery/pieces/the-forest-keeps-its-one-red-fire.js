// The Forest Keeps Its One Red Fire: a forest-fire cellular automaton. Each cell
// is bare ground, a tree, or burning. Bare ground slowly grows trees. A tree
// catches fire when a neighbour burns, and a rare strike of lightning sets one
// alight. Fire leaves bare ground behind and the forest grows back. The palette
// is black ground, white trees that brighten with age, and one red for fire.
(function () {
  'use strict';

  const DEFAULT_SEED = 1717;
  const GRID_WIDTH = 200; // cells across; the height follows the window's shape
  const STEP_EVERY = 9; // frames between automaton steps, so the forest changes slowly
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
  let frame = 0;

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
    seedForest();

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // One step over every cell. Edges wrap, so fire can cross the window's edge.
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

  // Colour for a cell: black ground, a white tree that brightens as it ages, or
  // the one red of fire.
  function colourOf(state, age) {
    if (state === BURNING) return FIRE;
    if (state === TREE) {
      const level = Math.min(TREE_HIGH, TREE_LOW + age * TREE_AGE_RISE);
      return [level, level, level];
    }
    return GROUND;
  }

  function draw(ctx, size, dt, time) {
    if (frame % STEP_EVERY === 0) {
      step();
    }
    frame++;

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const colour = colourOf(cells[i], ages[i]);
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
