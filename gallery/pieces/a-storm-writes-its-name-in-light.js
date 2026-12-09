// A Storm Writes Its Name in Light: a lightning bolt grown as an L-system.
// The bolt forks from a cloud at the top of the window and branches
// downward, finer at every fork. Its growth is the storm gathering, and the
// bolt then flashes and fades. The sky darkens as the cycle goes on.
(function () {
  'use strict';

  const DEFAULT_SEED = 3333;
  const SKY_TOP = '#15161a';
  const SKY_BOTTOM = '#2a2c31';
  const INK = '#f2f2ee';
  const CLOUD_COUNT = 9;
  const ITERATIONS = 5;
  const SHRINK = 0.78; // each fork is this fraction of the one it leaves
  const TRUNK_WIDTH = 3;
  const MIN_WIDTH = 0.7;
  const CYCLE = 44; // seconds for one strike: gathering, flash, and fade
  const GROW = 26; // seconds for the bolt to grow down the window
  const FLASH_LENGTH = 0.7; // seconds the flash takes to fade
  const TOP_Y = 0.12; // the bolt's root, as a fraction of the window height

  // Add ?seed=<number> to the URL for a different strike.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Cloud blots at the top of the window, as fractions of the window.
  const clouds = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    clouds.push({
      u: random.range(0, 1),
      v: random.range(0, 0.18),
      radius: random.range(0.08, 0.2),
    });
  }

  // The bolt in unit lengths, heading down. Two forks start at the root so
  // the strike is not a single straight line.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]F',
    iterations: ITERATIONS,
    angle: (32 * Math.PI) / 180,
    shrink: SHRINK,
    startAngle: Math.PI / 2,
  });

  let scaledLevels = [];
  // The sky with its clouds, painted once at calm and once at full darkness,
  // at the canvas's own pixel size. Each frame blends the two by darkness,
  // which costs two plain copies rather than nine large gradient fills. The
  // blend differs from painting the clouds at that strength by about one
  // colour level at most, where several clouds overlap.
  let calmSky = null;
  let darkSky = null;

  // Fits the bolt to the window: its root under the cloud line, its length
  // as tall as the window allows.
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
      (size.width * 0.7) / (maxX - minX),
      (size.height * (1 - TOP_Y) * 0.95) / (maxY - minY)
    );
    const rootX = size.width / 2 - ((minX + maxX) / 2) * scale;
    const rootY = size.height * TOP_Y - minY * scale;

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

    calmSky = paintSky(ctx, size, 0);
    darkSky = paintSky(ctx, size, 1);
  }

  // Paints the sky gradient and its clouds on a new canvas the size of the
  // piece's canvas. Each cloud is a soft glow that fades to nothing at its
  // edge, so the clouds read as banks of cloud rather than discs.
  function paintSky(target, size, darkness) {
    const canvas = document.createElement('canvas');
    canvas.width = target.canvas.width;
    canvas.height = target.canvas.height;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(target.getTransform());

    const skyGradient = ctx.createLinearGradient(0, 0, 0, size.height);
    skyGradient.addColorStop(0, SKY_TOP);
    skyGradient.addColorStop(1, SKY_BOTTOM);
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, size.width, size.height);

    for (const cloud of clouds) {
      const x = cloud.u * size.width;
      const y = cloud.v * size.height;
      const radius = cloud.radius * size.height;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, 'rgba(242, 242, 238, 1)');
      glow.addColorStop(1, 'rgba(242, 242, 238, 0)');
      ctx.globalAlpha = 0.05 + 0.07 * darkness;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  // Copies the sky for this darkness onto the canvas, pixel for pixel.
  function drawSky(ctx, size, darkness) {
    if (calmSky.width !== ctx.canvas.width || calmSky.height !== ctx.canvas.height) {
      calmSky = paintSky(ctx, size, 0);
      darkSky = paintSky(ctx, size, 1);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (darkness < 1) ctx.drawImage(calmSky, 0, 0);
    if (darkness > 0) {
      ctx.globalAlpha = darkness;
      ctx.drawImage(darkSky, 0, 0);
    }
    ctx.restore();
  }

  // How much the bolt has grown: 0 at the start, 1 once every level is out.
  function growthAt(t) {
    return Math.min(1, t / GROW);
  }

  // The flash is strongest the moment growth finishes, then fades quickly.
  function flashAt(t) {
    if (t < GROW) return 0;
    return Math.max(0, 1 - (t - GROW) / FLASH_LENGTH);
  }

  // The bolt fades after the flash, and the cycle starts again.
  function boltAlphaAt(t) {
    if (t < GROW + 6) return 1;
    return Math.max(0, 1 - (t - GROW - 6) / (CYCLE - GROW - 6));
  }

  function widthAt(depth) {
    return Math.max(MIN_WIDTH, TRUNK_WIDTH * Math.pow(SHRINK, depth * 1.5));
  }

  function draw(ctx, size, dt, time) {
    const t = time % CYCLE;
    // Darkness builds through the cycle, then clears after the flash.
    const darkness = Math.min(1, t / GROW);

    drawSky(ctx, size, darkness);

    const bolt = boltAlphaAt(t);
    const tip = Gallery.drawLSystemGrowth(ctx, scaledLevels, growthAt(t) * levels.length, {
      widthAt: widthAt,
      alphaAt: function (depth) {
        return bolt * (0.6 + 0.4 * (1 - depth / levels.length));
      },
    });
    ctx.strokeStyle = INK;

    // The flash lights the whole sky briefly, then the window darkens again.
    const flash = flashAt(t);
    if (flash > 0) {
      ctx.globalAlpha = 0.35 * flash;
      Gallery.fillBackground(ctx, size, INK);
    }

    if (tip) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = INK;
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
