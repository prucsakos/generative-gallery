// Ivory Ridges March Before the Indigo Wind: a cellular automaton, read as desert dunes in
// the wind, in ivory lines on deep indigo. The ground is a grid of cells, and each cell holds
// a stack of sand slabs. On every step a slab is picked at random, lifted off its stack and
// carried a few cells downwind, where it drops onto a stack with a chance that grows with
// that stack's height, so heaps gather more sand. A slab in the lee of a taller stack is
// sheltered and stays put, and a stack that grows too steep over its neighbour sheds a slab
// down the slope. From these local rules, ripples and dunes form and march slowly downwind.
// The height of the sand is drawn as ivory contour lines on deep indigo, like a survey map.
(function () {
  'use strict';

  const DEFAULT_SEED = 2718;
  const INDIGO_TOP = '#171046';
  const INDIGO_BOTTOM = '#0a0630';
  const IVORY = [244, 236, 214];
  const COLUMNS = 150; // cells across the longer side of the window
  const HOP = 4; // cells a slab is carried each hop, downwind (to the right)
  const EVENTS_PER_FRAME = 0.35; // slab moves per frame, as a share of the cells
  const START_HEIGHT = 8; // slabs in each stack at the start
  const START_SPREAD = 1; // how much the first stacks differ at random
  const WAVES = 4; // ripples across the window at the start
  const WAVE_HEIGHT = 3; // how tall those first ripples are
  const STEEP = 2; // a stack this much higher than a neighbour sheds a slab to it
  const LEVEL_STEP = 1.1; // height between neighbouring contour lines
  const LEVELS_EACH_SIDE = 8;
  const BOLD_EVERY = 4; // every this many lines is drawn bolder, like an index contour

  // Add ?seed=<number> to the URL for a different stretch of desert.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let cols = 0;
  let rows = 0;
  let cell = 1;
  let height = null; // slabs in each stack
  let smooth = null; // the height field at the grid corners, softened for the contours
  let mean = START_HEIGHT;

  function setup(ctx, size) {
    cell = Math.max(size.width, size.height) / COLUMNS;
    cols = Math.max(24, Math.round(size.width / cell));
    rows = Math.max(24, Math.round(size.height / cell));
    height = new Int16Array(cols * rows);
    for (let i = 0; i < height.length; i++) {
      const x = i % cols;
      const y = Math.floor(i / cols);
      // Gentle ripples to begin with, bent a little along their length, plus a little chance.
      const ripple = Math.sin(((x + 6 * Math.sin(y * 0.21)) / cols) * Math.PI * 2 * WAVES);
      height[i] = START_HEIGHT + Math.round(WAVE_HEIGHT * ripple + random.range(-START_SPREAD, START_SPREAD));
    }
    smooth = new Float32Array((cols + 1) * (rows + 1));
    mean = START_HEIGHT;
  }

  function at(x, y) {
    return height[Gallery.wrap(y, rows) * cols + Gallery.wrap(x, cols)];
  }

  // Lets a stack shed a slab to a lower neighbour when it stands too steeply above it.
  function relax(x, y) {
    for (let pass = 0; pass < 3; pass++) {
      const here = at(x, y);
      let lowest = -1;
      let drop = STEEP;
      const nx = [x - 1, x + 1, x, x];
      const ny = [y, y, y - 1, y + 1];
      for (let k = 0; k < 4; k++) {
        const d = here - at(nx[k], ny[k]);
        if (d > drop) {
          drop = d;
          lowest = k;
        }
      }
      if (lowest < 0) return;
      height[Gallery.wrap(y, rows) * cols + Gallery.wrap(x, cols)]--;
      height[Gallery.wrap(ny[lowest], rows) * cols + Gallery.wrap(nx[lowest], cols)]++;
      x = nx[lowest];
      y = ny[lowest];
    }
  }

  // One slab moves: lifted from a random stack unless it is sheltered, carried downwind,
  // and dropped where the chance is highest on tall stacks.
  function moveSlab() {
    let x = Math.floor(random.next() * cols);
    let y = Math.floor(random.next() * rows);
    const here = at(x, y);
    if (here <= 0) return;
    // In the lee of a taller stack the wind does not reach.
    for (let k = 1; k <= 3; k++) {
      if (at(x - k, y) - here > k + 1) return;
    }
    height[y * cols + x]--;

    let px = x;
    let py = y;
    for (let hop = 0; hop < 12; hop++) {
      px += HOP;
      if (random.next() < 0.6) py += random.next() < 0.5 ? -1 : 1;
      const there = at(px, py);
      // Taller stacks hold more, so heaps gather sand; the chance runs from 0.35 to 0.8.
      const chance = Math.min(0.8, Math.max(0.35, 0.5 + 0.025 * (there - mean)));
      if (random.next() < chance) break;
    }
    height[Gallery.wrap(py, rows) * cols + Gallery.wrap(px, cols)]++;
    relax(x, y);
    relax(px, py);
  }

  // Softens the heights into a field at the grid corners, which the contours are traced on.
  function soften() {
    let total = 0;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const v = (at(i - 1, j - 1) + at(i, j - 1) + at(i - 1, j) + at(i, j)) * 0.25;
        smooth[j * (cols + 1) + i] = v;
        total += v;
      }
    }
    mean = total / smooth.length;
    // A few more passes of averaging, so single stray slabs do not draw tiny loops.
    for (let pass = 0; pass < 3; pass++) {
      for (let j = 1; j < rows; j++) {
        for (let i = 1; i < cols; i++) {
          const k = j * (cols + 1) + i;
          smooth[k] = smooth[k] * 0.5 + (smooth[k - 1] + smooth[k + 1] + smooth[k - cols - 1] + smooth[k + cols + 1]) * 0.125;
        }
      }
    }
  }

  function draw(ctx, size, dt, time) {
    const events = Math.round(cols * rows * EVENTS_PER_FRAME);
    for (let e = 0; e < events; e++) moveSlab();
    soften();

    Gallery.fillLinearSky(ctx, size, INDIGO_TOP, INDIGO_BOTTOM);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = -LEVELS_EACH_SIDE; k <= LEVELS_EACH_SIDE; k++) {
      const bold = k % BOLD_EVERY === 0;
      ctx.strokeStyle = 'rgba(' + IVORY[0] + ', ' + IVORY[1] + ', ' + IVORY[2] + ', ' + (bold ? 0.95 : 0.6) + ')';
      ctx.lineWidth = bold ? 1.6 : 0.9;
      Gallery.strokeContourLevel(ctx, smooth, cols, rows, cell, mean + k * LEVEL_STEP);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
