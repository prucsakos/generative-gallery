// The Loom Keeps Its Phases in Grey Thread: Lissajous curves with drifting
// phases, read as threads on a loom. A Lissajous curve is the path a point
// traces when it moves back and forth on two axes at different rates. Each
// thread here is one such curve, drawn in fine grey. The threads share a
// centre, and each one's phase drifts slowly, so the crossing threads keep
// reweaving the cloth. The palette is monochrome, with a fine grain.
(function () {
  'use strict';

  const DEFAULT_SEED = 3838;
  const PAPER = '#ecebe6';
  const THREAD = 'rgba(38, 38, 38, 0.22)';
  const THREAD_COUNT = 9;
  const SAMPLES = 900; // points per thread; enough to draw each curve smoothly
  const RADIUS_FRACTION = 0.46; // the curves' half-size as a fraction of each window side
  const PHASE_DRIFT = 0.03; // radians per second each thread's phase moves
  const MAX_FREQUENCY = 5;

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each thread: its two frequencies, its starting phase, and how fast it drifts.
  const threads = [];
  for (let i = 0; i < THREAD_COUNT; i++) {
    threads.push({
      fx: 1 + Math.floor(random.range(0, MAX_FREQUENCY)),
      fy: 1 + Math.floor(random.range(0, MAX_FREQUENCY)),
      phase: random.range(0, Math.PI * 2),
      drift: PHASE_DRIFT * random.range(0.5, 1.5) * (i % 2 === 0 ? 1 : -1),
    });
  }

  // Draws one thread: x runs at frequency fx and y at fy, with a phase offset.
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

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, PAPER);

    const cx = size.width / 2;
    const cy = size.height / 2;
    // Each axis spans its own side of the window, so the threads fill it.
    const rx = size.width * RADIUS_FRACTION;
    const ry = size.height * RADIUS_FRACTION;

    ctx.strokeStyle = THREAD;
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    for (const t of threads) {
      t.phase += t.drift * dt;
      strokeThread(ctx, t, cx, cy, rx, ry);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
