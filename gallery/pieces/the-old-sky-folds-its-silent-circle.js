// The Old Sky Folds Its Silent Circle: differential growth of a closed line,
// drawn as an old star chart. A small loop grows as each edge lengthens and
// splits, and its points push one another apart, so the outline folds like a
// constellation drawn by hand. Stars sit at some of the loop's points, and faint
// meridian circles lie beneath it. The palette is monochrome ink on parchment,
// with a fine grain.
(function () {
  'use strict';

  const DEFAULT_SEED = 1490;
  const PAPER_TOP = '#ece7da';
  const PAPER_BOTTOM = '#ddd6c4';
  const INK = '#2b2a26';
  const INK_FAINT = 'rgba(43, 42, 38, 0.18)';
  const MERIDIAN_COUNT = 6;
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the growth slow and stable
  const CYCLE = 80; // seconds from the start loop to the full fold, then it begins again
  const STAR_EVERY = 6; // a star at every sixth point of the loop
  const STAR_SIZE_MIN = 0.8;
  const STAR_SIZE_MAX = 2.6;

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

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
  let starSizes = [];
  let meridians = [];

  // Starts a small loop at the centre of the window, and fixes the stars' sizes.
  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    starSizes = [];
    for (let i = 0; i < 400; i++) {
      starSizes.push(random.range(STAR_SIZE_MIN, STAR_SIZE_MAX));
    }
  }

  function setup(ctx, size) {
    meridians = [];
    for (let i = 0; i < MERIDIAN_COUNT; i++) {
      meridians.push(0.12 + (i / MERIDIAN_COUNT) * 0.5 + random.range(-0.02, 0.02));
    }
    reset(size, 0);
  }

  // Faint concentric circles, as on an old chart, centred on the window.
  function drawMeridians(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    ctx.strokeStyle = INK_FAINT;
    ctx.lineWidth = 1;
    for (const f of meridians) {
      ctx.beginPath();
      ctx.arc(cx, cy, f * short, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    const paper = ctx.createLinearGradient(0, 0, 0, size.height);
    paper.addColorStop(0, PAPER_TOP);
    paper.addColorStop(1, PAPER_BOTTOM);
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size.width, size.height);

    drawMeridians(ctx, size);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;

    // The chart's outline, one closed path in ink.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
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

    // Stars at every sixth point, each a small dot of its own size.
    ctx.fillStyle = INK;
    for (let i = 0; i < points.length; i += STAR_EVERY) {
      const p = points[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, starSizes[i % starSizes.length], 0, Math.PI * 2);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
