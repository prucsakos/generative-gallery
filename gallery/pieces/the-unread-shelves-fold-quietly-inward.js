// The Unread Shelves Fold Quietly Inward: differential growth of a closed line,
// over faint shelf rules. A small loop of points grows as each edge lengthens
// and splits, while the points push one another apart, so the outline folds
// slowly like pages that were never opened. The line is deep umber on a pale
// parchment ground, and one stretch carries a single ochre accent.
(function () {
  'use strict';

  const DEFAULT_SEED = 7373;
  const PAPER_TOP = '#f3ead8';
  const PAPER_BOTTOM = '#e6d6b8';
  const SHELF = 'rgba(107, 90, 58, 0.14)';
  const LINE = 'rgba(92, 56, 36, 0.9)';
  const ACCENT = '#c8793a';
  const SHELF_COUNT = 9;
  const START_COUNT = 28;
  const ACCENT_FRACTION = 0.1; // share of the loop that carries the ochre accent
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the folding slow and stable
  const CYCLE = 70; // seconds from the start loop to the full fold, then it begins again

  // Add ?seed=<number> to the URL for a different fold.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.05,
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
  let accentStart = 0;

  // Starts a small loop at the centre of the window.
  function reset(size, time) {
    loop.reset(size, START_COUNT);
    accentStart = random.range(0, loop.points.length);
    cycleStart = time;
  }

  function setup(ctx, size) {
    reset(size, 0);
  }

  // Faint horizontal shelf rules, evenly spaced, drawn beneath the fold.
  function drawShelves(ctx, size) {
    ctx.strokeStyle = SHELF;
    ctx.lineWidth = 1;
    for (let i = 1; i <= SHELF_COUNT; i++) {
      const y = Math.round((i / (SHELF_COUNT + 1)) * size.height) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size.width, y);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    const paper = ctx.createLinearGradient(0, 0, 0, size.height);
    paper.addColorStop(0, PAPER_TOP);
    paper.addColorStop(1, PAPER_BOTTOM);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size.width, size.height);

    drawShelves(ctx, size);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }

    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;

    // The line is one closed path, stroked in deep umber.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    });
    ctx.closePath();
    ctx.stroke();

    // The ochre accent runs along one stretch of the line.
    const n = points.length;
    const span = Math.max(2, Math.floor(n * ACCENT_FRACTION));
    const start = Math.floor(accentStart) % n;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let k = 0; k <= span; k++) {
      const p = points[(start + k) % n];
      if (k === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
