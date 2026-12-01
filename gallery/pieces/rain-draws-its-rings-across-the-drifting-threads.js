// Rain Draws Its Rings Across the Drifting Threads: Lissajous curves with drifting
// phases, over a lake struck by rain. A Lissajous curve is the path a point traces
// when it swings on two axes at different rates. Here several pastel threads share
// a centre, and each thread's phase drifts slowly, so the crossings keep changing.
// Raindrops fall at seeded points across the pale water, and each sends out a
// ring that spreads and fades. The palette is pastel on a pale ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 7272;
  const WATER_TOP = '#f2f5f5';
  const WATER_BOTTOM = '#e3ebef';
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#f5e7a1'];
  const THREAD_COUNT = 6;
  const SAMPLES = 700; // points per thread
  const RADIUS_FRACTION = 0.4; // the curves' half-size as a fraction of each window side
  const PHASE_DRIFT = 0.025; // radians per second each thread's phase moves
  const MAX_FREQUENCY = 5;
  const RAIN_PERIOD = 2.6; // seconds between raindrops
  const RAIN_LIFE = 6; // seconds a ring stays visible
  const RAIN_SPEED = 26; // pixels per second a ring grows
  const RAIN_SLOTS = 48; // drop positions, reused in a cycle

  // Add ?seed=<number> to the URL for a different lake and weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each thread: its frequencies, starting phase, drift, and colour.
  const threads = [];
  for (let i = 0; i < THREAD_COUNT; i++) {
    threads.push({
      fx: 1 + Math.floor(random.range(0, MAX_FREQUENCY)),
      fy: 1 + Math.floor(random.range(0, MAX_FREQUENCY)),
      phase: random.range(0, Math.PI * 2),
      drift: PHASE_DRIFT * random.range(0.5, 1.5) * (i % 2 === 0 ? 1 : -1),
      colour: PASTELS[i % PASTELS.length],
    });
  }

  // Where each drop lands, as fractions of the window.
  const drops = [];
  for (let i = 0; i < RAIN_SLOTS; i++) {
    drops.push({ u: random.range(0.08, 0.92), v: random.range(0.08, 0.92) });
  }

  let elapsed = 0;

  function strokeThread(ctx, t, cx, cy, rx, ry) {
    ctx.beginPath();
    for (let k = 0; k <= SAMPLES; k++) {
      const u = (k / SAMPLES) * Math.PI * 2;
      const x = cx + Math.sin(t.fx * u + t.phase) * rx;
      const y = cy + Math.sin(t.fy * u) * ry;
      if (k === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  // Draws every ring still spreading from a recent drop.
  function drawRain(ctx, size, time) {
    const slot = Math.floor(time / RAIN_PERIOD);
    ctx.lineWidth = 1.2;
    for (let k = slot - 3; k <= slot; k++) {
      const age = time - k * RAIN_PERIOD;
      if (age < 0 || age > RAIN_LIFE) continue;
      const drop = drops[((k % RAIN_SLOTS) + RAIN_SLOTS) % RAIN_SLOTS];
      ctx.globalAlpha = 0.8 * (1 - age / RAIN_LIFE);
      ctx.strokeStyle = '#5f8fb8';
      ctx.beginPath();
      ctx.arc(drop.u * size.width, drop.v * size.height, age * RAIN_SPEED, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, WATER_TOP, WATER_BOTTOM);
    drawRain(ctx, size, time);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const rx = size.width * RADIUS_FRACTION;
    const ry = size.height * RADIUS_FRACTION;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.7;
    for (const t of threads) {
      t.phase += t.drift * dt;
      ctx.strokeStyle = t.colour;
      strokeThread(ctx, t, cx, cy, rx, ry);
    }
    ctx.globalAlpha = 1;
    elapsed = time;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
