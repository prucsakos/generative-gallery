// A Storm Draws Its Contours in Neon: marching squares over a noise field, as
// a storm gathers. The field is sampled on a grid, and marching squares traces
// the lines where it crosses each level. Through the cycle the levels crowd
// together and the field's detail sharpens, so the lines thicken into a storm;
// then the field relaxes and the sky clears. Lines are neon on near black.
(function () {
  'use strict';

  const DEFAULT_SEED = 7171;
  const BACKGROUND = '#05060a';
  const NEON = Gallery.palettes.neon;
  const CELLS_ACROSS = 90; // grid cells across the shorter side of the window
  const CYCLE = 60; // seconds from calm, through the storm, to calm
  const BASE_SCALE = 1 / 260; // pixels per unit of noise when calm
  const STORM_SCALE = 1 / 120; // at the height of the storm, detail is finer
  const DRIFT_SPEED = 0.04; // how fast the field moves, per second
  const OCTAVES = 3;
  const MIN_LEVELS = 3;
  const MAX_LEVELS = 9;

  // Add ?seed=<number> to the URL for a different storm.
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

  // How far into the storm the cycle is: 0 when calm, 1 at the height.
  function tensionAt(time) {
    const phase = (time % CYCLE) / CYCLE;
    return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
  }

  // Samples the field. The noise frequency rises with the storm.
  function sampleField(time, tension) {
    const scale = BASE_SCALE + (STORM_SCALE - BASE_SCALE) * tension;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = noise(
          i * cell * scale,
          j * cell * scale + time * DRIFT_SPEED
        );
      }
    }
  }

  // The contour levels spread across the field's middle range. More levels
  // appear as the storm gathers.
  function levelsAt(tension) {
    const count = Math.round(MIN_LEVELS + (MAX_LEVELS - MIN_LEVELS) * tension);
    const levels = [];
    for (let k = 0; k < count; k++) {
      levels.push(0.3 + (0.4 * (k + 0.5)) / count);
    }
    return levels;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const tension = tensionAt(time);
    sampleField(time, tension);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const levels = levelsAt(tension);
    for (let k = 0; k < levels.length; k++) {
      const colour = Gallery.paletteAt(NEON, k / Math.max(1, levels.length - 1));
      ctx.strokeStyle = colour;
      // A bright glow, then a thin core, so each contour reads as light.
      ctx.globalAlpha = 0.12 + 0.2 * tension;
      ctx.lineWidth = 5;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, levels[k]);
      ctx.globalAlpha = 0.5 + 0.4 * tension;
      ctx.lineWidth = 1.2;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, levels[k]);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
