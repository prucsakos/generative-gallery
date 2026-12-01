// Unread Threads Wait Along the Dark Shelves: Lissajous curves with drifting
// phases, arranged like a library of unread books. A Lissajous curve is the path
// a point traces when it swings on two axes at different rates. Each neon thread
// is drawn as a stack of faint copies, offset in phase, so it reads like a row of
// spines on a shelf. Faint horizontal shelf rules run across the near-black
// window. The phases drift slowly, so the spines keep shifting, as unopened books
// would on a crowded shelf.
(function () {
  'use strict';

  const DEFAULT_SEED = 8989;
  const BACKGROUND = '#07080c';
  const SHELF = 'rgba(255, 255, 255, 0.05)';
  const NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000', '#00ff9c'];
  const THREAD_COUNT = 6;
  const SPINES = 7; // faint copies drawn per thread, offset in phase
  const SPINE_SPREAD = 0.12; // radians of phase between neighbouring spines
  const SAMPLES = 600; // points per curve
  const RADIUS_FRACTION = 0.4; // the curves' half-size as a fraction of each window side
  const PHASE_DRIFT = 0.02; // radians per second each thread's phase moves
  const SHELF_COUNT = 10;
  const MAX_FREQUENCY = 5;

  // Add ?seed=<number> to the URL for a different shelf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each thread: its frequencies, starting phase, drift, and neon colour.
  const threads = [];
  for (let i = 0; i < THREAD_COUNT; i++) {
    threads.push({
      fx: 1 + Math.floor(random.range(0, MAX_FREQUENCY)),
      fy: 1 + Math.floor(random.range(0, MAX_FREQUENCY)),
      phase: random.range(0, Math.PI * 2),
      drift: PHASE_DRIFT * random.range(0.5, 1.5) * (i % 2 === 0 ? 1 : -1),
      colour: NEON[i % NEON.length],
    });
  }

  // Draws one curve at a given phase offset.
  function strokeCurve(ctx, t, phase, cx, cy, rx, ry) {
    ctx.beginPath();
    for (let k = 0; k <= SAMPLES; k++) {
      const u = (k / SAMPLES) * Math.PI * 2;
      const x = cx + Math.sin(t.fx * u + phase) * rx;
      const y = cy + Math.sin(t.fy * u) * ry;
      if (k === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function drawShelves(ctx, size) {
    ctx.strokeStyle = SHELF;
    ctx.lineWidth = 1;
    for (let i = 1; i <= SHELF_COUNT; i++) {
      const y = Math.round((i / (SHELF_COUNT + 1)) * size.height) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size.width, y);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    drawShelves(ctx, size);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const rx = size.width * RADIUS_FRACTION;
    const ry = size.height * RADIUS_FRACTION;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const t of threads) {
      t.phase += t.drift * dt;
      ctx.strokeStyle = t.colour;
      // A stack of faint spines, each slightly out of phase with the last.
      for (let s = 0; s < SPINES; s++) {
        ctx.globalAlpha = 0.08 + 0.3 * (s / SPINES);
        ctx.lineWidth = 0.8 + 0.6 * (s / SPINES);
        strokeCurve(ctx, t, t.phase + (s - SPINES / 2) * SPINE_SPREAD, cx, cy, rx, ry);
      }
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
