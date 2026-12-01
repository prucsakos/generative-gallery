// The Reef Grows Its Green Coral Toward the Light: a Gray-Scott reaction-diffusion
// simulation, in the branching pattern of a coral reef. Two chemicals, U and V,
// spread across a grid and react: V feeds on U, and U is replenished. At these
// rates V does not make spots but grows in branching, folding ridges, like coral.
// The strength of V is shaded through muted greens into gold, so the thickest
// coral glows warm against a deep green sea. The reef grows and re-forms slowly.
(function () {
  'use strict';

  const DEFAULT_SEED = 5555;
  const CELL_BUDGET = 30000; // grid cells, shared across the window's shape; more is too slow
  const STEPS_PER_FRAME = 4; // steps of the simulation per frame
  const SEED_COUNT = 40; // starting clusters of V
  const SEED_RADIUS_MIN = 2;
  const SEED_RADIUS_MAX = 5;
  const FEED = 0.055; // these rates make branching coral
  const KILL = 0.062;
  const STRENGTH = 2.6; // how much V is brightened before it is shaded
  const SEA = [14, 30, 22];
  const PALETTE = ['#1c3a2a', '#2f5139', '#4f7a4e', '#8aa05a', '#c9a24a', '#ecc96e'];

  // Add ?seed=<number> to the URL for a different reef.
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
  let lut = null; // colours for each strength of V

  function setup(ctx, size) {
    const aspect = size.width / size.height;
    const width = Math.max(2, Math.round(Math.sqrt(CELL_BUDGET * aspect)));
    const height = Math.max(2, Math.round(Math.sqrt(CELL_BUDGET / aspect)));
    simulation.reset(width, height, Gallery.createRandom(seed), SEED_COUNT);

    const pixels = Gallery.createPixelBuffer(width, height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    lut = [];
    for (let i = 0; i <= 255; i++) {
      lut.push(Gallery.paletteAt(PALETTE, i / 255).match(/\d+/g).map(Number));
    }
  }

  // Colours each cell by the strength of V: the sea where V is absent, and
  // muted greens through to gold where the coral is thick.
  function paint(width, height) {
    const v = simulation.v;
    const data = image.data;
    for (let i = 0; i < width * height; i++) {
      const strength = Math.min(1, v[i] * STRENGTH);
      const offset = i * 4;
      if (strength < 0.04) {
        data[offset] = SEA[0];
        data[offset + 1] = SEA[1];
        data[offset + 2] = SEA[2];
      } else {
        const c = lut[Math.floor(strength * 255)];
        data[offset] = c[0];
        data[offset + 1] = c[1];
        data[offset + 2] = c[2];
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
