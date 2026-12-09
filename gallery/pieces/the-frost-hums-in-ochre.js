// The Frost Hums in Ochre: Lissajous curves seen through frosted glass. Each
// curve traces x = sin(a t + px), y = sin(b t + py), and its phases drift
// slowly apart, so the figures turn over without repeating. Each curve is
// drawn as a wide, pale halo, like light caught in frost, and a thin warm
// core. The palette is ochre, rust and sand on a cold slate ground.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const GROUND_CENTRE = '#3b3a3e';
  const GROUND_EDGE = '#17161a';
  const EARTH = ['#e0a46b', '#c8674a', '#d9b88f', '#b5793f', '#8c4a32'];
  const FROST = 'rgba(230, 228, 222, 0.5)';
  const CURVE_COUNT = 6;
  const SAMPLES = 700;
  const RATIOS = [[3, 2], [5, 4], [4, 3], [5, 6], [7, 4], [6, 5]];
  const PHASE_SPEED = 0.03; // radians per second, at most
  const BREATH_SPEED = 0.04; // how fast each curve swells and shrinks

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
      scale: random.range(0.65, 1),
      colour: EARTH[i % EARTH.length],
    });
  }

  // Traces one full period of a curve, centred at (cx, cy). The halo and the
  // core share this path, so it is traced once a frame and stroked twice.
  function tracePath(curve, cx, cy, radius, phaseX, phaseY) {
    const path = new Path2D();
    for (let i = 0; i <= SAMPLES; i++) {
      const t = (TAU * i) / SAMPLES;
      const x = cx + radius * Math.sin(curve.a * t + phaseX);
      const y = cy + radius * Math.sin(curve.b * t + phaseY);
      if (i === 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }
    return path;
  }

  function strokePath(ctx, path, lineWidth, alpha, colour) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = lineWidth;
    ctx.stroke(path);
  }

  // The ground never changes, so it is painted once, at the canvas's own
  // pixel size, and copied pixel for pixel each frame. A plain copy costs far
  // less than filling a radial gradient over the whole window every frame.
  let ground = null;

  function paintGround(ctx, size) {
    ground = document.createElement('canvas');
    ground.width = ctx.canvas.width;
    ground.height = ctx.canvas.height;
    const groundCtx = ground.getContext('2d');
    groundCtx.setTransform(ctx.getTransform());
    Gallery.fillRadialGlow(groundCtx, size, GROUND_CENTRE, GROUND_EDGE);
  }

  function setup(ctx, size) {
    paintGround(ctx, size);
  }

  function draw(ctx, size, dt, time) {
    if (ground.width !== ctx.canvas.width || ground.height !== ctx.canvas.height) {
      paintGround(ctx, size);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0);
    ctx.restore();

    const cx = size.width / 2;
    const cy = size.height / 2;
    const maxRadius = Math.min(size.width, size.height) * 0.42;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const curve of curves) {
      const phaseX = curve.phaseX0 + curve.phaseXSpeed * time;
      const phaseY = curve.phaseY0 + curve.phaseYSpeed * time;
      const breath = 0.92 + 0.08 * Math.sin(BREATH_SPEED * time + curve.breath);
      const radius = maxRadius * curve.scale * breath;

      // Frost halo, then the warm core on top.
      const path = tracePath(curve, cx, cy, radius, phaseX, phaseY);
      strokePath(ctx, path, 9, 0.12, FROST);
      strokePath(ctx, path, 2.2, 0.7, curve.colour);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
