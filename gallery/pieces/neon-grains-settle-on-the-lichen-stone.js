// Neon Grains Settle on the Lichen Stone: a sand drawing where grains fall and pile
// up, read as moss and lichen on stone, in neon colours on near black. The window is a
// grid of cells. Four hidden hoppers sway slowly across the top and let fall grains of
// neon green, cyan, magenta and yellow. Each grain drops, slides off any slope that is
// too steep, and comes to rest, so the grains build soft mounds in coloured layers,
// the way moss and lichen creep over a rock. A few dark ledges and boulders of stone
// catch the grains, and the mounds climb over them. When the heaps reach the top, the
// piece fades and the sand falls again onto bare stone. The sand steps on a fixed 60 Hz
// clock, and each frame is painted between the last two steps, so the grains fall at the
// same pace at any refresh rate and slide softly from cell to cell rather than jumping.
(function () {
  'use strict';

  const DEFAULT_SEED = 4409;
  const COLUMNS = 280; // grid cells across the window
  const STEPS_PER_SECOND = 60; // the pace the piece was tuned at: one step per 60 Hz frame
  const MAX_STEPS = 6; // most steps in one frame, so a slow frame cannot spiral
  const FALL_CHANCE = 0.6; // chance per step that a grain moves, so the sand falls softly
  const HOPPERS = 4;
  const SPAWN_CHANCE = 0.5; // chance per step that a hopper lets fall a grain
  const SWAY = 0.38; // how far a hopper sways, as a fraction of the width
  const SWAY_SPEED = 0.05; // radians per second
  const FULL_SHARE = 0.3; // the piece is complete when sand fills this share of the free cells
  const NEON = [
    [57, 255, 120], // moss green
    [24, 224, 255], // cyan
    [255, 52, 214], // magenta
    [255, 232, 26], // lichen yellow
  ];
  const GROUND = [6, 7, 8];
  const STONE = [34, 38, 42];

  // Add ?seed=<number> to the URL for different stone and different layers.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const sand = Gallery.createSandGrid(random, FALL_CHANCE);

  let cols = COLUMNS;
  let rows = 0;
  let kind = null; // 0 empty, 1 stone, 2 and up: a grain of NEON[kind - 2]
  let tone = null; // a brightness for each cell, 0 to 255
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let shown = null; // the colours before the last step
  let next = null; // the colours after it
  const stepTicker = Gallery.createTicker(STEPS_PER_SECOND);
  let hoppers = [];
  let full = false;
  let grains = 0; // grains let fall so far
  let freeCells = 1; // cells not taken by stone

  function setup(ctx, size) {
    cols = COLUMNS;
    rows = Math.max(8, Math.round((COLUMNS * size.height) / size.width));
    sand.reset(cols, rows);
    kind = sand.kind;
    tone = sand.tone;
    full = false;
    const pixels = Gallery.createPixelBuffer(cols, rows);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    shown = new Uint8ClampedArray(cols * rows * 3);
    next = new Uint8ClampedArray(cols * rows * 3);
    stepTicker.reset();

    const rng = Gallery.createRandom(seed);
    hoppers = [];
    for (let i = 0; i < HOPPERS; i++) {
      hoppers.push({
        centre: rng.range(0.35, 0.65),
        phase: rng.range(0, Math.PI * 2),
        rate: rng.range(0.7, 1.4),
        colour: i,
      });
    }
    grains = 0;
    layStone(rng);
    freeCells = 0;
    for (let i = 0; i < kind.length; i++) if (kind[i] === 0) freeCells++;
    paint(shown);
    paint(next);
  }

  function setStone(x, y, rng) {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return;
    const i = y * cols + x;
    kind[i] = 1;
    tone[i] = Math.round(rng.range(150, 255));
  }

  // Dark ledges and boulders for the sand to land on: a few slanted slabs, a rounded
  // boulder, and a rough floor along the bottom.
  function layStone(rng) {
    for (let x = 0; x < cols; x++) {
      const top = rows - 3 - Math.round(2 * Math.sin(x * 0.2) + rng.range(0, 2));
      for (let y = top; y < rows; y++) setStone(x, y, rng);
    }
    const slabs = 4;
    for (let s = 0; s < slabs; s++) {
      const x0 = Math.round(rng.range(0.1, 0.8) * cols);
      const y0 = Math.round(rng.range(0.3, 0.7) * rows);
      const length = Math.round(rng.range(0.1, 0.2) * cols);
      const slope = rng.range(-0.35, 0.35);
      for (let k = 0; k < length; k++) {
        const y = Math.round(y0 + k * slope);
        setStone(x0 + k, y, rng);
        setStone(x0 + k, y + 1, rng);
      }
    }
    const bx = Math.round(rng.range(0.2, 0.8) * cols);
    const by = Math.round(rows * 0.82);
    const br = Math.round(rows * 0.09);
    for (let y = -br; y <= br; y++) {
      for (let x = -br; x <= br; x++) {
        if (x * x + y * y <= br * br) setStone(bx + x, by + y, rng);
      }
    }
  }

  // Lets fall a grain from each hopper, swaying slowly across the top.
  function feed(time) {
    for (const h of hoppers) {
      const position = h.centre + SWAY * Math.sin(SWAY_SPEED * h.rate * time + h.phase);
      if (random.next() < SPAWN_CHANCE) {
        const x = Math.min(cols - 1, Math.max(0, Math.round(position * cols + random.range(-1.5, 1.5))));
        if (kind[x] === 0) {
          kind[x] = 2 + h.colour;
          tone[x] = Math.round(random.range(170, 255));
          grains++;
        }
      }
    }
  }

  // The piece is complete when the sand has filled enough of the window.
  function checkFull() {
    if (grains > freeCells * FULL_SHARE) full = true;
  }

  // Works out the colour of every cell into `out`, three numbers each.
  function paint(out) {
    for (let i = 0; i < kind.length; i++) {
      const o = i * 3;
      const k = kind[i];
      let c = GROUND;
      let f = 1;
      if (k === 1) {
        c = STONE;
        f = 0.55 + (tone[i] / 255) * 0.6;
      } else if (k >= 2) {
        c = NEON[k - 2];
        f = 0.55 + (tone[i] / 255) * 0.45;
      }
      out[o] = c[0] * f;
      out[o + 1] = c[1] * f;
      out[o + 2] = c[2] * f;
    }
  }

  function draw(ctx, size, dt, time) {
    const steps = Math.min(stepTicker.ticks(dt), MAX_STEPS);
    for (let n = 0; n < steps; n++) {
      if (n === steps - 1) paint(shown);
      feed(time);
      sand.step();
      checkFull();
    }
    if (steps > 0) paint(next);

    // Each cell's colour between the last two steps, so a grain fades from one cell into the next.
    // At about one step a frame or slower, the nearer step is drawn instead: a screen a little off
    // 60 Hz would otherwise sit between steps for seconds and draw each grain as two dim cells.
    let mix = stepTicker.fraction();
    if (dt * STEPS_PER_SECOND >= 0.9) mix = Math.round(mix);
    const data = image.data;
    for (let i = 0, o = 0; o < next.length; i += 4, o += 3) {
      data[i] = shown[o] + (next[o] - shown[o]) * mix;
      data[i + 1] = shown[o + 1] + (next[o + 1] - shown[o + 1]) * mix;
      data[i + 2] = shown[o + 2] + (next[o + 2] - shown[o + 2]) * mix;
      data[i + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, false);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    setup: setup,
    draw: draw,
  });
})();
