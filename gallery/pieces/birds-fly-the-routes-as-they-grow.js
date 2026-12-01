// Birds Fly the Routes as They Grow: an L-system of flyways that grows over
// time, with birds travelling along it. The routes unfold from a point low in
// a deep blue sky. Once a route is laid, small birds set out along it and
// follow the branches, each on its own path through the network. One bird
// carries the single warm accent.
(function () {
  'use strict';

  const DEFAULT_SEED = 2718;
  const SKY_TOP = '#061427';
  const SKY_BOTTOM = '#123257';
  const ROUTE = '#7fa6d6';
  const BIRD = '#d9e6f5';
  const ACCENT = '#f0a35a';
  const ITERATIONS = 4;
  const ANGLE = (30 * Math.PI) / 180;
  const SHRINK = 0.8;
  const ROUTE_WIDTH = 1.2;
  const BIRD_COUNT = 18;
  const BIRD_SIZE = 4.5;
  const BIRD_SPEED = 0.12; // fraction of a route travelled per second
  const CYCLE = 70; // seconds from the start to the full network, then fades
  const GROW = 40; // seconds for the routes to unfold
  const HOLD = 14; // seconds the full network and its birds stay
  const BASE_Y = 0.9;

  // Add ?seed=<number> to the URL for different routes and birds.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]F',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });

  // The finest routes are where birds fly. Their count is fixed; their positions
  // are set from the scaled network in setup.
  const finestCount = levels[levels.length - 1].length;
  const birds = [];
  for (let i = 0; i < BIRD_COUNT; i++) {
    birds.push({
      route: Math.floor(random.range(0, finestCount)),
      progress: random.range(0, 1),
      speed: BIRD_SPEED * random.range(0.7, 1.3),
    });
  }

  let scaledLevels = [];
  let finest = [];
  const TRAIL = 0.12; // fraction of a route that each bird's trail covers

  // Fits the routes to the window, rooted near the bottom.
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
    setFinestRoutes();
  }

  // The birds fly the finest routes, so they are taken from the scaled network.
  // (The routes are set in setup; the unscaled list is used only for its size.)
  function setFinestRoutes() {
    finest = scaledLevels[scaledLevels.length - 1];
  }

  // Full strength while the network is laid and birds fly; fades after.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return Math.max(0, 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD));
  }

  // A bird as a chevron, its point along the direction of travel.
  function drawBird(ctx, x, y, dx, dy, size) {
    const heading = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(heading + 2.4) * size, y + Math.sin(heading + 2.4) * size);
    ctx.lineTo(x, y);
    ctx.lineTo(x + Math.cos(heading - 2.4) * size, y + Math.sin(heading - 2.4) * size);
    ctx.stroke();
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
        return alpha * (0.45 + 0.55 * (1 - depth / levels.length));
      },
    });

    // Birds only fly once the routes they follow have been laid.
    if (progress >= 1 || t > GROW) {
      ctx.lineWidth = 1.3;
      for (let i = 0; i < birds.length; i++) {
        const bird = birds[i];
        bird.progress += bird.speed * dt;
        if (bird.progress >= 1) {
          bird.progress -= 1;
          bird.route = Math.floor(random.range(0, finest.length));
        }
        const s = finest[bird.route];
        const x = s.x1 + (s.x2 - s.x1) * bird.progress;
        const y = s.y1 + (s.y2 - s.y1) * bird.progress;
        const tailProgress = Math.max(0, bird.progress - TRAIL);
        const tailX = s.x1 + (s.x2 - s.x1) * tailProgress;
        const tailY = s.y1 + (s.y2 - s.y1) * tailProgress;
        const colour = i === 0 ? ACCENT : BIRD;

        // A short trail along the route, fainter at its tail.
        ctx.strokeStyle = colour;
        ctx.globalAlpha = alpha * 0.35;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(x, y);
        ctx.stroke();

        ctx.strokeStyle = colour;
        ctx.globalAlpha = alpha;
        drawBird(ctx, x, y, s.x2 - s.x1, s.y2 - s.y1, BIRD_SIZE);
      }
    }

    // The growing route's tip carries the warm accent too, while laying.
    if (tip && t < GROW) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = ACCENT;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.2, 0, Math.PI * 2);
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
