// The Reef Combs Its Green Currents and the Gold Threads Curl Round Each Polyp: a flow field driven by layered noise, read as a coral
// reef, in muted greens and gold. A flow field gives every point of the window a direction; thousands of particles drift along those directions and
// each leaves a thin trail, so the invisible field shows as lines. Here the field is made of three layers of noise, a broad swell, a medium curl and a
// fine ripple, so the current rises through the water in long green threads that bend and curl into whorls, like the folds of a brain coral. A slow
// drift moves the field, so the whorls wander. Most threads are muted sea green and olive; a few are gold, and they run thin and bright where the
// current bends hardest, like polyps catching the light. The trails fade on a fixed 60 Hz clock so they keep their length at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 2424;
  const OCTAVES = 3; // layers of noise: swell, curl, ripple
  const FIELD_SCALE = 0.0022;
  const FIELD_DRIFT = 0.016; // how fast the field changes, per second
  const WIND = -0.5 * Math.PI; // mean direction of the current: straight up
  const SWING = 2.3 * Math.PI; // how far the noise can turn a thread from the current
  const SWAY = 0.3; // slow sideways sway of the whole reef, in radians

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    fluid: true,
    background: '#050c09',
    veil: 'rgba(5, 12, 9, 0.012)',
    veilEvery: 8,
    palette: [
      '#2f5d46', '#3a6b50', '#2a5440', '#476f4c', '#5d7f52', '#3f6a5e', '#6f8a58', '#355f4f',
      '#c9a455', '#dfc07a', '#b8923f',
    ],
    density: 1 / 330,
    speed: 32,
    lifeMin: 16,
    lifeMax: 32,
    alpha: 0.52,
    lineWidth: 1.2,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      const n = noise(x * FIELD_SCALE, y * FIELD_SCALE * 1.2 + time * FIELD_DRIFT);
      const sway = SWAY * Math.sin(time * 0.08 + y * 0.002);
      return WIND + (n - 0.5) * SWING + sway;
    },
  });

  Gallery.animate({
    setup: field.setup,
    draw: field.draw,
  });
})();
