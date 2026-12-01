// A Charcoal Ring Folds in the Falling Snow: differential growth of a closed line,
// read as snow falling on a mountain pass, in charcoal with teal and pale silver. A
// small loop grows as each edge lengthens and splits, and its points push one
// another apart, so the line folds and spreads like a drift of snow settling
// across a pass. The line changes colour along its length, from teal through pale
// silver, and a faint halo spreads around it. Snow drifts down in front of a
// charcoal ridge of mountains, and a gentle breeze leans the whole ring sideways.
// When the ring has spread a long way, it begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 5151;
  const SKY_TOP = '#171c1f';
  const SKY_BOTTOM = '#2a3236';
  const RIDGE_FAR = '#20282b';
  const RIDGE_NEAR = '#161c1f';
  const TEAL = [48, 138, 144];
  const SILVER = [214, 224, 228];
  const BINS = 14; // the loop is drawn in this many colour stretches
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the growth slow and stable
  const CYCLE = 100; // seconds from the start loop to the full ring, then it begins again
  const BREEZE = 18; // pixels per second the breeze leans the ring, back and forth
  const SNOW_COUNT = 120;

  // Add ?seed=<number> to the URL for a different drift.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, 3);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.04,
    edgeRest: 0.012,
    edgeSplit: 0.018,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: 420,
  });

  let cycleStart = 0;
  let offset = 0;
  let flakes = [];
  let ridgeFar = [];
  let ridgeNear = [];

  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    offset = random.range(0, 1);
  }

  function buildRidge(size, baseline, amplitude, scale, shift) {
    const points = [];
    for (let x = 0; x <= size.width + 10; x += 10) {
      points.push({ x: x, y: size.height * baseline - amplitude * noise(x * scale + shift, shift) });
    }
    return points;
  }

  function setup(ctx, size) {
    reset(size, 0);
    flakes = [];
    for (let i = 0; i < SNOW_COUNT; i++) {
      flakes.push({
        x: random.range(0, size.width),
        y: random.range(0, size.height),
        fall: random.range(14, 36),
        drift: random.range(-6, 6),
        size: random.range(0.8, 2.1),
        phase: random.range(0, Math.PI * 2),
      });
    }
    ridgeFar = buildRidge(size, 0.84, size.height * 0.2, 0.0035, 2);
    ridgeNear = buildRidge(size, 0.95, size.height * 0.14, 0.006, 9);
  }

  function drawRidge(ctx, size, points, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  // The colour for a stretch of the line: teal near its start, through to pale silver.
  function colourOf(t) {
    const f = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
    return 'rgb(' + Math.round(TEAL[0] + (SILVER[0] - TEAL[0]) * f) + ', ' +
      Math.round(TEAL[1] + (SILVER[1] - TEAL[1]) * f) + ', ' +
      Math.round(TEAL[2] + (SILVER[2] - TEAL[2]) * f) + ')';
  }

  // Strokes the closed line in colour stretches, so it changes colour along its length.
  function strokeColoured(ctx, points, lineWidth, alpha, lean) {
    const n = points.length;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    for (let b = 0; b < BINS; b++) {
      const from = Math.floor((b / BINS) * n);
      const to = Math.floor(((b + 1) / BINS) * n);
      if (to <= from) continue;
      ctx.strokeStyle = colourOf((b / BINS + offset) % 1);
      ctx.beginPath();
      for (let i = from; i <= to; i++) {
        const p = points[i % n];
        if (i === from) {
          ctx.moveTo(p.x + lean, p.y);
        } else {
          ctx.lineTo(p.x + lean, p.y);
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawSnow(ctx, size, dt, time) {
    ctx.fillStyle = 'rgb(' + SILVER[0] + ', ' + SILVER[1] + ', ' + SILVER[2] + ')';
    for (const f of flakes) {
      f.y += f.fall * dt;
      f.x += (f.drift + 6 * Math.sin(time * 0.4 + f.phase)) * dt;
      if (f.y > size.height + 4) {
        f.y = -4;
        f.x = random.range(0, size.width);
      }
      if (f.x < -4) f.x = size.width + 4;
      if (f.x > size.width + 4) f.x = -4;
      ctx.globalAlpha = 0.45 + 0.4 * (f.size / 2.1);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
    drawRidge(ctx, size, ridgeFar, RIDGE_FAR);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    // The breeze leans the whole ring slowly one way, then the other.
    const lean = BREEZE * Math.sin(time * 0.3);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    strokeColoured(ctx, loop.points, 6, 0.1, lean);
    strokeColoured(ctx, loop.points, 1.6, 0.95, lean);

    drawRidge(ctx, size, ridgeNear, RIDGE_NEAR);
    drawSnow(ctx, size, dt, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
