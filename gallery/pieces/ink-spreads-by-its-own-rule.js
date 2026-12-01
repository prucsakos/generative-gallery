// Ink Spreads by Its Own Rule: a cellular automaton that behaves like ink in
// water. Each cell is either inked or clear, and each step it becomes inked
// when enough of its neighbours are, and clears when too few are. The result
// is soft blots that grow, bend and erode. Fresh ink shows as the warm accent,
// and as it ages it cools through the blues of deep water.
(function () {
  'use strict';

  const DEFAULT_SEED = 6161;
  const GRID_WIDTH = 200; // cells across; the height follows the window's shape
  const STEP_EVERY = 4; // frames between automaton steps, so it moves slowly
  const DROP_EVERY = 45; // frames between new drops of ink
  const DROP_RADIUS = 5; // cells
  const BIRTH = [5, 6, 7, 8]; // a clear cell with this many inked neighbours becomes inked
  const SURVIVE = [4, 5, 6, 7, 8]; // an inked cell with this many inked neighbours stays inked
  const WATER_TOP = [6, 14, 34];
  const WATER_BOTTOM = [12, 30, 66];
  const BLUE = [40, 84, 150];
  const WARM = [240, 150, 80];
  const FRESH_AGE = 4; // steps of age during which ink still shows the warm accent
  const AGE_CAP = 255;

  // Add ?seed=<number> to the URL for different drops of ink.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let alive = null;
  let age = null;
  let nextAlive = null;
  let nextAge = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let frame = 0;

  const wrap = Gallery.wrap;

  // Ink drops at a random place, as a small disc of inked cells.
  function dropInk() {
    const cx = random.range(0, w);
    const cy = random.range(0, h);
    for (let y = Math.floor(cy - DROP_RADIUS); y <= Math.ceil(cy + DROP_RADIUS); y++) {
      for (let x = Math.floor(cx - DROP_RADIUS); x <= Math.ceil(cx + DROP_RADIUS); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > DROP_RADIUS * DROP_RADIUS) continue;
        const i = wrap(y, h) * w + wrap(x, w);
        alive[i] = 1;
        age[i] = 0;
      }
    }
  }

  function setup(ctx, size) {
    w = GRID_WIDTH;
    h = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    const count = w * h;
    alive = new Uint8Array(count);
    age = new Uint8Array(count);
    nextAlive = new Uint8Array(count);
    nextAge = new Uint8Array(count);
    frame = 0;
    dropInk();

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // One step of the rule over every cell. Edges wrap, so no ink piles at a border.
  function step() {
    for (let y = 0; y < h; y++) {
      const up = wrap(y - 1, h) * w;
      const row = y * w;
      const down = wrap(y + 1, h) * w;
      for (let x = 0; x < w; x++) {
        const left = wrap(x - 1, w);
        const right = wrap(x + 1, w);
        const count =
          alive[up + left] + alive[up + x] + alive[up + right] +
          alive[row + left] + alive[row + right] +
          alive[down + left] + alive[down + x] + alive[down + right];
        const i = row + x;
        const rule = alive[i] ? SURVIVE : BIRTH;
        const becomes = rule.indexOf(count) !== -1;
        nextAlive[i] = becomes ? 1 : 0;
        nextAge[i] = becomes && alive[i] ? Math.min(AGE_CAP, age[i] + 1) : 0;
      }
    }
    const swapAlive = alive;
    alive = nextAlive;
    nextAlive = swapAlive;
    const swapAge = age;
    age = nextAge;
    nextAge = swapAge;
  }

  const mix = Gallery.mix;

  // Colour for a cell: the still water where there is no ink, blue for ink
  // that has aged, and the warm accent for ink that has only just spread.
  function colourOf(y, isAlive, cellAge) {
    if (!isAlive) {
      return mix(WATER_TOP, WATER_BOTTOM, y / h);
    }
    if (cellAge <= FRESH_AGE) {
      return mix(BLUE, WARM, 1 - cellAge / (FRESH_AGE + 1));
    }
    return mix(BLUE, WATER_BOTTOM, Math.min(1, (cellAge - FRESH_AGE) / 60));
  }

  function draw(ctx, size, dt, time) {
    if (frame % STEP_EVERY === 0) {
      step();
    }
    if (frame % DROP_EVERY === 0 && frame > 0) {
      dropInk();
    }
    frame++;

    const data = image.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const colour = colourOf(y, alive[i], age[i]);
        data[i * 4] = colour[0];
        data[i * 4 + 1] = colour[1];
        data[i * 4 + 2] = colour[2];
        data[i * 4 + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);

    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 120, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
