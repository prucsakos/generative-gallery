// The Wind Combs Its Amber Dunes Into the Rose Dark: a flow field driven by layered noise,
// read as desert dunes in the wind, in amber and rose fading into black. Thousands of particles
// drift along a field of directions built from three layers of noise. The noise is stretched
// along the wind, so the currents form long slow crests, like dunes seen from above, and a
// steady push to the right keeps them all leaning one way. Each particle leaves a thin warm
// trail, and a faint veil of black lets the trails fade slowly, so the crests glow amber and
// rose against the dark and dissolve into it. The field itself drifts, so the dunes slowly move.
// The veil is laid on a fixed 60 Hz clock, so the trails keep their length at any refresh rate.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5303;
  const OCTAVES = 3; // layers of noise: broad dunes, then ripples within them
  const FIELD_SCALE = 0.0011; // smaller value gives larger dunes
  const STRETCH = 0.45; // across the wind the field changes faster than along it, so crests run long
  const FIELD_DRIFT = 0.018; // how fast the field itself changes, per second
  const WIND = 0.12 * Math.PI; // mean direction of the wind, slightly downward
  const SWING = 0.9 * Math.PI; // how far the noise can turn the flow from the wind

  // Add ?seed=<number> to the URL to see different dunes.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    fluid: true,
    background: '#050206',
    veil: 'rgba(5, 2, 6, 0.012)',
    veilEvery: 8, // laid one frame in eight, eight times as strong, so the black fades out clean, without grey haze
    palette: ['#f2a93b', '#e8872e', '#f5c46a', '#e0607a', '#c94a6e', '#f08a8f', '#ffd38a'],
    density: 1 / 420,
    speed: 40,
    lifeMin: 14,
    lifeMax: 28,
    alpha: 0.42,
    lineWidth: 1.8,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      const n = noise(x * FIELD_SCALE * STRETCH, y * FIELD_SCALE * 1.6 + time * FIELD_DRIFT);
      return WIND + (n - 0.5) * SWING;
    },
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: field.setup,
    draw: field.draw,
  });
})();
