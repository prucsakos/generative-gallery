// A Slow Vein Cools Through the Glass: an L-system that grows over time, drawn as
// molten glass. An L-system is a rule that rewrites a short string again and again;
// read as turtle moves, the string becomes a branching shape. Here the shape grows
// outward from the bottom of the window one level at a time, like a vein spreading
// through hot glass. Each segment glows warm, gold at the newest tips and
// cooling through ochre and umber toward the roots, and the glow pulses slowly.
(function () {
  'use strict';

  const DEFAULT_SEED = 6767;
  const GLASS_TOP = '#2a1b12';
  const GLASS_BOTTOM = '#4a2e1c';
  const HOT = '#ffd27f';
  const WARM = '#e0a46b';
  const COOL = '#8c4a32';
  const ITERATIONS = 4;
  const ANGLE = (25 * Math.PI) / 180;
  const SHRINK = 0.78; // each level of the vein is this fraction of the one before
  const CYCLE = 80; // seconds from start to full vein, then it fades and begins again
  const GROW = 50; // seconds for the vein to spread
  const HOLD = 12; // seconds the full vein glows before fading
  const BASE_Y = 0.97; // the vein's root, as a fraction of the height

  // Add ?seed=<number> to the URL for a different vein. The seed sets the pulse.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const pulsePhase = random.range(0, Math.PI * 2);

  // The vein's shape, grown as levels of line segments in unit space.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'FF+[+F-F]-[-F+F]',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });

  let scaledLevels = [];

  // Fits the vein to the window, rooted near the bottom and centred across it.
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
      (size.width * 0.9) / (maxX - minX),
      (size.height * 0.92) / (maxY - minY)
    );
    const rootX = size.width / 2 - ((minX + maxX) / 2) * scale;
    const rootY = size.height * BASE_Y;

    scaledLevels = levels.map(function (level) {
      return level.map(function (s) {
        return {
          x1: rootX + s.x1 * scale,
          y1: rootY + s.y1 * scale,
          x2: rootX + s.x2 * scale,
          y2: rootY + s.y2 * scale,
        };
      });
    });
  }

  // Full strength while the vein glows, then fades out.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return Math.max(0, 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD));
  }

  function draw(ctx, size, dt, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, GLASS_TOP);
    sky.addColorStop(1, GLASS_BOTTOM);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    const t = time % CYCLE;
    const alpha = alphaAt(t);
    const progress = Math.min(1, t / GROW);
    const pulse = 0.85 + 0.15 * Math.sin(time * 0.5 + pulsePhase);

    // A wide, faint glow under the vein, then the vein itself.
    ctx.lineCap = 'round';
    ctx.strokeStyle = WARM;
    Gallery.drawLSystemGrowth(ctx, scaledLevels, progress * levels.length, {
      widthAt: function () {
        return 7;
      },
      alphaAt: function (depth) {
        return alpha * 0.12 * pulse * (1 - (depth / levels.length) * 0.5);
      },
    });

    const tip = Gallery.drawLSystemGrowth(ctx, scaledLevels, progress * levels.length, {
      widthAt: function (depth) {
        return Math.max(0.8, 2.2 * (1 - depth / levels.length));
      },
      alphaAt: function (depth) {
        return alpha * pulse * (0.6 + 0.4 * (1 - depth / levels.length));
      },
    });

    // The newest tip burns hot while the vein is growing.
    if (tip && t < GROW) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = HOT;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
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
