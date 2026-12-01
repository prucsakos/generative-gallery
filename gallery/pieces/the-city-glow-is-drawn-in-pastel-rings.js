// The City Glow Is Drawn in Pastel Rings: marching squares over a noise field,
// read as the light of a city seen from above at night. The field is strongest
// near the middle of the window and falls away toward the edges, so its contours
// form rings of glow, like the light a city throws over the land. Each ring is a
// thick pastel line with a soft halo. The rings breathe slowly as the noise
// drifts, and the whole city stays on a pale ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 7878;
  const BACKGROUND_TOP = '#f6f2ea';
  const BACKGROUND_BOTTOM = '#e9e4d8';
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#f5e7a1'];
  const CELLS_ACROSS = 70; // grid cells across the shorter side; coarser keeps frames under budget
  const LEVEL_START = 0.25;
  const LEVEL_STEP = 0.09;
  const LEVEL_COUNT = 6;
  const OCTAVES = 3;
  const FIELD_SCALE = 0.0024;
  const FIELD_DRIFT = 0.018; // how fast the field changes, per second
  const CITY_FALLOFF = 0.8; // how sharply the glow falls away from the city's centre
  const OUTER_RING_FRACTION = 0.5; // the outermost ring's reach, as a fraction of the shorter side

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;
  let centreX = 0;
  let centreY = 0;
  let reach = 1;

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    centreX = size.width / 2;
    centreY = size.height / 2;
    reach = Math.min(size.width, size.height) * OUTER_RING_FRACTION;
  }

  // Samples the noise field, weighted so the glow is brightest at the city's centre.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = i * cell;
        const y = j * cell;
        const dx = x - centreX;
        const dy = y - centreY;
        const falloff = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / reach);
        const noise = field(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT);
        corners[j * (cols + 1) + i] = noise * 0.6 + Math.pow(falloff, CITY_FALLOFF) * 0.6;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, BACKGROUND_TOP, BACKGROUND_BOTTOM);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVEL_COUNT; k++) {
      const level = LEVEL_START + k * LEVEL_STEP;
      const colour = PASTELS[k % PASTELS.length];

      // A soft halo, then the ring itself.
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 10;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);

      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2.4;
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
