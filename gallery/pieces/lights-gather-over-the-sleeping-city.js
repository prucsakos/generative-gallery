// Lights Gather Over the Sleeping City: a Gray-Scott reaction-diffusion
// simulation. Two chemicals, U and V, spread across a grid. V feeds on U,
// and U is replenished, so V forms spots that split and drift. Seen from
// above at night, the spots read as clusters of city lights. Colour follows
// V from deep navy through blue, with a single warm amber on the brightest.
(function () {
  'use strict';

  const DEFAULT_SEED = 2026;
  const GRID_WIDTH = 180; // cells across; the height follows the window's shape
  // Slow evolution: tuned as 2 steps per 60 Hz frame. The steps run on a fixed clock, so the city
  // grows at the same pace at 60, 120 or 144 Hz.
  const STEPS_PER_SECOND = 2 * 60;
  const MAX_STEPS_PER_FRAME = 8; // a slow frame catches up at most this far, so it cannot spiral
  const SEED_COUNT = 40; // starting clusters of V
  const SEED_RADIUS_MIN = 1.5; // in cells
  const SEED_RADIUS_MAX = 3.5;

  const DEEP = [6, 14, 30];
  const BLUE = [30, 64, 122];
  const LIGHT = [120, 170, 230];
  const WARM = [255, 170, 90];

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const simulation = Gallery.createGrayScott({
    feed: 0.037, // how fast U is replenished
    kill: 0.06, // how fast V is removed
    seedRadiusMin: SEED_RADIUS_MIN,
    seedRadiusMax: SEED_RADIUS_MAX,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  const stepTicker = Gallery.createTicker(STEPS_PER_SECOND);
  // V as it was before the latest step. The picture is drawn between it and the current V, at the
  // clock's fraction to the next step, so a high refresh screen shows smooth change, not steps.
  let before = null;

  // Starts with U everywhere and V in a scatter of small clusters.
  function setup(ctx, size) {
    const width = GRID_WIDTH;
    const height = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    simulation.reset(width, height, Gallery.createRandom(seed), SEED_COUNT);
    stepTicker.reset();
    before = Float32Array.from(simulation.v);

    const pixels = Gallery.createPixelBuffer(width, height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  const mix = Gallery.mix;

  // Maps V to a colour: deep navy at rest, blue in the middle, and the warm
  // accent only where V is at its strongest.
  function colourOf(value) {
    const t = Math.min(1, value / 0.7);
    if (t < 0.4) return mix(DEEP, BLUE, t / 0.4);
    if (t < 0.9) return mix(BLUE, LIGHT, (t - 0.4) / 0.5);
    return mix(LIGHT, WARM, (t - 0.9) / 0.1);
  }

  function draw(ctx, size, dt, time) {
    const steps = Math.min(MAX_STEPS_PER_FRAME, stepTicker.ticks(dt));
    for (let s = 0; s < steps; s++) {
      if (s === steps - 1) before.set(simulation.v);
      simulation.step();
    }

    const v = simulation.v;
    const mixAt = Math.min(1, stepTicker.fraction());
    const count = simulation.size().width * simulation.size().height;
    const data = image.data;
    for (let i = 0; i < count; i++) {
      const colour = colourOf(before[i] + (v[i] - before[i]) * mixAt);
      data[i * 4] = colour[0];
      data[i * 4 + 1] = colour[1];
      data[i * 4 + 2] = colour[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);

    // Stretched with smoothing on, so the spots glow softly, like lights.
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
