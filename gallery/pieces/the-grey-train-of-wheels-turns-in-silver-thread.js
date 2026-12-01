// The Grey Train of Wheels Turns in Silver Thread: a flow field driven by layered noise, read as a
// clockmaker at work, in monochrome with fine grain. Thousands of particles drift along a field of
// directions, and each leaves a soft trail that fades into the dark. The field is made of two
// things added together: a train of six invisible wheels of different sizes, each carrying the
// flow round it, the neighbouring wheels turning in opposite directions as meshed gears do, and
// three layers of noise, a broad one for slow drift and finer ones for the shiver of a loose
// part, which bend every trail a little. Where the wheels' currents meet, the threads part and
// turn the other way, so the trails draw the teeth and turning of a movement that is never shown.
(function () {
  'use strict';

  const DEFAULT_SEED = 6501;
  const OCTAVES = 3; // layers of noise: broad drift, then finer shiver
  const NOISE_SCALE = 0.0026;
  const NOISE_DRIFT = 0.03; // how fast the noise itself changes, per second
  const NOISE_SHARE = 0.55; // how strongly the noise bends the flow, against the wheels' own
  const WHEELS = [
    // [x, y, reach], as fractions of the shorter side from the window's centre, and the reach of the flow
    [-0.62, -0.18, 0.34],
    [-0.2, 0.2, 0.3],
    [0.2, -0.22, 0.36],
    [0.66, 0.12, 0.3],
    [0.05, 0.62, 0.26],
    [-0.55, 0.62, 0.22],
  ];
  const DRIFT = 0.012; // how far a wheel's centre wanders, as a fraction of the shorter side
  const DRIFT_SPEED = 0.07; // radians per second of that wandering
  const TURN = 1; // the flow's strength round each wheel at its edge, before the noise

  // Add ?seed=<number> to the URL for a different movement.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);
  const phases = WHEELS.map(function () {
    return random.range(0, Gallery.TAU);
  });

  let centreX = 0;
  let centreY = 0;
  let short = 1;

  const field = Gallery.createTrailField({
    rng: random,
    background: '#080808',
    veil: 'rgba(8, 8, 8, 0.012)',
    veilEvery: 5,
    palette: ['#f4f4f2', '#d0d1d2', '#a9abad', '#80848a'],
    density: 1 / 760,
    speed: 30,
    lifeMin: 7,
    lifeMax: 14,
    alpha: 0.78,
    lineWidth: 1.15,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, t) {
      // Each wheel carries the flow round itself, the neighbours turning opposite ways.
      let fx = 0;
      let fy = 0;
      for (let i = 0; i < WHEELS.length; i++) {
        const w = WHEELS[i];
        const wx = centreX + (w[0] + DRIFT * Math.sin(DRIFT_SPEED * t + phases[i])) * short;
        const wy = centreY + (w[1] + DRIFT * Math.cos(DRIFT_SPEED * t * 0.8 + phases[i])) * short;
        const dx = x - wx;
        const dy = y - wy;
        const d = Math.hypot(dx, dy) + 1;
        const reach = w[2] * short;
        const strength = TURN * Math.exp(-(d * d) / (reach * reach * 1.6));
        const spin = i % 2 === 0 ? 1 : -1;
        fx += (-dy / d) * spin * strength;
        fy += (dx / d) * spin * strength;
      }
      // Layered noise adds its own direction, which bends the whole flow.
      const n = noise(x * NOISE_SCALE, y * NOISE_SCALE + t * NOISE_DRIFT) * Gallery.TAU * 2;
      fx += Math.cos(n) * NOISE_SHARE;
      fy += Math.sin(n) * NOISE_SHARE;
      return Math.atan2(fy, fx);
    },
  });

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height / 2;
    short = Math.min(size.width, size.height);
    field.setup(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: field.draw,
  });
})();
