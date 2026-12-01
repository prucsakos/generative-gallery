// Slow Branches Charting the Old Heavens: an L-system plant that grows from
// the trunk outward, one bracket level at a time, then holds and fades.
// Faint rings and stars recall an old star chart; one red dot marks the tip
// that is growing.
(function () {
  'use strict';

  const DEFAULT_SEED = 1687;
  const BACKGROUND = '#0b0b0c';
  const INK = '#ece9e1';
  const RED = '#d7261e';
  const ITERATIONS = 5;
  const SHRINK = 0.85; // each bracket level is this fraction of the one outside it
  const TRUNK_WIDTH = 2.4; // stroke width in pixels at the base
  const MIN_WIDTH = 0.6;
  const CYCLE = 50; // seconds for one growth, hold and fade
  const GROW = 38; // seconds of growth at the start of each cycle
  const HOLD = 8; // seconds the full plant stays before fading
  const STAR_COUNT = 140;
  const BASE_Y = 0.92; // trunk base, as a fraction of the window height

  // Add ?seed=<number> to the URL for different stars.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      u: random.next(),
      v: random.next(),
      size: random.range(0.6, 1.6),
      brightness: random.range(0.2, 0.7),
    });
  }

  // The plant in unit lengths, pointing up.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]',
    iterations: ITERATIONS,
    angle: (25 * Math.PI) / 180,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });

  // Pixel-space segments, set by setup: each level's segments, and the
  // window-space base point the plant was fitted with.
  let scaledLevels = [];
  let baseX = 0;
  let baseY = 0;
  let rings = [];

  // Fits the plant to the window: as large as the window allows, with the
  // trunk standing on a line near the bottom.
  function setup(ctx, size) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const level of levels) {
      for (const s of level) {
        minX = Math.min(minX, s.x1, s.x2);
        maxX = Math.max(maxX, s.x1, s.x2);
        minY = Math.min(minY, s.y1, s.y2);
        maxY = Math.max(maxY, s.y1, s.y2);
      }
    }

    const scale = Math.min(
      (size.width * 0.8) / (maxX - minX),
      (size.height * 0.85) / (maxY - minY)
    );
    baseX = size.width / 2 - ((minX + maxX) / 2) * scale;
    baseY = size.height * BASE_Y;

    scaledLevels = levels.map(function (level) {
      return level.map(function (s) {
        return {
          x1: baseX + s.x1 * scale,
          y1: baseY + s.y1 * scale,
          x2: baseX + s.x2 * scale,
          y2: baseY + s.y2 * scale,
        };
      });
    });

    rings = [0.2, 0.36, 0.52].map(function (f) {
      return f * size.height;
    });
  }

  // Full strength through growth and hold, then fades out.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD);
  }

  // Stroke width for a bracket level: the trunk is bold, twigs are fine.
  function widthAt(depth) {
    return Math.max(MIN_WIDTH, TRUNK_WIDTH * Math.pow(SHRINK, depth * 1.5));
  }

  function drawStars(ctx, size, alpha) {
    ctx.fillStyle = INK;
    for (const star of stars) {
      ctx.globalAlpha = alpha * star.brightness;
      ctx.beginPath();
      ctx.arc(star.u * size.width, star.v * size.height, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRings(ctx, alpha) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.globalAlpha = alpha * 0.12;
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(baseX, baseY, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const t = time % CYCLE;
    const alpha = alphaAt(t);
    const progress = Math.min(1, t / GROW);

    drawRings(ctx, alpha);
    drawStars(ctx, size, alpha);

    ctx.strokeStyle = INK;
    const tip = Gallery.drawLSystemGrowth(ctx, scaledLevels, progress * levels.length, {
      widthAt: widthAt,
      alphaAt: function (depth) {
        return alpha * (0.55 + 0.45 * (1 - depth / levels.length));
      },
    });

    if (tip && t < GROW) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
