// Snow Falls Through the Gold of the Pass: a Lorenz strange attractor drawn point by
// point, read as snow falling on a mountain pass, in muted greens and gold. A
// strange attractor is a rule that is simple to state but whose points never
// settle into a repeating pattern. The Lorenz rule moves a point through three
// dimensions, and its path loops around two lobes like a butterfly. The shape
// turns very slowly about its upright axis, and its points drift down the window
// as flakes, in pale gold and green. Two ridges of dark green mountains fill the
// bottom of the window, and a faint veil lets old flakes fade.
(function () {
  'use strict';

  const DEFAULT_SEED = 3232;
  const SKY_TOP = '#16281f';
  const SKY_BOTTOM = '#2c4332';
  const RIDGE_FAR = '#1f3a2b';
  const RIDGE_NEAR = '#132619';
  const FLAKES = ['#e6c86a', '#cfe0b8', '#b9d19a', '#f1dc9a'];
  const VEIL = 'rgba(28, 44, 34, 0.035)'; // painted each frame, so old flakes slowly fade
  const SIGMA = 10;
  const RHO = 28;
  const BETA = 8 / 3;
  const STEP = 0.004; // time step of the rule, small enough to stay smooth
  const SUBSTEPS = 3; // steps taken between drawn points
  const POINTS_PER_FRAME = 120;
  const TURN_SPEED = 0.04; // radians per second the shape turns about its upright axis
  const BAND_LENGTH = 6000; // points per colour band
  const FLAKE_RADIUS = 1.1; // pixels
  const X_RANGE = 22; // the attractor's horizontal reach, in rule units
  const Z_MIN = 2;
  const Z_MAX = 48;

  // Add ?seed=<number> to the URL for a different drift of snow.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, 3);

  // The rule's state: a point in three dimensions.
  let px = 1;
  let py = 1;
  let pz = 1;
  let plotted = 0;
  let sx = 1;
  let sy = 1;
  let cx = 0;
  let top = 0;
  let farRidge = [];
  let nearRidge = [];

  // One small step of the Lorenz rule.
  function stepRule() {
    const dx = SIGMA * (py - px);
    const dy = px * (RHO - pz) - py;
    const dz = px * py - BETA * pz;
    px += dx * STEP;
    py += dy * STEP;
    pz += dz * STEP;
  }

  // The ridge lines: a row of heights across the window, from slow noise.
  function buildRidge(size, baseline, amplitude, scale, offset) {
    const points = [];
    for (let x = 0; x <= size.width + 8; x += 8) {
      points.push({ x: x, y: size.height * baseline - amplitude * noise(x * scale + offset, offset) });
    }
    return points;
  }

  function setup(ctx, size) {
    cx = size.width / 2;
    top = size.height * 0.05;
    // The shape fills the window above the mountains.
    sx = (size.width * 0.46) / X_RANGE;
    sy = (size.height * 0.78) / (Z_MAX - Z_MIN);
    for (let i = 0; i < 300; i++) stepRule();
    plotted = 0;
    farRidge = buildRidge(size, 0.86, size.height * 0.18, 0.004, 3);
    nearRidge = buildRidge(size, 0.95, size.height * 0.14, 0.006, 11);
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
  }

  // A ridge of mountains, filled down to the bottom of the window.
  function drawRidge(ctx, size, points, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const angle = time * TURN_SPEED;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      for (let s = 0; s < SUBSTEPS; s++) stepRule();
      // Turn the point about the upright axis, then drop its depth: the
      // horizontal reach is x and y mixed, and the height is z.
      const across = px * cos + py * sin;
      ctx.fillStyle = FLAKES[Math.floor(plotted / BAND_LENGTH) % FLAKES.length];
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(cx + across * sx, top + (Z_MAX - pz) * sy, FLAKE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      plotted++;
    }
    ctx.globalAlpha = 1;

    // The mountains stay in front, drawn over the flakes.
    drawRidge(ctx, size, farRidge, RIDGE_FAR);
    drawRidge(ctx, size, nearRidge, RIDGE_NEAR);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
