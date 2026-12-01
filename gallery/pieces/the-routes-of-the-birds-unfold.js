// The Routes of the Birds Unfold: an L-system grown as migration routes. The
// routes branch outward from a point low in the sky, one level at a time, the
// way a flyway spreads across a continent. At the ends of the routes, small
// bird shapes are set down, each pointing along its route. The tip of the
// growing route is the one warm accent, over a deep blue sky.
(function () {
  'use strict';

  const DEFAULT_SEED = 2468;
  const SKY_TOP = '#081a33';
  const SKY_BOTTOM = '#14355c';
  const ROUTE = '#8fb4de';
  const BIRD = '#dbe7f5';
  const ACCENT = '#f0a35a';
  const ITERATIONS = 4;
  const ANGLE = (30 * Math.PI) / 180;
  const SHRINK = 0.8; // each level of routes is this fraction of the one before
  const ROUTE_WIDTH = 1.3;
  const BIRD_SIZE = 5; // half the wingspan of each bird, in pixels
  const CYCLE = 60; // seconds from start to full, then hold and fade
  const GROW = 40; // seconds for the routes to unfold
  const HOLD = 10; // seconds the full network stays before fading
  const BASE_Y = 0.9; // the source of the routes, as a fraction of the height

  // Add ?seed=<number> to the URL for different routes.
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

  // Fits the routes to the window, rooted near the bottom and centred across it.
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
      (size.width * 0.85) / (maxX - minX),
      (size.height * 0.85) / (maxY - minY)
    );
    rootX = size.width / 2 - ((minX + maxX) / 2) * scale;
    rootY = size.height * BASE_Y;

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

  // Full strength through growth and hold, then fades out.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return Math.max(0, 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD));
  }

  // A small bird: two wings meeting at a point, pointing along (dx, dy).
  function drawBird(ctx, x, y, dx, dy) {
    const heading = Math.atan2(dy, dx);
    const wing = BIRD_SIZE;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(heading + 2.4) * wing, y + Math.sin(heading + 2.4) * wing);
    ctx.lineTo(x, y);
    ctx.lineTo(x + Math.cos(heading - 2.4) * wing, y + Math.sin(heading - 2.4) * wing);
    ctx.stroke();
  }

  // Birds sit at the ends of the newest routes, where the network is finest.
  function drawBirds(ctx, size, alpha, progress) {
    const last = scaledLevels[scaledLevels.length - 1];
    const visible = Math.floor(progress * last.length);
    ctx.strokeStyle = BIRD;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < visible; i++) {
      const s = last[i];
      ctx.globalAlpha = alpha;
      drawBird(ctx, s.x2, s.y2, s.x2 - s.x1, s.y2 - s.y1);
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_BOTTOM);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    const t = time % CYCLE;
    const alpha = alphaAt(t);
    const progress = Math.min(1, t / GROW);

    ctx.strokeStyle = ROUTE;
    const tip = Gallery.drawLSystemGrowth(ctx, scaledLevels, progress * levels.length, {
      widthAt: function () {
        return ROUTE_WIDTH;
      },
      alphaAt: function (depth) {
        return alpha * (0.5 + 0.5 * (1 - depth / levels.length));
      },
    });

    drawBirds(ctx, size, alpha, progress);

    // The warm accent marks the route being laid.
    if (tip && t < GROW) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = ACCENT;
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
