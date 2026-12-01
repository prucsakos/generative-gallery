// The Dunes Are Written by the Wind: marching squares over a noise field that
// is stretched sideways, so its contour lines read as the ridges of desert
// dunes. The field drifts slowly with the wind, and each ridge moves across the
// window as the dunes migrate. Each contour is one neon line on near-black, with
// a soft glow beneath it. Marching squares traces where the field crosses a
// set of levels, so each line is a true contour of the land.
(function () {
  'use strict';

  const DEFAULT_SEED = 4444;
  const BACKGROUND = '#07080c';
  const NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000'];
  const CELLS_ACROSS = 72; // grid cells across the shorter side
  const LEVEL_START = 0.3;
  const LEVEL_STEP = 0.05;
  const LEVEL_COUNT = 9;
  const OCTAVES = 3;
  const STRETCH_X = 0.0022; // small x frequency, so the ridges run long and sideways
  const STRETCH_Y = 0.0075; // larger y frequency, so the ridges are closely spaced
  const WIND_SPEED = 0.012; // how fast the dunes drift across the window, per second

  // Add ?seed=<number> to the URL for a different sea of dunes.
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

  // Samples the field at every grid point. The wind shifts it sideways over time.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = field(
          i * cell * STRETCH_X + time * WIND_SPEED,
          j * cell * STRETCH_Y
        );
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVEL_COUNT; k++) {
      const level = LEVEL_START + k * LEVEL_STEP;
      const colour = NEON[k % NEON.length];

      // A soft glow beneath every other line, twice as strong to make up, then the line itself.
      ctx.strokeStyle = colour;
      if (k % 2 === 0) {
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 6;
        Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
      }

      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.3;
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
