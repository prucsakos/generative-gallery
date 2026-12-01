// The Canopy Keeps the Sunset: marching squares over a slowly drifting noise
// field, read as the canopy of a forest at dusk. Each contour line marks a
// level where the field crosses a value, like the edge of a leaf-cover seen
// from above. The lines take their colour from a sunset that runs from violet
// at the top to orange at the bottom, over a dusk sky.
(function () {
  'use strict';

  const DEFAULT_SEED = 1212;
  const SKY_TOP = '#2a1a4a';
  const SKY_BOTTOM = '#e0703a';
  const SUNSET = Gallery.palettes.sunset;
  const CELLS_ACROSS = 80; // grid cells across the shorter side of the window
  const LEVELS = [0.36, 0.44, 0.52, 0.6, 0.68];
  const NOISE_SCALE = 1 / 240; // pixels per unit of noise; larger is broader
  const DRIFT_SPEED = 0.025; // how fast the canopy moves, per second
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different canopy.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const noise = Gallery.createLayeredNoise(Gallery.createRandom(seed), OCTAVES);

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

  // Samples the field at every grid point, drifting slowly over time.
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
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_BOTTOM);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVELS.length; k++) {
      // Each contour takes its place along the sunset, violet to orange.
      const colour = Gallery.paletteAt(SUNSET, k / (LEVELS.length - 1));
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 6;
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
