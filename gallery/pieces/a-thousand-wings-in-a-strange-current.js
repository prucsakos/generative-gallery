// A Thousand Wings in a Strange Current: a Clifford attractor, drawn point
// by point. Each point is the previous one passed through two sine-cosine
// formulas, so the sequence wanders without repeating, and the points gather
// into bands, like a flock turning over the same ground. The attractor's
// constants drift slowly, so the flock never settles into one shape.
(function () {
  'use strict';

  const DEFAULT_SEED = 8800;
  const BACKGROUND = '#0e0f11';
  const INK = '#e9e7e1';
  const POINTS_PER_FRAME = 3000;
  const VEIL = 'rgba(14, 15, 17, 0.02)'; // slow fade, so older points linger
  const POINT_ALPHA = 0.5;
  const EXTENT = 2.6; // the attractor's values lie roughly in [-EXTENT, EXTENT]
  const DRIFT_SPEED = 0.03; // how fast the constants change, per second

  // Add ?seed=<number> to the URL for a different starting point.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The walker's state and the starting point are kept between frames.
  let x = random.range(-0.5, 0.5);
  let y = random.range(-0.5, 0.5);

  // The constants of the map at a time. Each one drifts around a value
  // inside the chaotic range.
  function constantsAt(time) {
    return {
      a: -1.4 + 0.1 * Math.sin(DRIFT_SPEED * time),
      b: 1.6 + 0.08 * Math.sin(DRIFT_SPEED * 0.7 * time + 1),
      c: 1.0 + 0.1 * Math.sin(DRIFT_SPEED * 0.5 * time + 2),
      d: 0.7 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + 3),
    };
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function draw(ctx, size, dt, time) {
    // Fade the previous frame slightly, then plot this frame's points.
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const k = constantsAt(time);
    const scale = (Math.min(size.width, size.height) / 2) / EXTENT;
    const cx = size.width / 2;
    const cy = size.height / 2;

    ctx.fillStyle = INK;
    ctx.globalAlpha = POINT_ALPHA;
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      const nextX = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const nextY = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      x = nextX;
      y = nextY;
      ctx.fillRect(cx + x * scale, cy - y * scale, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
