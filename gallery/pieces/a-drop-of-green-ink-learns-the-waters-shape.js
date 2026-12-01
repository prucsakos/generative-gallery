// A Drop of Green Ink Learns the Water's Shape: differential growth of a closed
// line, drawn as a drop of ink spreading in still water. A small loop grows as
// each edge lengthens and splits, and its points push one another apart, so the
// outline folds and spreads outward. Around it, a soft halo of the same ink
// disperses into the water. The line changes colour around its length, from
// deep green through olive into gold, so the ink looks mixed rather than flat.
(function () {
  'use strict';

  const DEFAULT_SEED = 6262;
  const WATER_TOP = '#0f1d17';
  const WATER_BOTTOM = '#17301f';
  const INK = ['#1f3b2c', '#2f5139', '#3d5a3e', '#6f8b4e', '#9a9a4e', '#c9a24a', '#e6c86a'];
  const BINS = 14; // the loop is drawn in this many colour stretches
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the spread slow and stable
  const CYCLE = 75; // seconds from the drop to the full bloom, then it begins again
  const HALO_PASSES = 3; // soft copies of the line, which fade as the ink disperses

  // Add ?seed=<number> to the URL for a different drop.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.035,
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
  let gradient = null;

  // Starts a small drop at the centre of the window.
  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    offset = random.range(0, 1);
  }

  function setup(ctx, size) {
    reset(size, 0);
  }

  // The water: a soft dark gradient behind the ink.
  function drawWater(ctx, size) {
    const water = ctx.createLinearGradient(0, 0, 0, size.height);
    water.addColorStop(0, WATER_TOP);
    water.addColorStop(1, WATER_BOTTOM);
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // Strokes the closed line in colour stretches, so it changes colour around
  // its length.
  function strokeColoured(ctx, points, lineWidth, alpha) {
    const n = points.length;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    for (let b = 0; b < BINS; b++) {
      const from = Math.floor((b / BINS) * n);
      const to = Math.floor(((b + 1) / BINS) * n);
      if (to <= from) continue;
      const t = (b / BINS + offset) % 1;
      ctx.strokeStyle = Gallery.paletteAt(INK, t);
      ctx.beginPath();
      for (let i = from; i <= to; i++) {
        const p = points[i % n];
        if (i === from) {
          ctx.moveTo(p.x, p.y);
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    drawWater(ctx, size);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // The halo: wider, fainter copies of the line, as the ink spreads.
    for (let k = HALO_PASSES; k >= 1; k--) {
      strokeColoured(ctx, points, 2 + k * 6, 0.05);
    }
    // The ink itself.
    strokeColoured(ctx, points, 1.6, 0.9);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
