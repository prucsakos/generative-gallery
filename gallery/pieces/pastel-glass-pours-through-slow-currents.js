// Pastel Glass Pours Through Slow Currents: a flow field driven by layered noise,
// read as molten glass, in pastel on a pale ground. Thousands of particles drift
// along a field of directions built from three layers of noise, a broad one for
// the large swirls and finer ones for the eddies within them, so the flow turns at
// several scales at once. Each particle leaves a soft pastel trail, and a faint veil
// of the pale ground lets the trails fade slowly, so the colours pour and blend
// like glass that has not yet set. The field itself drifts, so the currents change.
// The veil is laid on a fixed 60 Hz clock, so the trails keep their length at any refresh rate.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4821;
  const OCTAVES = 3; // layers of noise: broad swirls, then finer eddies
  const FIELD_SCALE = 0.0021; // smaller value gives larger swirls
  const FIELD_DRIFT = 0.025; // how fast the field itself changes, per second
  const TURNS = 2.2; // how many full turns the noise value is stretched over

  // Add ?seed=<number> to the URL to see a different pour.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    fluid: true, // veil on a 60 Hz clock and strokes scaled to the frame, so trails match at any refresh rate
    background: '#f6f2ea',
    // A stronger veil than the dark flow fields use: on a pale ground a faint veil
    // cannot fade pastel trails back to the ground, and a tint of residue builds up.
    veil: 'rgba(246, 242, 234, 0.08)',
    palette: ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#f5e7a1'],
    density: 1 / 650,
    speed: 40,
    lifeMin: 6,
    lifeMax: 12,
    alpha: 0.9,
    lineWidth: 2.4,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      return noise(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT) * TAU * TURNS;
    },
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: field.setup,
    draw: field.draw,
  });
})();
