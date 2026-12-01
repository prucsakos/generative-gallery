// Grey Wind Drives the Snow Through the Pass: a flow field driven by layered noise, read
// as snow falling on a mountain pass, in monochrome with fine grain. Thousands of
// particles drift along a field of directions built from three layers of noise, a broad
// one for the large drifts and finer ones for the eddies within them. A steady wind from
// the left leans the field down and to the right, so the snow falls slantwise while it
// swirls, and each flake leaves a soft pale trail that fades slowly. Three ridges of
// mountains stand in front, each darker than the one behind, with a notch for the pass
// between them, and a few near flakes cross in front of everything.
(function () {
  'use strict';

  const DEFAULT_SEED = 8830;
  const NIGHT = '#0a0b0c';
  const OCTAVES = 3; // layers of noise: broad drifts, then finer eddies
  const FIELD_SCALE = 0.0019; // smaller value gives larger swirls
  const FIELD_DRIFT = 0.025; // how fast the field itself changes, per second
  const SWIRL = 1.7; // how far the noise turns a flake from the wind, in radians
  const WIND = Math.PI / 2 - 0.55; // the wind's direction: down and to the right
  const RIDGES = [
    { colour: '#2d3033', base: 0.8, rise: 0.2, scale: 0.0026, shift: 3 },
    { colour: '#1b1d1f', base: 0.9, rise: 0.17, scale: 0.0042, shift: 11 },
    { colour: '#0c0d0e', base: 1.0, rise: 0.15, scale: 0.0065, shift: 23 },
  ];
  const NEAR_FLAKES = 70;

  // Add ?seed=<number> to the URL for a different fall of snow.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);
  const ridgeNoise = Gallery.createLayeredNoise(random, 3);

  const field = Gallery.createTrailField({
    rng: random,
    background: NIGHT,
    veil: 'rgba(10, 11, 12, 0.075)',
    palette: ['#f4f4f2', '#d2d4d5', '#aeb1b3', '#8a8e91'],
    density: 1 / 1000,
    speed: 28,
    lifeMin: 7,
    lifeMax: 14,
    alpha: 0.8,
    lineWidth: 1.6,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      const turn = noise(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT) - 0.5;
      return WIND + turn * 2 * SWIRL;
    },
  });

  let ridges = [];
  let flakes = [];

  function setup(ctx, size) {
    field.setup(ctx, size);
    ridges = RIDGES.map(function (r) {
      const points = [];
      for (let x = 0; x <= size.width + 10; x += 10) {
        // A broad dip in the middle of the far ridge makes the pass.
        const dip = r === RIDGES[0] ? 0.09 * Math.exp(-Math.pow((x / size.width - 0.55) / 0.14, 2)) : 0;
        points.push({ x: x, y: size.height * (r.base - dip) - size.height * r.rise * ridgeNoise(x * r.scale, r.shift) });
      }
      return { colour: r.colour, points: points };
    });
    const rng = Gallery.createRandom(seed + 5);
    flakes = [];
    for (let i = 0; i < NEAR_FLAKES; i++) {
      flakes.push({ x: rng.range(0, size.width), y: rng.range(0, size.height), size: rng.range(1, 2.6), fall: rng.range(18, 46) });
    }
  }

  function drawRidge(ctx, size, ridge) {
    ctx.fillStyle = ridge.colour;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of ridge.points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    field.draw(ctx, size, dt, time);
    for (const ridge of ridges) drawRidge(ctx, size, ridge);

    // Near flakes cross in front of the mountains, turned by the same field.
    ctx.fillStyle = 'rgb(240, 240, 238)';
    ctx.globalAlpha = 0.75;
    for (const f of flakes) {
      const a = WIND + (noise(f.x * FIELD_SCALE, f.y * FIELD_SCALE + time * FIELD_DRIFT) - 0.5) * 2 * SWIRL;
      f.x = Gallery.wrap(f.x + Math.cos(a) * f.fall * dt, size.width);
      f.y = Gallery.wrap(f.y + Math.sin(a) * f.fall * dt, size.height);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Gallery.TAU);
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
