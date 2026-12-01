// A Loom of Deep Blue Threads Keeps One Gold: marching squares over a noise
// field, drawn as cloth on a loom. The field is traced at many closely spaced
// levels, so the contours become dense threads. They alternate between two
// deep blues, like a warp over and under a weft, and a single level is drawn in
// warm gold, one thread that runs through the cloth. The field drifts slowly,
// so the threads shift and reweave.
(function () {
  'use strict';

  const DEFAULT_SEED = 5151;
  const BACKGROUND = '#08182b';
  const BLUE_A = 'rgba(40, 84, 150, 0.85)';
  const BLUE_B = 'rgba(24, 58, 110, 0.85)';
  const GOLD = '#e0a46b';
  const CELLS_ACROSS = 80; // grid cells across the shorter side; fewer keeps frames under budget
  const LEVEL_START = 0.2;
  const LEVEL_STEP = 0.03;
  const LEVEL_COUNT = 24; // dense levels make the threads
  const GOLD_LEVEL = 12; // the one level drawn in gold, through the middle of the cloth
  const OCTAVES = 3;
  const FIELD_SCALE = 0.0026;
  const FIELD_DRIFT = 0.02; // how fast the field changes, per second

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
  }

  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = field(
          i * cell * FIELD_SCALE,
          j * cell * FIELD_SCALE + time * FIELD_DRIFT
        );
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1;
    for (let k = 0; k < LEVEL_COUNT; k++) {
      const level = LEVEL_START + k * LEVEL_STEP;
      if (k === GOLD_LEVEL) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.95;
      } else {
        // Alternate the two blues, so neighbouring threads read as over and under.
        ctx.strokeStyle = k % 2 === 0 ? BLUE_A : BLUE_B;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 1;
      }
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
