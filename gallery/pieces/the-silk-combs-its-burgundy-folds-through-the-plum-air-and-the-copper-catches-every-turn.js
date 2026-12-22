// The Silk Combs Its Burgundy Folds Through the Plum Air and the Copper Catches Every Turn: a flow field driven by layered noise, read as a
// silk scarf in slow air, in burgundy and plum with brushed copper. A flow field gives every point of the window a direction; thousands of
// particles drift along those directions and each leaves a thin trail, so the invisible field shows as lines. Here the field is made of three
// layers of noise, a broad swell, a medium fold and a fine ripple, stretched along the air so the lines run long and parallel like the threads
// of silk. A slow sideways lilt turns the whole cloth a little, and the field drifts, so the folds slowly move. Most threads are burgundy and
// plum; a few are bright copper, and they run thin and close, which reads as a brushed metal sheen on the folds. The trails fade on a fixed
// 60 Hz clock so they keep their length at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 6161;
  const OCTAVES = 3; // layers of noise: swell, fold, ripple
  const FIELD_SCALE = 0.0014;
  const STRETCH = 0.5; // the field changes slowly along the air, so threads run long
  const FIELD_DRIFT = 0.014; // how fast the field changes, per second
  const WIND = -0.16 * Math.PI; // mean direction of the air, rising a little to the right
  const SWING = 1.1 * Math.PI; // how far the noise can turn a thread from the air
  const LILT = 0.28; // slow sideways sway of the whole cloth, in radians

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    fluid: true,
    background: '#0d0409',
    veil: 'rgba(13, 4, 9, 0.012)',
    veilEvery: 8,
    palette: [
      '#7a1f3a', '#8c2744', '#6e1a35', '#5a1a3e', '#6b2a52', '#4a1636', '#7d3358',
      '#b8733c', '#d28f52', '#e8b377',
    ],
    density: 1 / 340,
    speed: 34,
    lifeMin: 16,
    lifeMax: 32,
    alpha: 0.5,
    lineWidth: 1.2,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      const n = noise(x * FIELD_SCALE * STRETCH, y * FIELD_SCALE * 1.5 + time * FIELD_DRIFT);
      const lilt = LILT * Math.sin(time * 0.07 + x * 0.0015);
      return WIND + (n - 0.5) * SWING + lilt;
    },
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: field.setup,
    draw: field.draw,
  });
})();
