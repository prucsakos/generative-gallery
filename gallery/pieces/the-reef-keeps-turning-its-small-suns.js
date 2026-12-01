// The Reef Keeps Turning Its Small Suns: nested spirographs in warm earth
// tones, like coral polyps around a shared centre. Each curve is a
// hypotrochoid, the path of a pen on a circle rolling inside a larger one.
// The curves turn slowly in alternating directions. A small dot travels
// along each curve, like a polyp feeding.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 2727;
  const BACKGROUND_CENTRE = '#3a2319';
  const BACKGROUND_EDGE = '#1c110c';
  const EARTH = ['#c8674a', '#e0a46b', '#8c4a32', '#d9b88f', '#b5793f'];
  const CURVE_COUNT = 5;
  const SAMPLES = 1200;
  const TURNS = 8 * Math.PI; // parameter range; covers the full pattern
  const RADIUS_FRACTION = 0.44; // outer radius as a fraction of the shorter side
  const TRAVEL_SPEED = 0.04; // fraction of a curve travelled per second by its dot

  // Add ?seed=<number> to the URL for different proportions.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Unit-free proportions: the outer circle has radius 1.
  const curves = [];
  for (let i = 0; i < CURVE_COUNT; i++) {
    const outer = 1 - i * 0.16;
    const rolling = outer * random.range(0.35, 0.5);
    curves.push({
      outer: outer,
      rolling: rolling,
      pen: rolling * random.range(0.5, 1.1),
      speed: random.range(0.02, 0.05) * (i % 2 === 0 ? 1 : -1),
      phase: random.range(0, TAU),
      colour: EARTH[i % EARTH.length],
    });
  }

  function pointAt(curve, t) {
    return Gallery.hypotrochoidPoint(curve.outer, curve.rolling, curve.pen, t);
  }

  function strokeCurve(ctx, curve, scale) {
    Gallery.strokeHypotrochoid(ctx, curve, scale, SAMPLES, TURNS);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillRadialGlow(ctx, size, BACKGROUND_CENTRE, BACKGROUND_EDGE);

    const scale = Math.min(size.width, size.height) * RADIUS_FRACTION;

    ctx.save();
    ctx.translate(size.width / 2, size.height / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < curves.length; i++) {
      const curve = curves[i];
      const angle = curve.phase + curve.speed * time;

      ctx.save();
      ctx.rotate(angle);
      ctx.strokeStyle = curve.colour;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1.4;
      strokeCurve(ctx, curve, scale);

      // The polyp: a dot that travels along its curve.
      const travel = (time * TRAVEL_SPEED + i / CURVE_COUNT) % 1;
      const head = pointAt(curve, TURNS * travel);
      ctx.globalAlpha = 1;
      ctx.fillStyle = curve.colour;
      ctx.beginPath();
      ctx.arc(head.x * scale, head.y * scale, 3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
