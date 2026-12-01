// White Moss and One Red Lichen Spread on Black Stone: a Gray-Scott reaction-diffusion
// simulation, read as moss and lichen on stone, in black, white and a single red.
// Two chemicals, U and V, spread across a grid and react: V feeds on U, and U is
// replenished. At these rates V grows as small spots that swell, split in two and
// crowd together, like colonies of lichen on rock. V is drawn white on a black
// ground, and the single strongest spot of lichen at any moment is drawn red.
(function () {
  'use strict';

  const DEFAULT_SEED = 8686;
  const CELL_BUDGET = 30000; // grid cells, shared across the window's shape
  const STEPS_PER_FRAME = 4; // steps of the simulation per frame
  const SEED_COUNT = 36; // starting clusters of V
  const SEED_RADIUS_MIN = 2;
  const SEED_RADIUS_MAX = 4;
  const FEED = 0.0367; // these rates make spots that split, like colonies
  const KILL = 0.0649;
  const STRENGTH = 3.0; // how much V is brightened before it is drawn
  const STONE = [10, 10, 9];
  const MOSS = [238, 238, 234];
  const RED = [215, 38, 30];
  const RED_REGION = 0.92; // cells at this share of the brightest value or more can show red
  const RED_RADIUS = 7; // grid cells around the strongest cell where red may show

  // Add ?seed=<number> to the URL for a different stone.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: SEED_RADIUS_MIN,
    seedRadiusMax: SEED_RADIUS_MAX,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  function setup(ctx, size) {
    const aspect = size.width / size.height;
    const width = Math.max(2, Math.round(Math.sqrt(CELL_BUDGET * aspect)));
    const height = Math.max(2, Math.round(Math.sqrt(CELL_BUDGET / aspect)));
    simulation.reset(width, height, Gallery.createRandom(seed), SEED_COUNT);

    const pixels = Gallery.createPixelBuffer(width, height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Black stone where V is absent, white moss where it is strong, and red for the
  // cells at the heart of the single strongest spot. The red follows the brightest
  // V on the grid, so it always marks one place, whatever the chemistry has reached.
  function paint(width, height) {
    const v = simulation.v;
    let brightest = 0;
    let at = 0;
    for (let i = 0; i < width * height; i++) {
      if (v[i] > brightest) {
        brightest = v[i];
        at = i;
      }
    }
    const redAbove = brightest * RED_REGION;
    const hotX = at % width;
    const hotY = Math.floor(at / width);

    const data = image.data;
    for (let i = 0; i < width * height; i++) {
      const offset = i * 4;
      const strength = Math.min(1, v[i] * STRENGTH);
      // Red only close to the strongest cell, so one colony is red and the rest are white.
      const dx = (i % width) - hotX;
      const dy = Math.floor(i / width) - hotY;
      if (brightest > 0.05 && v[i] > redAbove && dx * dx + dy * dy < RED_RADIUS * RED_RADIUS) {
        data[offset] = RED[0];
        data[offset + 1] = RED[1];
        data[offset + 2] = RED[2];
      } else {
        data[offset] = STONE[0] + (MOSS[0] - STONE[0]) * strength;
        data[offset + 1] = STONE[1] + (MOSS[1] - STONE[1]) * strength;
        data[offset + 2] = STONE[2] + (MOSS[2] - STONE[2]) * strength;
      }
      data[offset + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      simulation.step();
    }
    const dims = simulation.size();
    paint(dims.width, dims.height);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
