// A Hopalong Frost Forgets Its Pattern: a Hopalong attractor drawn point by
// point, in the monochrome of frost on a window. The Hopalong rule takes each
// point to the next with a square root and a sign, which gives the feathered,
// crystalline spread of frost. Its points are drawn as tiny grey marks, so the
// pattern builds slowly, and a faint veil lets old marks thaw and fade. The
// constants drift slowly, so the frost keeps forming and melting.
(function () {
  'use strict';

  const DEFAULT_SEED = 6464;
  const PAPER = '#eceeed';
  const FROST = 'rgba(30, 34, 36, 0.8)';
  const VEIL = 'rgba(236, 238, 237, 0.008)'; // painted each frame, so old marks slowly thaw
  const POINTS_PER_FRAME = 380;
  const BURN_IN = 150; // steps taken before drawing, so the rule settles onto its shape
  const MARK_RADIUS = 0.8; // pixels
  const SCALE_FRACTION = 0.062; // the attractor's size as a fraction of the shorter side, for a range of about ±10
  const DRIFT_PERIOD = 120; // seconds for the constants to make one slow loop
  const BASE = { a: 2.0, b: 1.0, c: 1.0 };
  const DRIFT = { a: 0.06, b: 0.04, c: 0.05 };

  // Add ?seed=<number> to the URL for a different frost.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let x = 0;
  let y = 0;
  let centreX = 0;
  let centreY = 0;
  let scale = 1;

  // The constants at a time: each drifts slowly around its base value.
  function constantsAt(time) {
    const phase = (2 * Math.PI * time) / DRIFT_PERIOD;
    return {
      a: BASE.a + DRIFT.a * Math.sin(phase),
      b: BASE.b + DRIFT.b * Math.sin(phase * 0.8 + 1.1),
      c: BASE.c + DRIFT.c * Math.sin(phase * 1.2 + 2.3),
    };
  }

  // One step of the Hopalong rule.
  function stepRule(k) {
    const nx = y - Math.sign(x) * Math.sqrt(Math.abs(k.b * x - k.c));
    y = k.a - x;
    x = nx;
  }

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height / 2;
    scale = Math.min(size.width, size.height) * SCALE_FRACTION;
    x = random.range(-0.5, 0.5);
    y = random.range(-0.5, 0.5);
    const k = constantsAt(0);
    for (let i = 0; i < BURN_IN; i++) {
      stepRule(k);
    }
    Gallery.fillBackground(ctx, size, PAPER);
  }

  function draw(ctx, size, dt, time) {
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const k = constantsAt(time);
    ctx.fillStyle = FROST;
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      stepRule(k);
      ctx.beginPath();
      ctx.arc(centreX + x * scale, centreY + y * scale, MARK_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
