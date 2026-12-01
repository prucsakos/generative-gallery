// A Green Rose Window Is Lit by a Thousand Gold Points: a strange attractor drawn point by
// point, read as a cathedral lit by candles, in muted greens and gold. Each new point follows
// from the last through two sine and cosine formulas, so the sequence wanders for ever without
// repeating and traces out a delicate figure. Tens of thousands of points are laid down every
// frame into a grid that counts how often each cell is visited, and a slow fade lets the
// figure shift as the formulas drift. Rarely visited cells glow a deep, muted green, and the
// places the points keep returning to shine gold, like a rose window lit from behind by
// candles. A pointed arch of fine gold lines frames it, and a row of small flames burns below.
(function () {
  'use strict';

  const DEFAULT_SEED = 1991;
  const GROUND = [8, 13, 10];
  const PALETTE = ['#080d0a', '#14241b', '#2b4a35', '#587a4a', '#9aa55a', '#d6b85c', '#f4e1a0'];
  const CELL_BUDGET = 90000; // grid cells, shared across the window's shape
  const POINTS_PER_FRAME = 36000;
  const FADE = 0.965; // share of each cell's count kept every frame
  const EXTENT = 2.7; // the figure's values lie roughly in [-EXTENT, EXTENT]
  const DRIFT_SPEED = 0.02; // how fast the formulas' constants change, per second
  const GOLD = [226, 190, 106];
  const CANDLES = 9;

  // Add ?seed=<number> to the URL for a different figure.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const phases = [random.range(0, 6.28), random.range(0, 6.28), random.range(0, 6.28), random.range(0, 6.28)];
  const flames = [];
  for (let i = 0; i < CANDLES; i++) {
    flames.push({ u: (i + 0.5) / CANDLES, phase: random.range(0, 6.28), rate: random.range(1.2, 2.4) });
  }

  // The attractor: points laid down one after another into a glowing density.
  const attractor = Gallery.createAttractorDensity({
    cellBudget: CELL_BUDGET,
    pointsPerFrame: POINTS_PER_FRAME,
    fade: FADE,
    extent: EXTENT,
    palette: PALETTE,
    x0: random.range(-0.5, 0.5),
    y0: random.range(-0.5, 0.5),
    // The formulas' constants at a time, each drifting slowly around a value that makes a rich figure.
    constants: function (time) {
      return {
        a: 1.5 + 0.12 * Math.sin(DRIFT_SPEED * time + phases[0]),
        b: -1.8 + 0.1 * Math.sin(DRIFT_SPEED * 0.8 * time + phases[1]),
        c: 1.6 + 0.12 * Math.sin(DRIFT_SPEED * 0.6 * time + phases[2]),
        d: 0.9 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + phases[3]),
      };
    },
  });

  function gold(alpha) {
    return 'rgba(' + GOLD[0] + ', ' + GOLD[1] + ', ' + GOLD[2] + ', ' + alpha + ')';
  }

  // A pointed arch in fine gold lines round the figure, with a second arch inside it. Each side rises
  // straight, then curves in to meet the other at the point.
  function drawArch(ctx, size) {
    const cx = size.width / 2;
    const base = size.height * 0.9;
    const half = Math.min(size.width * 0.3, size.height * 0.36);
    const spring = size.height * 0.3; // where the curve of the arch begins
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 2; k++) {
      const hw = half - k * 14;
      const springY = base - spring;
      const apexY = springY - hw * 1.5;
      ctx.strokeStyle = gold(k === 0 ? 0.55 : 0.28);
      ctx.beginPath();
      ctx.moveTo(cx - hw, base);
      ctx.lineTo(cx - hw, springY);
      ctx.bezierCurveTo(cx - hw, springY - hw * 0.8, cx - hw * 0.3, apexY + hw * 0.45, cx, apexY);
      ctx.bezierCurveTo(cx + hw * 0.3, apexY + hw * 0.45, cx + hw, springY - hw * 0.8, cx + hw, springY);
      ctx.lineTo(cx + hw, base);
      ctx.stroke();
    }
  }

  function drawCandles(ctx, size, time) {
    const base = size.height * 0.955;
    for (const f of flames) {
      const flicker = 0.78 + 0.22 * Math.sin(time * f.rate + f.phase) * Math.sin(time * f.rate * 0.43 + f.phase * 2);
      const fx = size.width * (0.12 + 0.76 * f.u);
      ctx.fillStyle = gold(0.1 * flicker);
      ctx.beginPath();
      ctx.arc(fx, base - 8, 22 * flicker, 0, Gallery.TAU);
      ctx.fill();
      ctx.fillStyle = gold(0.95);
      ctx.beginPath();
      ctx.ellipse(fx, base - 8, 2.4, 7 * flicker, 0, 0, Gallery.TAU);
      ctx.fill();
      ctx.strokeStyle = gold(0.45);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx, base);
      ctx.lineTo(fx, base + 14);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, 'rgb(' + GROUND.join(', ') + ')');
    attractor.draw(ctx, size, time);
    drawArch(ctx, size);
    drawCandles(ctx, size, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: attractor.setup,
    draw: draw,
  });
})();
