// Light Slants Through the Last Trees: a flow field driven by layered noise.
// Particles drift on a field that slants down and to the right, like the last
// light through trees at dusk. Each streak is drawn as a wide, soft glow under
// a bright core, and the streaks add together where they cross, so the light
// gathers in bands. Three octaves of noise are summed, so broad slow currents
// carry finer ripples. The palette is warm ochre and rust on a dark brown
// ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 9191;
  const FLOW_DIRECTION = 0.3 * Math.PI; // mean heading, down and to the right
  const FLOW_SPREAD = 0.7 * Math.PI; // how far the heading can swing
  const FLOW_SCALE = 0.0016; // size of the broad currents
  const FLOW_DRIFT = 0.025; // how fast the currents change, per second
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different pattern of light.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const layeredNoise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    background: '#1a1210',
    veil: 'rgba(26, 18, 16, 0.006)', // slow fade, so light lingers
    veilEvery: 6, // laid on one frame in six, six times as strong, so no grey haze is left behind
    palette: Gallery.palettes.forest,
    density: 1 / 1100,
    speed: 26,
    lifeMin: 9,
    lifeMax: 16,
    alpha: 0.8,
    lineWidth: 1.6,
    composite: 'lighter', // crossings add together, as light does
    glowWidth: 6,
    glowEvery: 6, // each glow is drawn one frame in six, six times as strong
    glowAlpha: 0.14,
    // The veil is laid on a fixed clock and each stroke's opacity follows the frame's share of a
    // 60 Hz frame, so the light keeps its length and strength at 60, 120 or 144 Hz.
    fluid: true,
    angleAt: function (x, y, time) {
      const current = layeredNoise(x * FLOW_SCALE, y * FLOW_SCALE + time * FLOW_DRIFT);
      return FLOW_DIRECTION + (current - 0.5) * FLOW_SPREAD;
    },
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: field.setup,
    draw: field.draw,
  });
})();
