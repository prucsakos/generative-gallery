// Pastel Currents Sway the Sea Fans of the Reef: a flow field driven by layered noise, read as a coral
// reef, in pastel colours on a pale ground. Thousands of particles drift upward along a field of
// directions built from three layers of noise, a broad one for the slow sway of the water and finer
// ones for the eddies round the coral, and each leaves a soft trail that fades into the pale
// water. The trails run in pink, apricot, butter, mint, sky and lilac, like fans and fronds of
// coral stirring in a current. Along the foot of the window lies a low reef of rounded pastel
// coral, on which the threads seem to grow.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9317;
  const WATER = '#f5f0e8';
  const PASTELS = ['#f0948e', '#f4b878', '#ecd870', '#7ec8a8', '#7ab0e4', '#b896e0'];
  const OCTAVES = 3; // layers of noise: broad sway, then finer eddies
  const FIELD_SCALE = 0.0021;
  const FIELD_DRIFT = 0.028; // how fast the field itself changes, per second
  const SWIRL = 1.25; // how far the noise turns a thread from straight up, in radians
  const SWAY = 0.35; // how far the whole current sways from side to side, in radians
  const REEF_HEIGHT = 0.12; // as a fraction of the window's height

  // Add ?seed=<number> to the URL for a different reef.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    background: WATER,
    veil: 'rgba(245, 240, 232, 0.05)',
    veilEvery: 5,
    palette: PASTELS,
    density: 1 / 650,
    speed: 30,
    lifeMin: 9,
    lifeMax: 17,
    alpha: 0.85,
    lineWidth: 2.2,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, t) {
      const turn = noise(x * FIELD_SCALE, y * FIELD_SCALE + t * FIELD_DRIFT) - 0.5;
      return -Math.PI / 2 + turn * 2 * SWIRL + SWAY * Math.sin(0.18 * t + y * 0.004);
    },
  });

  let corals = [];

  function setup(ctx, size) {
    field.setup(ctx, size);
    const rng = Gallery.createRandom(seed + 8);
    corals = [];
    let x = -10;
    while (x < size.width + 10) {
      const w = rng.range(26, 70);
      corals.push({ x: x + w / 2, w: w, h: rng.range(0.4, 1) * size.height * REEF_HEIGHT, colour: rng.pick(PASTELS), lobes: 2 + Math.floor(rng.range(0, 3)) });
      x += w * rng.range(0.55, 0.85);
    }
  }

  function draw(ctx, size, dt, time) {
    field.draw(ctx, size, dt, time);

    // The reef: rounded heads of coral along the foot, each a cluster of lobes. A pale rim is laid first,
    // a little larger, and the colour on top of it.
    const base = size.height * 1.01;
    for (let pass = 0; pass < 2; pass++) {
      const grow = pass === 0 ? 2.5 : 0;
      for (const c of corals) {
        ctx.fillStyle = pass === 0 ? 'rgba(255, 252, 246, 0.95)' : c.colour;
        ctx.beginPath();
        for (let k = 0; k < c.lobes; k++) {
          const lx = c.x + (k - (c.lobes - 1) / 2) * c.w * 0.4;
          const r = c.w * (0.32 + 0.1 * Math.sin(time * 0.3 + lx * 0.05)) + grow;
          ctx.moveTo(lx + r, base - c.h * 0.7);
          ctx.arc(lx, base - c.h * 0.7, r, 0, TAU);
        }
        ctx.rect(c.x - c.w * 0.45 - grow, base - c.h * 0.7, c.w * 0.9 + grow * 2, c.h * 0.7 + 4);
        ctx.fill();
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
