// Ripples Pass Through the Golden Sunflower: two techniques from the gallery, joined.
// From "A Sheet of Glass Swirls Around Its Bright Heart", a phyllotaxis spiral: points
// set at the golden angle, as in a sunflower head, so they pack evenly outward. From
// "Seven Candles Ripple the Pale Nave", wave interference: ripples from several moving
// sources that add and cancel. Here three slow sources send ripples across the
// sunflower, and each point reads the sum of the ripples where it sits. Where the sum
// is high a point swells and turns gold; where it is low it shrinks and sinks into
// deep green. The ripples seem to travel through the seeds, and the bands they make
// slide and fold as the sources drift. Neither technique does this alone: the spiral
// has no waves, and the waves have no seeds to move through.
(function () {
  'use strict';

  const DEFAULT_SEED = 5588;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.5 degrees
  const POINT_COUNT = 1500;
  const GROUND_CENTRE = '#16281d';
  const GROUND_EDGE = '#08110b';
  const GREEN = [46, 84, 58];
  const GOLD = [236, 200, 108];
  const SOURCES = 3;
  const WAVELENGTH = 0.16; // of the shorter side
  const WAVE_SPEED = 0.2; // how fast the ripples travel, in wavelengths per second
  const DRIFT_SPEED = 0.05; // radians per second the sources travel their paths
  const REACH = 0.47; // the spiral's reach, as a fraction of each half-side
  const EDGE = 2.0; // how sharply the sum is squashed into low and high

  // Add ?seed=<number> to the URL for a different start in the sources' paths.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  const sources = [];
  for (let i = 0; i < SOURCES; i++) {
    sources.push({
      u: random.range(0.3, 0.7),
      v: random.range(0.3, 0.7),
      swingU: random.range(0.18, 0.34),
      swingV: random.range(0.14, 0.28),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.7, 1.3),
    });
  }

  let xs = null;
  let ys = null;
  let fractions = null;
  let unit = 1;
  let short = 1;

  // Lays out the sunflower: every point at its golden-angle position, once.
  function setup(ctx, size) {
    const rx = size.width * REACH;
    const ry = size.height * REACH;
    const cx = size.width / 2;
    const cy = size.height / 2;
    xs = new Float32Array(POINT_COUNT);
    ys = new Float32Array(POINT_COUNT);
    fractions = new Float32Array(POINT_COUNT);
    for (let n = 0; n < POINT_COUNT; n++) {
      const fraction = Math.sqrt((n + 0.5) / POINT_COUNT);
      const angle = n * GOLDEN_ANGLE + startTurn;
      xs[n] = cx + Math.cos(angle) * fraction * rx;
      ys[n] = cy + Math.sin(angle) * fraction * ry;
      fractions[n] = fraction;
    }
    unit = Math.min(rx, ry) / Math.sqrt(POINT_COUNT);
    short = Math.min(size.width, size.height);
  }

  function draw(ctx, size, dt, time) {
    const radius = Math.hypot(size.width, size.height) / 2;
    const ground = ctx.createRadialGradient(size.width / 2, size.height / 2, 0, size.width / 2, size.height / 2, radius);
    ground.addColorStop(0, GROUND_CENTRE);
    ground.addColorStop(1, GROUND_EDGE);
    Gallery.fillBackground(ctx, size, ground);

    const k = (2 * Math.PI) / (WAVELENGTH * short);
    const phaseNow = WAVE_SPEED * 2 * Math.PI * time;
    const centres = sources.map(function (s) {
      const a = s.phase + DRIFT_SPEED * s.rate * time;
      return { x: (s.u + s.swingU * Math.cos(a)) * size.width, y: (s.v + s.swingV * Math.sin(2 * a)) * size.height };
    });

    for (let n = 0; n < POINT_COUNT; n++) {
      // The sum of every source's ripple where this point sits.
      let total = 0;
      for (let s = 0; s < centres.length; s++) {
        const dx = xs[n] - centres[s].x;
        const dy = ys[n] - centres[s].y;
        const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        total += Math.cos(k * dist - phaseNow) / Math.sqrt(dist / short + 0.1);
      }
      const level = 0.5 + 0.5 * Math.tanh((total / SOURCES) * EDGE * 1.8);

      // High points swell and turn gold; low points shrink and sink into green.
      const r = GREEN[0] + (GOLD[0] - GREEN[0]) * level;
      const g = GREEN[1] + (GOLD[1] - GREEN[1]) * level;
      const b = GREEN[2] + (GOLD[2] - GREEN[2]) * level;
      ctx.fillStyle = 'rgb(' + Math.round(r) + ', ' + Math.round(g) + ', ' + Math.round(b) + ')';
      ctx.globalAlpha = 0.5 + 0.45 * level;
      ctx.beginPath();
      ctx.arc(xs[n], ys[n], unit * (0.28 + 0.62 * level) * (1 - 0.25 * fractions[n]), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
