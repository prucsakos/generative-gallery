// Pastel Glass Pours Through Slow Currents: a flow field driven by layered noise,
// read as molten glass, in pastel glowing on deep indigo. Thousands of particles drift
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
  const FIELD_SCALE = 0.0012; // smaller value gives larger swirls
  const FIELD_DRIFT = 0.02; // how fast the field itself changes, per second
  const TURNS = 0.85; // how many full turns the noise value is stretched over: few, so currents sweep and do not scribble

  // Add ?seed=<number> to the URL to see a different pour.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    fluid: true, // veil on a 60 Hz clock and strokes scaled to the frame, so trails match at any refresh rate
    // A deep indigo ground: on a pale ground a veil cannot fade pastel trails back
    // cleanly and a grey residue builds up, but on a dark one they fade fully, and
    // the pastels glow like lit glass.
    background: '#0c0a16',
    veil: 'rgba(12, 10, 22, 0.014)',
    palette: ['#ee9aa6', '#f6c48a', '#9fd8c2', '#8fbbe8', '#b9a2e6', '#f2dc82', '#e88fb8'],
    density: 1 / 520,
    speed: 46,
    lifeMin: 12,
    lifeMax: 24,
    alpha: 0.32,
    lineWidth: 2.6,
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
