// Gold Slime Gathers the Green Rings of the Rain: a slime mold simulation where agents follow and
// reinforce fading trails, read as rain on a lake, in muted greens and gold. Thousands of agents
// crawl over a dark green grid. Each reads the trail ahead of it and to either side, turns toward
// the strongest scent, and lays down more trail as it goes, while the trail spreads and fades.
// Now and then a raindrop lands somewhere on the lake and sends out a ring, which gives off scent
// as it widens, so the agents are drawn to it and ride it outward, reinforcing it into a soft arc.
// The trails glow from deep moss green through sage to gold where they are strongest, and sink
// back into the dark behind each ring.
(function () {
  'use strict';

  const DEFAULT_SEED = 9090;

  // Add ?seed=<number> to the URL for a different fall of rain.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const slime = Gallery.createRainSlime({
    rng: Gallery.createRandom(seed),
    cellBudget: 24000, // grid cells, shared across the window's shape
    agents: 2000,
    speed: 0.8, // cells an agent moves per step
    senseDistance: 6, // cells ahead that an agent reads the trail
    senseAngle: 0.7, // radians to either side
    turn: 0.42, // radians an agent turns toward the stronger trail
    jitter: 0.22, // random wobble in an agent's heading, in radians
    deposit: 0.2, // trail an agent lays down each step
    decay: 0.925, // share of the trail left after each step, a little slower than rose, so the rings linger
    dropEvery: 2, // seconds between raindrops, on average
    ringSpeed: 11, // cells per second a ring widens
    ringLife: 7, // seconds a ring gives off scent
    ringScent: 1.5, // trail a ring adds per step, at full strength, to the cells it passes
    maxRings: 8,
    brightness: 0.3,
    palette: ['#050805', '#0f1c14', '#1f3a28', '#3e6244', '#7a9456', '#c4a84e', '#f0dc92'],
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: slime.setup,
    draw: slime.draw,
  });
})();
