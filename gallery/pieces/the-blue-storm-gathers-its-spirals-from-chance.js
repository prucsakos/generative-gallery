// The Blue Storm Gathers Its Spirals from Chance: a cellular automaton, read as a storm gathering, in
// deep blues with one warm accent. Every cell of a grid is resting, flashing or recovering. A
// resting cell flashes if any neighbour is flashing; a flashing cell goes dark and begins to
// recover; and a recovering cell counts through a few steps of recovery, deaf to its neighbours,
// before it rests again. The grid starts as pure chance, a scatter of cells at random stages, but the
// rule is enough to draw it into order: flashes spread as rings, rings meet and break against the
// cells still recovering, and the broken ends curl into spirals that turn, hold and crowd one
// another like the arms of a storm closing round its eye. The flash itself is amber, the one
// warm colour, a thin lightning along the front of every wave, and the recovery trails behind it
// through the deep blues, from bright to dark. When the storm has settled the piece fades and a new
// storm begins from chance.
(function () {
  'use strict';

  const DEFAULT_SEED = 6044;
  const CELL_BUDGET = 52000; // grid cells, shared across the window's shape
  const STATES = 9; // 0 rests, 1 flashes, and 2 to 8 recover, counting up until the cell rests again
  const AWAKE = 0.18; // the share of cells that start flashing or recovering, the rest at rest
  const SPARK_EVERY = 40; // steps between sparks that flash one cell, so the storm never dies out
  const FRAMES_PER_STEP = 2; // the automaton steps once every this many frames, so the storm gathers slowly
  const SKY = ['#9cc0f4', '#4a82dc', '#2352a8', '#13306e', '#0a1840', '#060d26']; // from the bright afterglow down to deep dark
  const REST = [4, 8, 22];
  const AMBER = [255, 188, 96];

  // Add ?seed=<number> to the URL for a different storm.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let cells = null;
  let next = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let colours = [];
  let frames = 0;
  let steps = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(CELL_BUDGET, size, 40);
    w = grid.width;
    h = grid.height;
    cells = new Uint8Array(w * h);
    next = new Uint8Array(w * h);
    for (let i = 0; i < cells.length; i++) {
      cells[i] = random.next() < AWAKE ? 1 + Math.floor(random.next() * (STATES - 1)) : 0;
    }
    frames = 0;
    steps = 0;
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    // One colour for each state: resting is deep dark, flashing is amber, and recovery is a ramp of
    // blues from bright afterglow down to dark.
    colours = [REST, AMBER];
    for (let k = 2; k < STATES; k++) colours.push(Gallery.paletteRgb(SKY, (k - 2) / (STATES - 3)));
  }

  // One step of the automaton, with the edges wrapping.
  function step() {
    steps++;
    for (let y = 0; y < h; y++) {
      const up = Gallery.wrap(y - 1, h) * w;
      const row = y * w;
      const down = Gallery.wrap(y + 1, h) * w;
      for (let x = 0; x < w; x++) {
        const left = x === 0 ? w - 1 : x - 1;
        const right = x === w - 1 ? 0 : x + 1;
        const state = cells[row + x];
        if (state === 0) {
          // A resting cell flashes if any of its eight neighbours is flashing.
          const lit =
            cells[up + left] === 1 || cells[up + x] === 1 || cells[up + right] === 1 ||
            cells[row + left] === 1 || cells[row + right] === 1 ||
            cells[down + left] === 1 || cells[down + x] === 1 || cells[down + right] === 1;
          next[row + x] = lit ? 1 : 0;
        } else {
          // A flashing or recovering cell moves on one stage, and rests after the last.
          next[row + x] = state === STATES - 1 ? 0 : state + 1;
        }
      }
    }
    if (steps % SPARK_EVERY === 0) next[Math.floor(random.next() * next.length)] = 1;
    const swap = cells;
    cells = next;
    next = swap;
  }

  function draw(ctx, size, dt, time) {
    frames++;
    if (frames % FRAMES_PER_STEP === 0) step();
    const data = image.data;
    for (let i = 0; i < cells.length; i++) {
      const c = colours[cells[i]];
      const o = i * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
