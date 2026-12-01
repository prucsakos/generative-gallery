// A Plume of Colour in Still Water: a Clifford attractor drawn point by point,
// in pastel. Each point follows from the last through two sine-cosine
// formulas, so the sequence wanders without repeating. The colour depends on
// where each point lies around the centre, so the points gather into plumes,
// like ink released into still water. Points are drawn with multiply
// blending over a pale ground, so colours deepen where they overlap.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f5f2ec';
  const VEIL = 'rgba(245, 242, 236, 0.012)'; // slow fade, so plumes linger
  const PALETTE = Gallery.palettes.pastel;
  const POINTS_PER_FRAME = 2500;
  const POINT_RADIUS = 0.9;
  const POINT_ALPHA = 0.35;
  const EXTENT = 2.6; // the attractor's values lie roughly in [-EXTENT, EXTENT]
  const DRIFT_SPEED = 0.025; // how fast the constants change, per second

  // Add ?seed=<number> to the URL for a different starting point.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The walker's state, kept between frames.
  let x = random.range(-0.5, 0.5);
  let y = random.range(-0.5, 0.5);

  // The constants of the map at a time, each drifting around a chaotic value.
  function constantsAt(time) {
    return {
      a: -1.4 + 0.1 * Math.sin(DRIFT_SPEED * time),
      b: 1.6 + 0.08 * Math.sin(DRIFT_SPEED * 0.7 * time + 1),
      c: 1.0 + 0.1 * Math.sin(DRIFT_SPEED * 0.5 * time + 2),
      d: 0.7 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + 3),
    };
  }

  // The palette colour for a point, from its angle around the centre.
  function colourFor(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return PALETTE[Math.floor(turn * PALETTE.length) % PALETTE.length];
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const k = constantsAt(time);
    const scale = (Math.min(size.width, size.height) / 2) / EXTENT;
    const cx = size.width / 2;
    const cy = size.height / 2;

    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = POINT_ALPHA;
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      const nextX = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const nextY = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      x = nextX;
      y = nextY;

      ctx.fillStyle = colourFor(x, y);
      ctx.beginPath();
      ctx.arc(cx + x * scale, cy - y * scale, POINT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
