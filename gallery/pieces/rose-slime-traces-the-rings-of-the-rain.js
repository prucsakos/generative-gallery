// Rose Slime Traces the Rings of the Rain: a slime mold simulation where agents follow and
// reinforce fading trails, read as rain on a lake, in amber and rose fading into black. Thousands
// of agents crawl over a dark grid. Each reads the trail ahead of it and to either side, turns
// toward the strongest scent, and lays down more trail as it goes, while the trail spreads and
// fades. Now and then a raindrop lands somewhere on the lake and sends out a ring, and the ring
// gives off scent as it widens, so the agents are drawn to it and ride it outward, reinforcing
// it into a glowing arc that fades into the dark behind. Colour runs from black through rose to
// amber as the trail grows stronger. The simulation steps on a fixed 60 Hz clock and each frame
// is painted between the last two steps, so the rings glide at the same pace at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 4141;

  // Add ?seed=<number> to the URL for a different fall of rain.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const slime = Gallery.createRainSlime({
    rng: Gallery.createRandom(seed),
    fluid: true, // steps on a fixed clock, so the pace does not follow the refresh rate
    stepsPerSecond: 60, // the pace the piece was tuned at: one step per 60 Hz frame
    cellBudget: 22000, // grid cells, shared across the window's shape
    agents: 1700,
    speed: 0.85, // cells an agent moves per step
    senseDistance: 6, // cells ahead that an agent reads the trail
    senseAngle: 0.7, // radians to either side
    turn: 0.45, // radians an agent turns toward the stronger trail
    jitter: 0.16, // random wobble in an agent's heading, in radians
    deposit: 0.35, // trail an agent lays down each step
    decay: 0.915, // share of the trail left after each step
    dropEvery: 1.5, // seconds between raindrops, on average
    ringSpeed: 13, // cells per second a ring widens
    ringLife: 5.5, // seconds a ring gives off scent
    ringScent: 1.3, // trail a ring adds per step, at full strength, to the cells it passes
    maxRings: 9,
    brightness: 0.5,
    palette: ['#040203', '#240a15', '#6b1731', '#b8344f', '#e6764a', '#ffc16b', '#ffe6b4'],
  });

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: slime.setup,
    draw: slime.draw,
  });
})();
