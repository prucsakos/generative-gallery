// A Dune Folds Its Crescent in the Wind: differential growth of a closed line,
// shaped by a steady wind. A small loop grows as each edge lengthens and splits,
// and its points push one another apart, so the outline folds. A steady wind
// carries every point sideways, so the loop stretches into a crescent, the shape
// of a dune on the move. Faint wind ripples run beneath it. The line changes
// colour around its length through warm sand tones, and the sky darkens from
// dusk-gold to umber.
(function () {
  'use strict';

  const DEFAULT_SEED = 6060;
  const SKY_TOP = '#3a2a1e';
  const SKY_BOTTOM = '#b5793f';
  const SAND = ['#8c4a32', '#b5793f', '#c8674a', '#e0a46b', '#f1e7d2'];
  const RIPPLE = 'rgba(241, 231, 210, 0.16)';
  const RIPPLE_COUNT = 14;
  const BINS = 12; // the loop is drawn in this many colour stretches
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the growth slow and stable
  const CYCLE = 85; // seconds from the start loop to the full crescent, then it begins again
  const WIND = 40; // strength of the wind's shear, in pixels per second per shorter-side unit
  const WIND_GUST = 0.4; // how much the wind's strength swells and eases, as a fraction

  // Add ?seed=<number> to the URL for a different dune.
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
  let short = 1;

  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    offset = random.range(0, 1);
  }

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    reset(size, 0);
  }

  // The wind: a steady push that swells and eases slowly.
  function windAt(time) {
    return WIND * (1 + WIND_GUST * Math.sin(time * 0.25));
  }

  // The wind shears the loop: points above the centre are carried one way and
  // points below the other, so the loop bends into a crescent rather than
  // drifting off. The loop is then re-centred, so the crescent stays in view.
  function blowPoints(points, size, dt, time) {
    const n = points.length;
    let cx = 0;
    let cy = 0;
    for (const p of points) {
      cx += p.x;
      cy += p.y;
    }
    cx /= n;
    cy /= n;

    const shear = (windAt(time) * dt) / short;
    for (const p of points) {
      p.x += shear * (p.y - cy);
    }

    // Re-centre the loop on the window's middle.
    let nx = 0;
    let ny = 0;
    for (const p of points) {
      nx += p.x;
      ny += p.y;
    }
    nx = nx / n - size.width / 2;
    ny = ny / n - size.height / 2;
    for (const p of points) {
      p.x -= nx;
      p.y -= ny;
    }
  }

  // Strokes the closed line in colour stretches, so it changes colour along its length.
  function strokeColoured(ctx, points, lineWidth, alpha) {
    const n = points.length;
    ctx.lineWidth = lineWidth;
    ctx.globalAlpha = alpha;
    for (let b = 0; b < BINS; b++) {
      const from = Math.floor((b / BINS) * n);
      const to = Math.floor(((b + 1) / BINS) * n);
      if (to <= from) continue;
      const t = (b / BINS + offset) % 1;
      ctx.strokeStyle = Gallery.paletteAt(SAND, t);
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

  // Wind ripples: faint wavy lines across the lower half of the window.
  function drawRipples(ctx, size, time) {
    ctx.strokeStyle = RIPPLE;
    ctx.lineWidth = 1;
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const baseY = size.height * (0.55 + (i / RIPPLE_COUNT) * 0.45);
      const amplitude = 3 + i * 0.3;
      const phase = time * 0.2 + i * 0.7;
      ctx.beginPath();
      for (let x = 0; x <= size.width; x += 8) {
        const y = baseY + Math.sin(x * 0.012 + phase) * amplitude;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
    drawRipples(ctx, size, time);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }
    const points = loop.points;
    blowPoints(points, size, dt, time);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    strokeColoured(ctx, points, 4, 0.2);
    strokeColoured(ctx, points, 1.6, 0.9);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
