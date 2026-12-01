// A Thread of Cooling Glass: Lissajous curves drawn as molten glass. Each
// curve traces x = sin(a t + px), y = sin(b t + py), and its phases drift
// slowly apart, so the figures turn over without repeating. Each curve is
// built from a wide, dim glow, a narrower band, and a hot white core, added
// together so crossings burn brighter. Monochrome, over a near-black ground.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 9393;
  const BACKGROUND = '#060607';
  const CURVE_COUNT = 5;
  const SAMPLES = 800;
  const RATIOS = [[3, 2], [5, 4], [4, 3], [5, 6], [7, 4], [6, 5]];
  const PHASE_SPEED = 0.03; // radians per second, at most
  const BREATH_SPEED = 0.04; // how fast each curve swells and shrinks
  const LAYERS = [
    { width: 16, alpha: 0.05 }, // wide glow
    { width: 5, alpha: 0.18 }, // the glass itself
    { width: 1.4, alpha: 0.9 }, // the hot core
  ];

  // Add ?seed=<number> to the URL for a different set of curves.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const curves = [];
  for (let i = 0; i < CURVE_COUNT; i++) {
    const ratio = random.pick(RATIOS);
    curves.push({
      a: ratio[0],
      b: ratio[1],
      phaseX0: random.range(0, TAU),
      phaseY0: random.range(0, TAU),
      phaseXSpeed: random.range(-PHASE_SPEED, PHASE_SPEED),
      phaseYSpeed: random.range(-PHASE_SPEED, PHASE_SPEED),
      breath: random.range(0, TAU),
      scale: random.range(0.7, 1),
    });
  }

  // Traces one full period of a curve, centred at (cx, cy).
  function strokeCurve(ctx, curve, cx, cy, radius, phaseX, phaseY, lineWidth, alpha) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i++) {
      const t = (TAU * i) / SAMPLES;
      const x = cx + radius * Math.sin(curve.a * t + phaseX);
      const y = cy + radius * Math.sin(curve.b * t + phaseY);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const maxRadius = Math.min(size.width, size.height) * 0.42;

    // Adding the layers keeps the ground dark and brightens crossings.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#e8e8e4';
    for (const curve of curves) {
      const phaseX = curve.phaseX0 + curve.phaseXSpeed * time;
      const phaseY = curve.phaseY0 + curve.phaseYSpeed * time;
      const breath = 0.9 + 0.1 * Math.sin(BREATH_SPEED * time + curve.breath);
      const radius = maxRadius * curve.scale * breath;

      for (const layer of LAYERS) {
        strokeCurve(ctx, curve, cx, cy, radius, phaseX, phaseY, layer.width, layer.alpha);
      }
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
