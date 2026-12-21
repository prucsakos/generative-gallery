// The Clockmaker Winds His Brass Wheels Through the Umber Hush: a flow field driven by layered
// noise, read as a clockmaker at work, in warm earth tones. A flow field is a map of directions that
// thousands of particles follow, each leaving a thin trail. Here the map is made of two things added
// together: a set of invisible wheels, each of which turns the air around it in a circle, one way
// or the other in turn, so that neighbouring wheels run against each other like meshed gears; and three
// layers of noise, which bend the circles a little, so they are hand-cut and not stamped. The
// particles wind round the wheel hubs in brass and ochre arcs and pass from one wheel to the next at
// the places where two wheels meet. The wheels drift very slowly, so the whole movement keeps turning.
// The veil of dark umber that fades the trails is laid in rare, strong steps, so the ground stays clean.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const OCTAVES = 3;
  const NOISE_SCALE = 0.0014;
  const NOISE_DRIFT = 0.02;
  const WHEELS = 7;
  const NOISE_WEIGHT = 0.45; // how strongly the noise bends the wheels' circles

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  // Each wheel: where its hub is (as fractions of the window), its reach, and its own drift.
  const wheels = [];
  for (let i = 0; i < WHEELS; i++) {
    wheels.push({
      u: random.range(0.12, 0.88),
      v: random.range(0.14, 0.86),
      reach: random.range(0.16, 0.3), // of the shorter side
      dir: i % 2 === 0 ? 1 : -1, // wheels alternate their turning
      phase: random.range(0, TAU),
    });
  }

  let width = 1;
  let height = 1;

  const field = Gallery.createTrailField({
    rng: random,
    fluid: true,
    background: '#120a06',
    veil: 'rgba(18, 10, 6, 0.012)',
    veilEvery: 8, // laid one frame in eight, eight times as strong, so the umber fades out clean
    palette: ['#c8873a', '#a8602a', '#e2b062', '#8a4a22', '#d9a05b', '#b5703a', '#f0cf94'],
    density: 1 / 480,
    speed: 40,
    lifeMin: 12,
    lifeMax: 26,
    alpha: 0.4,
    lineWidth: 1.6,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      const short = Math.min(width, height);
      let vx = 0;
      let vy = 0;
      for (let i = 0; i < wheels.length; i++) {
        const wl = wheels[i];
        const hx = (wl.u + 0.02 * Math.sin(time * 0.05 + wl.phase)) * width;
        const hy = (wl.v + 0.02 * Math.cos(time * 0.043 + wl.phase)) * height;
        const dx = x - hx;
        const dy = y - hy;
        const d = Math.hypot(dx, dy) + 1e-3;
        const r = wl.reach * short;
        // The wheel's pull is strongest at a ring of about its reach and fades both ways.
        const ring = Math.exp(-Math.pow((d - r) / (0.6 * r), 2));
        // The tangent of the circle round the hub: the direction of travel for this wheel.
        vx += (-dy / d) * wl.dir * ring;
        vy += (dx / d) * wl.dir * ring;
      }
      // Layered noise bends the circles.
      const n = noise(x * NOISE_SCALE, y * NOISE_SCALE + time * NOISE_DRIFT) * TAU;
      vx += Math.cos(n) * NOISE_WEIGHT;
      vy += Math.sin(n) * NOISE_WEIGHT;
      return Math.atan2(vy, vx);
    },
  });

  function setup(ctx, size) {
    width = size.width;
    height = size.height;
    field.setup(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: field.draw,
  });
})();
