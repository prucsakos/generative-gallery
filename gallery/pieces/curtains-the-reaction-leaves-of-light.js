// Light Writes Its Own Curtains: a Gray-Scott reaction-diffusion simulation
// shaped like northern lights. Two chemicals spread and react across a grid,
// and at these rates V forms long curtains that stretch and drift. The
// curtains are shaded from black to white and fade toward the ground, and the
// brightest crests of the light turn a single red.
(function () {
  'use strict';

  const DEFAULT_SEED = 3141;
  const GRID_WIDTH = 200; // cells across; the height follows the window's shape
  const STEPS_PER_FRAME = 2; // slow evolution: few steps per frame
  const SEED_COUNT = 30; // starting clusters of V
  const SEED_RADIUS_MIN = 2;
  const SEED_RADIUS_MAX = 5;
  const RED_FRACTION = 0.985; // cells at this share of the brightest value show as the single red
  const GROUND_FADE = 0.85; // how far down the grid the light fades out

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const simulation = Gallery.createGrayScott({
    feed: 0.029, // these rates make long curtains rather than spots
    kill: 0.057,
    seedRadiusMin: SEED_RADIUS_MIN,
    seedRadiusMax: SEED_RADIUS_MAX,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  // The grid keeps about the same number of cells whatever the window's shape,
  // so a tall window gets a narrower grid rather than a slower one.
  const CELL_BUDGET = GRID_WIDTH * GRID_WIDTH;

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

  // Black where V is absent, white where it is strong, and a single red for
  // the very brightest crests. Brightness falls off toward the bottom, so the
  // light seems to rise from the horizon.
  function paint(width, height) {
    const v = simulation.v;
    // The red follows the brightest light on the grid, so it always marks
    // the strongest crest, whatever the chemistry has reached.
    let brightest = 0;
    for (let i = 0; i < width * height; i++) {
      if (v[i] > brightest) brightest = v[i];
    }
    const redAbove = brightest * RED_FRACTION;

    const data = image.data;
    for (let y = 0; y < height; y++) {
      const fromTop = y / height;
      const fade = Math.max(0, 1 - Math.pow(fromTop / GROUND_FADE, 2));
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const value = Math.min(1, (v[i] / Math.max(brightest, 1e-6)) * 1.1) * fade;
        const offset = i * 4;
        if (brightest > 0 && v[i] > redAbove) {
          data[offset] = 215;
          data[offset + 1] = 38;
          data[offset + 2] = 30;
        } else {
          const grey = Math.round(value * 255);
          data[offset] = grey;
          data[offset + 1] = grey;
          data[offset + 2] = grey;
        }
        data[offset + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, '#000000');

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
