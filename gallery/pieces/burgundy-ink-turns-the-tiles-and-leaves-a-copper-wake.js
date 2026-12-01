// Burgundy Ink Turns the Tiles and Leaves a Copper Wake: Truchet tiles that rotate in ripples, read as
// ink dropped in water, in burgundy and plum with brushed copper. The water is a floor of square
// tiles, each holding two quarter-circle arcs, so the arcs of neighbouring tiles run on into
// winding threads of deep plum. Now and then a drop of ink lands and sends a ring outward. As the
// ring passes under a tile, the tile turns a quarter and keeps its new turn, and it lights up
// bright brushed copper at the crest, then cools through burgundy back into plum, so each ring
// leaves a long fading wake of colour across the dark. Tiles far from any ring rest as faint
// threads of dark plum.
(function () {
  'use strict';

  const DEFAULT_SEED = 7164;

  // Add ?seed=<number> to the URL for a different pool.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const ripples = Gallery.createTruchetRipples({
    seed: seed,
    rng: Gallery.createRandom(seed),
    tileFraction: 0.05, // tile size as a fraction of the shorter side
    dropEvery: 6, // seconds between drops, on average
    maxDrops: 7,
    ringSpeed: 0.085, // the ring's speed, in shorter sides per second
    ringLife: 16, // seconds a ring keeps turning tiles
    cool: 0.3, // how quickly a lit tile cools, per second
    turnTime: 1.7, // seconds a tile takes to swing through a quarter turn
    ground: '#0d0309',
    floor: [74, 32, 72], // the colour of a tile at rest, deep plum
    warm: [150, 36, 66], // burgundy
    hot: [236, 158, 104], // brushed copper
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: ripples.setup,
    draw: ripples.draw,
  });
})();
