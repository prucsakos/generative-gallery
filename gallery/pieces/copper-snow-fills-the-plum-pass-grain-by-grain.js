// Copper Snow Fills the Plum Pass Grain by Grain: a sand drawing where grains fall and pile up, read as snow
// falling on a mountain pass, in burgundy and plum with brushed copper. The window is a grid of
// cells. Two ridges of mountain stand across it in deep burgundy, the farther one paler and the nearer
// one darker, with a dip between their peaks for the pass. Five hidden hoppers sway slowly along the
// top and let fall grains of snow in brushed copper, pale rose, soft plum and cream. Each grain
// drops, slides off any slope that is too steep, and comes to rest, so the snow banks on the
// ledges of the ridges and slowly fills the pass, in coloured layers, like drifts piled by a wind. When
// the pass is full the piece fades and the snow begins again on bare stone.
(function () {
  'use strict';

  const DEFAULT_SEED = 6732;
  const COLUMNS = 250; // grid cells across the window
  const FALL_CHANCE = 0.55; // chance per frame that a grain moves, so the snow falls softly
  const SPAWN_CHANCE = 0.62; // chance per frame that a hopper lets fall a grain
  const SWAY = 0.3; // how far a hopper sways, as a fraction of the width
  const SWAY_SPEED = 0.045; // radians per second
  const FULL_SHARE = 0.26; // the piece is complete when snow fills this share of the free cells
  const HOPPERS = 5;
  const FLAKES = [
    [226, 164, 112], // brushed copper
    [238, 188, 190], // pale rose
    [172, 124, 178], // soft plum
    [246, 220, 188], // cream
  ];
  const GROUND = [12, 4, 12];
  const FAR = [96, 36, 64]; // the far ridge, a paler burgundy
  const NEAR = [52, 14, 34]; // the near ridge, darker

  // Add ?seed=<number> to the URL for a different pass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const sand = Gallery.createSandGrid(random, FALL_CHANCE);
  const ridgeNoise = Gallery.createLayeredNoise(random, 3);

  let cols = COLUMNS;
  let rows = 0;
  let kind = null;
  let tone = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let hoppers = [];
  let full = false;
  let grains = 0;
  let freeCells = 1;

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

    const rng = Gallery.createRandom(seed);
    hoppers = [];
    for (let i = 0; i < HOPPERS; i++) {
      hoppers.push({ centre: (i + 0.5) / HOPPERS, phase: rng.range(0, Math.PI * 2), rate: rng.range(0.7, 1.4), colour: i % FLAKES.length });
    }
    grains = 0;
    layRidges(rng);
    freeCells = 0;
    for (let i = 0; i < kind.length; i++) if (kind[i] === 0) freeCells++;
  }

  // The ridges: every cell below a ridge line is stone. The far ridge is laid first, with a dip for the pass,
  // and the nearer ridge over it. A stone cell's tone says which ridge it belongs to, and shades it a little.
  function layRidges(rng) {
    const ridges = [
      { base: 0.4, rise: 0.55, scale: 0.0085, shift: 2, pass: 0.56, dip: 0.14, tone: 215 },
      { base: 0.68, rise: 0.36, scale: 0.013, shift: 9, pass: 0.4, dip: 0.07, tone: 80 },
    ];
    for (const r of ridges) {
      for (let x = 0; x < cols; x++) {
        const u = x / cols;
        const gap = Math.exp(-Math.pow((u - r.pass) / 0.1, 2)) * r.dip;
        const top = Math.round(rows * (r.base + gap - r.rise * (ridgeNoise(x * r.scale + r.shift, r.shift) - 0.5)));
        for (let y = Math.max(0, top); y < rows; y++) {
          kind[y * cols + x] = 1;
          tone[y * cols + x] = Math.max(0, Math.min(255, r.tone + Math.round(rng.range(-25, 25))));
        }
      }
    }
  }

  // Lets fall a grain from each hopper, swaying slowly along the top.
  function feed(time) {
    for (const h of hoppers) {
      if (random.next() >= SPAWN_CHANCE) continue;
      const position = h.centre + SWAY * Math.sin(SWAY_SPEED * h.rate * time + h.phase) / HOPPERS * 2.2;
      const x = Math.min(cols - 1, Math.max(0, Math.round(position * cols + random.range(-3, 3))));
      if (kind[x] === 0) {
        kind[x] = 2 + Math.floor(random.next() * FLAKES.length);
        tone[x] = Math.round(random.range(170, 255));
        grains++;
      }
    }
  }

  function paint() {
    const data = image.data;
    for (let i = 0; i < kind.length; i++) {
      const o = i * 4;
      const k = kind[i];
      let r = GROUND[0];
      let g = GROUND[1];
      let b = GROUND[2];
      if (k === 1) {
        // Stone: the far ridge is paler and the near one darker, by the cell's tone.
        const t = tone[i] / 255;
        r = NEAR[0] + (FAR[0] - NEAR[0]) * t;
        g = NEAR[1] + (FAR[1] - NEAR[1]) * t;
        b = NEAR[2] + (FAR[2] - NEAR[2]) * t;
      } else if (k >= 2) {
        const c = FLAKES[k - 2];
        const f = 0.7 + (tone[i] / 255) * 0.3;
        r = c[0] * f;
        g = c[1] * f;
        b = c[2] * f;
      }
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    feed(time);
    sand.step();
    if (grains > freeCells * FULL_SHARE) full = true;
    paint();
    Gallery.drawStretched(ctx, offscreen, size, true);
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
