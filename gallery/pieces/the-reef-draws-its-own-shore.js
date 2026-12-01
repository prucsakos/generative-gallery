// The Reef Draws Its Own Shore: marching squares over a drifting noise field.
// The field is sampled at the corners of a grid. Marching squares finds where
// the field crosses each of several levels, and joins those crossings into
// lines, the way a contour map marks a hillside. The levels are the banks of
// a reef, shifting slowly as the field drifts.
(function () {
  'use strict';

  const DEFAULT_SEED = 6060;
  const BACKGROUND_CENTRE = '#3a2319';
  const BACKGROUND_EDGE = '#1c110c';
  const EARTH = ['#c8674a', '#e0a46b', '#8c4a32', '#d9b88f', '#b5793f'];
  const CELLS_ACROSS = 72; // grid cells across the shorter side of the window
  const LEVELS = [0.34, 0.42, 0.5, 0.58, 0.66]; // field values traced as lines
  const NOISE_SCALE = 1 / 220; // pixels per unit of noise; larger is broader
  const DRIFT_SPEED = 0.03; // how fast the field changes, per second
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different shore.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const noise = Gallery.createLayeredNoise(Gallery.createRandom(seed), OCTAVES);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null; // field value at each grid point, row by row

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
  }

  // Samples the noise field at every grid point. The field drifts over time.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = noise(
          i * cell * NOISE_SCALE,
          j * cell * NOISE_SCALE + time * DRIFT_SPEED
        );
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillRadialGlow(ctx, size, BACKGROUND_CENTRE, BACKGROUND_EDGE);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVELS.length; k++) {
      const colour = EARTH[k % EARTH.length];
      // Soft outer glow, then the line itself on top.
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.15;
      ctx.lineWidth = 5;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, LEVELS[k]);
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.4;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, LEVELS[k]);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
