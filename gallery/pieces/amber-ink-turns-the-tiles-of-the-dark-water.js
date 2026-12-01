// Amber Ink Turns the Tiles of the Dark Water: Truchet tiles that rotate in ripples, read as ink
// dropped in water, in amber and rose fading into black. The water is a floor of square tiles,
// each holding two quarter-circle arcs, so the arcs of neighbouring tiles run on into winding
// threads. Now and then a drop of ink lands and sends a ring outward. As the ring passes under a
// tile the tile turns a quarter and keeps its new turn, so the pattern is rewritten behind every
// ring, and the tile lights up amber at the crest, then cools through rose into black, so each
// ring leaves a long fading wake of colour. Tiles far from any ring rest as faint dark threads.
(function () {
  'use strict';

  const DEFAULT_SEED = 3159;

  // Add ?seed=<number> to the URL for a different pool.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const ripples = Gallery.createTruchetRipples({
    seed: seed,
    rng: Gallery.createRandom(seed),
    tileFraction: 0.055, // tile size as a fraction of the shorter side
    dropEvery: 5.5, // seconds between drops, on average
    maxDrops: 7,
    ringSpeed: 0.1, // the ring's speed, in shorter sides per second
    ringLife: 15, // seconds a ring keeps turning tiles
    cool: 0.32, // how quickly a lit tile cools, per second
    turnTime: 1.6, // seconds a tile takes to swing through a quarter turn
    ground: '#050203',
    floor: [52, 20, 26], // the colour of a tile at rest
    warm: [196, 56, 86],
    hot: [255, 182, 86],
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: ripples.setup,
    draw: ripples.draw,
  });
})();
