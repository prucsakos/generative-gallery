// The Storm Learns to Turn: nested spirographs. Each is a hypotrochoid, the
// curve a point traces on a small circle rolling inside a larger one. The
// four curves share a centre and turn at slightly different speeds. A slow
// swell of "tension" brightens the lines and quickens the turning, then
// lets it ease, which reads as a storm gathering and passing. Only the
// pen point of the outer curve is red.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3131;
  const BACKGROUND = '#0c0c0c';
  const INK = '#f4f2ee';
  const RED = '#d7261e';
  const CURVE_COUNT = 4;
  const SAMPLES = 1400;
  const TURNS = 8 * Math.PI; // parameter range; covers the full pattern
  const CYCLE = 60; // seconds for one swell and ease
  const RADIUS_FRACTION = 0.42; // outer radius as a fraction of the shorter side

  // Add ?seed=<number> to the URL for different proportions.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Proportions are unit-free: the outer circle has radius 1, and each inner
  // curve is smaller and turns at its own speed.
  const curves = [];
  for (let i = 0; i < CURVE_COUNT; i++) {
    const outer = 1 - i * 0.2;
    const rolling = outer * random.range(0.3, 0.45);
    curves.push({
      outer: outer,
      rolling: rolling,
      pen: rolling * random.range(0.6, 1.2),
      speed: random.range(0.03, 0.07) * (i % 2 === 0 ? 1 : -1),
      phase: random.range(0, TAU),
    });
  }

  // Point on a hypotrochoid at parameter t, in unit radius.
  function pointAt(curve, t) {
    return Gallery.hypotrochoidPoint(curve.outer, curve.rolling, curve.pen, t);
  }

  // 0 at calm, 1 at the height of the storm.
  function tensionAt(time) {
    return 0.5 + 0.5 * Math.sin((TAU * time) / CYCLE - Math.PI / 2);
  }

  function strokeCurve(ctx, curve, scale) {
    Gallery.strokeHypotrochoid(ctx, curve, scale, SAMPLES, TURNS);
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const tension = tensionAt(time);
    const scale = Math.min(size.width, size.height) * RADIUS_FRACTION;

    ctx.save();
    ctx.translate(size.width / 2, size.height / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Storm turns faster as tension rises.
    const turnBoost = 0.6 + 0.8 * tension;

    for (let i = 0; i < curves.length; i++) {
      const curve = curves[i];
      const angle = curve.phase + curve.speed * turnBoost * time;

      ctx.save();
      ctx.rotate(angle);
      ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.25 + 0.5 * tension * (1 - i / CURVE_COUNT);
      ctx.lineWidth = 1.2;
      strokeCurve(ctx, curve, scale);
      ctx.restore();
    }

    // The outer curve's rolling circle, and the pen point that traces it.
    const lead = curves[0];
    const leadAngle = lead.phase + lead.speed * turnBoost * time;
    const headT = (TURNS * ((time * 0.15) % 1));
    const head = pointAt(lead, headT);

    ctx.save();
    ctx.rotate(leadAngle);
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, lead.outer * scale, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(head.x * scale, head.y * scale, 5, 0, TAU);
    ctx.fill();

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
