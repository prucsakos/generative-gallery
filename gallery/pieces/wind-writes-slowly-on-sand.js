// Wind Writes Slowly on Sand: grains carried by a wind whose direction is
// set by layered noise. Three octaves of noise are summed, so broad gusts
// carry fine ripples on top, which is how dune ridges read in the wind.
(function () {
  'use strict';

  const DEFAULT_SEED = 2024;
  const WIND_FROM_EAST = 0.15 * Math.PI; // the mean direction, slightly downward
  const WIND_SPREAD = 0.9 * Math.PI; // how far the direction can swing
  const GUST_SCALE = 0.0018; // size of the broad gusts
  const GUST_DRIFT = 0.02; // how fast the wind shifts, per second
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different pattern of gusts.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const layeredNoise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    background: '#f3ecdf',
    veil: 'rgba(243, 236, 223, 0.008)', // slow fade, so grains leave long streaks
    palette: Gallery.palettes.dune,
    density: 1 / 900,
    speed: 16,
    lifeMin: 8,
    lifeMax: 16,
    alpha: 0.9,
    lineWidth: 1.8,
    // The veil is laid on a 60 Hz clock and each stroke's opacity follows the frame's share of a
    // 60 Hz frame, so streaks keep their length and strength at 60, 120 or 144 Hz.
    fluid: true,
    angleAt: function (x, y, time) {
      const gust = layeredNoise(x * GUST_SCALE, y * GUST_SCALE + time * GUST_DRIFT);
      return WIND_FROM_EAST + (gust - 0.5) * WIND_SPREAD;
    },
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: field.setup,
    draw: field.draw,
  });
})();
