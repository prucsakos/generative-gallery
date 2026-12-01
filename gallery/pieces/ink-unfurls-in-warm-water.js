// Ink Unfurls in Warm Water: an L-system grown as ink spreading through water.
// A drop lands at the centre and its tendrils branch outward, one level at a
// time, like ink finding its way through still water. Each level is painted
// in an earth tone, with a soft wide pass beneath a thin core, and the colours
// multiply where the tendrils meet. The picture holds, then fades, and begins
// again with a new drop.
(function () {
  'use strict';

  const DEFAULT_SEED = 1414;
  const WATER = '#efe6d2';
  const EARTH = ['#8c4a32', '#b5793f', '#c8674a', '#e0a46b', '#6b5a3a'];
  const ITERATIONS = 5;
  const ANGLE = (28 * Math.PI) / 180;
  const SHRINK = 0.8; // each level of tendrils is this fraction of the one before
  const CYCLE = 60; // seconds from the drop to the full spread, then hold and fade
  const GROW = 42; // seconds for the ink to spread
  const HOLD = 8; // seconds the full spread stays before fading
  const CORE_WIDTH = 1.6;
  const GLOW_WIDTH = 7;

  // Add ?seed=<number> to the URL for a different spread.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]F',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });

  let scaledLevels = [];
  let rootX = 0;
  let rootY = 0;

  // Fits the tendrils to the window, rooted at its centre.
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
      (size.height * 0.9) / (maxY - minY)
    );
    rootX = size.width / 2 - ((minX + maxX) / 2) * scale;
    rootY = size.height / 2 - ((minY + maxY) / 2) * scale;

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

  // Full strength through the spread and hold, then fades out.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return Math.max(0, 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD));
  }

  // The drop: a soft blot of ink at the root, which grows as the ink spreads.
  function drawDrop(ctx, size, progress, alpha) {
    const radius = Math.min(size.width, size.height) * (0.02 + 0.03 * Math.min(1, progress * 3));
    const blot = ctx.createRadialGradient(rootX, rootY, 0, rootX, rootY, radius);
    blot.addColorStop(0, 'rgba(107, 90, 58, 0.7)');
    blot.addColorStop(1, 'rgba(107, 90, 58, 0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = blot;
    ctx.beginPath();
    ctx.arc(rootX, rootY, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, WATER);

    const t = time % CYCLE;
    const alpha = alphaAt(t);
    const progress = Math.min(1, t / GROW);

    ctx.globalCompositeOperation = 'multiply';
    drawDrop(ctx, size, progress, alpha);

    // Each level gets an earth tone. A wide pass comes first, then a thin core.
    const reach = progress * levels.length;
    for (let depth = 0; depth < levels.length; depth++) {
      const colour = EARTH[depth % EARTH.length];
      ctx.strokeStyle = colour;
      Gallery.drawLSystemGrowth(ctx, scaledLevels.slice(depth, depth + 1), reach - depth, {
        widthAt: function () {
          return GLOW_WIDTH * Math.pow(SHRINK, depth);
        },
        alphaAt: function () {
          return alpha * 0.12;
        },
      });
      Gallery.drawLSystemGrowth(ctx, scaledLevels.slice(depth, depth + 1), reach - depth, {
        widthAt: function () {
          return CORE_WIDTH * Math.pow(SHRINK, depth * 0.5);
        },
        alphaAt: function () {
          return alpha * 0.85;
        },
      });
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
