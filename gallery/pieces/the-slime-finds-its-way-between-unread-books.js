// The Slime Finds Its Way Between Unread Books: a slime mold simulation, where
// agents follow and reinforce fading trails, in warm earth tones. Thousands of
// agents crawl across a grid. Each one senses the trail ahead, ahead-left and
// ahead-right, turns toward the strongest, and lays down more trail as it moves.
// The trail spreads a little and fades, so paths that many agents share grow
// strong and paths nobody uses disappear. Rows of book spines stand on faint
// shelves and give off a steady scent, so the agents are drawn to them and the
// strong paths grow into veins that join one book to the next, like readers who
// never open them. The trail is shaded from umber to ochre to cream.
// The simulation steps on a fixed 60 Hz clock, and each frame is painted between the
// last two steps, so the veins grow at the same pace and glide at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 3399;
  const CELL_BUDGET = 28000; // grid cells, shared across the window's shape
  const AGENTS = 2800;
  const SPEED = 0.9; // cells an agent moves per step
  const SENSE_DISTANCE = 7; // cells ahead that an agent reads the trail
  const SENSE_ANGLE = 0.8; // radians to either side
  const TURN = 0.5; // radians an agent turns toward the stronger trail
  const JITTER = 0.14; // random wobble in an agent's heading, in radians
  const DEPOSIT = 0.4; // trail an agent lays down each step
  const STEPS_PER_SECOND = 60; // the pace the piece was tuned at: one step per 60 Hz frame
  const MAX_STEPS = 6; // most steps in one frame, so a slow frame cannot spiral
  const DECAY = 0.9; // share of the trail left after each step; a longer memory collapses the web into bands
  const SCENT = 0.08; // trail a book adds each step to the cells it covers; more makes the books glow in blobs
  const SHELF_COUNT = 5;
  const BOOK_FILL = 0.55; // share of each shelf's length covered by books
  const GROUND = '#1a110c';
  const SHELF_RULE = 'rgba(231, 188, 128, 0.16)';
  const PALETTE = ['#1a110c', '#4a2c1c', '#8a5430', '#c98a4e', '#ecc58c', '#faedd2'];
  const SPINES = ['#6b3a26', '#8c5a34', '#a8703c', '#5a3a2a', '#b88652'];

  // Add ?seed=<number> to the URL for a different library.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let trail = null;
  let spread = null;
  let before = null; // the trail before the last step, for painting between steps
  const stepTicker = Gallery.createTicker(STEPS_PER_SECOND);
  let scent = null; // 1 in the cells a book covers
  let agents = null; // x, y, heading for each agent, three numbers each
  let books = []; // { u0, u1, v0, v1, colour }, as fractions of the window
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;

  // Sets the books on the shelves: each shelf is a row, with books of varying width
  // and height standing on it, and gaps between.
  function placeBooks() {
    books = [];
    for (let s = 0; s < SHELF_COUNT; s++) {
      const shelfV = (s + 1) / (SHELF_COUNT + 1);
      let u = 0.04;
      while (u < 0.96) {
        const width = random.range(0.012, 0.028);
        const height = random.range(0.05, 0.1);
        if (random.next() < BOOK_FILL) {
          books.push({
            u0: u,
            u1: Math.min(0.96, u + width),
            v0: shelfV - height,
            v1: shelfV,
            colour: random.pick(SPINES),
          });
        }
        u += width + random.range(0, 0.012);
      }
    }
  }

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(CELL_BUDGET, size, 40);
    w = grid.width;
    h = grid.height;
    trail = new Float32Array(w * h);
    spread = new Float32Array(w * h);
    before = new Float32Array(w * h);
    stepTicker.reset();
    scent = new Uint8Array(w * h);
    placeBooks();
    for (const b of books) {
      for (let y = Math.floor(b.v0 * h); y < Math.ceil(b.v1 * h); y++) {
        for (let x = Math.floor(b.u0 * w); x < Math.ceil(b.u1 * w); x++) {
          if (x >= 0 && x < w && y >= 0 && y < h) scent[y * w + x] = 1;
        }
      }
    }

    agents = new Float32Array(AGENTS * 3);
    for (let i = 0; i < AGENTS; i++) {
      agents[i * 3] = random.range(0, w);
      agents[i * 3 + 1] = random.range(0, h);
      agents[i * 3 + 2] = random.range(0, Math.PI * 2);
    }

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = Gallery.paletteTable(PALETTE, 256);
  }

  // The trail at a point ahead of an agent, with the grid wrapping at its edges.
  function sample(x, y) {
    const ix = Gallery.wrap(Math.floor(x), w);
    const iy = Gallery.wrap(Math.floor(y), h);
    return trail[iy * w + ix];
  }

  // One step: every agent reads the trail ahead, turns toward the strongest, moves
  // on, and lays down trail. Then the trail spreads a little and fades.
  function step() {
    for (let i = 0; i < AGENTS; i++) {
      let x = agents[i * 3];
      let y = agents[i * 3 + 1];
      let heading = agents[i * 3 + 2];

      const ahead = sample(x + Math.cos(heading) * SENSE_DISTANCE, y + Math.sin(heading) * SENSE_DISTANCE);
      const left = sample(
        x + Math.cos(heading - SENSE_ANGLE) * SENSE_DISTANCE,
        y + Math.sin(heading - SENSE_ANGLE) * SENSE_DISTANCE
      );
      const right = sample(
        x + Math.cos(heading + SENSE_ANGLE) * SENSE_DISTANCE,
        y + Math.sin(heading + SENSE_ANGLE) * SENSE_DISTANCE
      );
      if (ahead >= left && ahead >= right) {
        // Keep going straight.
      } else if (left > right) {
        heading -= TURN;
      } else {
        heading += TURN;
      }
      heading += (random.next() - 0.5) * JITTER * 2;

      x = (x + Math.cos(heading) * SPEED + w) % w;
      y = (y + Math.sin(heading) * SPEED + h) % h;
      agents[i * 3] = x;
      agents[i * 3 + 1] = y;
      agents[i * 3 + 2] = heading;
      trail[Math.floor(y) * w + Math.floor(x)] += DEPOSIT;
    }

    // Spread each cell over its eight neighbours, fade it, and let the books give off scent.
    for (let y = 0; y < h; y++) {
      const up = ((y - 1 + h) % h) * w;
      const row = y * w;
      const down = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const left = (x - 1 + w) % w;
        const right = (x + 1) % w;
        const sum =
          trail[up + left] + trail[up + x] + trail[up + right] +
          trail[row + left] + trail[row + x] * 2 + trail[row + right] +
          trail[down + left] + trail[down + x] + trail[down + right];
        let value = (sum / 10) * DECAY;
        if (scent[row + x]) value += SCENT;
        spread[row + x] = value > 6 ? 6 : value;
      }
    }
    const swap = trail;
    trail = spread;
    spread = swap;
  }

  // The faint shelves and the book spines, drawn over the trail.
  function drawLibrary(ctx, size) {
    ctx.strokeStyle = SHELF_RULE;
    ctx.lineWidth = 1;
    for (let s = 1; s <= SHELF_COUNT; s++) {
      const y = Math.round((s / (SHELF_COUNT + 1)) * size.height) + 0.5;
      ctx.beginPath();
      ctx.moveTo(size.width * 0.03, y);
      ctx.lineTo(size.width * 0.97, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.5;
    for (const b of books) {
      ctx.fillStyle = b.colour;
      ctx.fillRect(b.u0 * size.width, b.v0 * size.height, (b.u1 - b.u0) * size.width, (b.v1 - b.v0) * size.height);
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    const steps = Math.min(stepTicker.ticks(dt), MAX_STEPS);
    for (let n = 0; n < steps; n++) {
      if (n === steps - 1) before.set(trail);
      step();
    }
    const mix = stepTicker.fraction();

    // The trail, shaded from umber through ochre to cream, painted between the last two steps.
    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const value = before[i] + (trail[i] - before[i]) * mix;
      const strength = Math.min(1, value * 0.5);
      const c = lut[Math.floor(strength * 255)];
      data[i * 4] = c[0];
      data[i * 4 + 1] = c[1];
      data[i * 4 + 2] = c[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);

    drawLibrary(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
