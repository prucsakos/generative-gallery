// Flow field: particles drift along an angle field built from seeded noise.
// Each frame paints a faint veil over the canvas, which leaves trails behind.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1729;
  const FIELD_SCALE = 0.0025; // smaller value gives larger swirls
  const FIELD_DRIFT = 0.03; // how fast the field itself changes, per second

  // Add ?seed=<number> to the URL to see a different arrangement.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createNoise(random);

  const field = Gallery.createTrailField({
    rng: random,
    background: '#0b0c10',
    veil: 'rgba(11, 12, 16, 0.035)',
    palette: Gallery.palettes.dusk,
    density: 1 / 1500,
    speed: 14,
    lifeMin: 6,
    lifeMax: 14,
    alpha: 0.6,
    lineWidth: 0.8,
    angleAt: function (x, y, time) {
      return noise(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT) * TAU * 2;
    },
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: field.setup,
    draw: field.draw,
  });
})();
