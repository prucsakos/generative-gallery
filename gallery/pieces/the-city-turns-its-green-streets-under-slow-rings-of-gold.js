// The City Turns Its Green Streets Under Slow Rings of Gold: Truchet tiles that rotate in ripples, read as a
// city seen from above at night, in muted greens and gold. The city is a floor of square tiles, each holding
// two quarter-circle arcs, so the arcs of neighbouring tiles run on into winding streets and ring roads. Now
// and then a pulse of light, like a power surge or a procession, starts at a point and runs outward as a
// ring. As the ring passes under a tile the tile turns a quarter and keeps its new turn, so the street plan
// is rewritten behind every ring, and the tile lights up gold at the crest, then cools through green back to
// dark, so each ring leaves a long fading wake of lit streets. Tiles far from any ring rest as faint
// green lines, the unlit city.
(function () {
  'use strict';

  const DEFAULT_SEED = 4242;

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const ripples = Gallery.createTruchetRipples({
    seed: seed,
    rng: Gallery.createRandom(seed),
    tileFraction: 0.04, // small tiles, so the streets read as a dense plan
    dropEvery: 6, // seconds between pulses, on average
    maxDrops: 7,
    ringSpeed: 0.09, // the ring's speed, in shorter sides per second
    ringLife: 17, // seconds a ring keeps turning tiles
    cool: 0.28, // how quickly a lit tile cools, per second
    turnTime: 1.8, // seconds a tile takes to swing through a quarter turn
    ground: '#040805',
    floor: [34, 62, 46], // the colour of a tile at rest: unlit streets
    warm: [96, 142, 84], // muted green as a tile cools
    hot: [236, 196, 96], // gold at the crest
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: ripples.setup,
    draw: ripples.draw,
  });
})();
