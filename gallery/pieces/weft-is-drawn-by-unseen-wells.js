// Weft Is Drawn by Unseen Wells: a particle system pulled by moving gravity
// wells, drawn as threads crossing a loom. Faint vertical warp lines run
// beneath, and each particle draws a short weft thread as it travels. The
// wells drift slowly, so the threads bend, bunch and loosen, like cloth being
// woven under tension. Monochrome, over a fine grain.
(function () {
  'use strict';

  const DEFAULT_SEED = 8080;
  const BACKGROUND = '#0b0b0c';
  const WARP_SPACING = 12; // pixels between the warp threads
  const WARP_COLOR = 'rgba(200, 200, 196, 0.05)';
  const THREAD = [236, 236, 232];
  const PARTICLE_DENSITY = 1 / 2200; // particles per square pixel
  const WELL_COUNT = 3;
  const WELL_STRENGTH = 4000; // pull of a well, in pixels per second squared, at unit distance
  const WELL_SOFTNESS = 40; // distance below which the pull stops growing
  const DAMPING = 0.35; // share of velocity kept each second
  const MAX_SPEED = 30; // pixels per second
  const DRIFT_SPEED = 0.04; // radians per second the wells travel their paths
  const VEIL = 'rgba(11, 11, 12, 0.02)'; // slow fade, so threads linger

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const wells = [];
  for (let i = 0; i < WELL_COUNT; i++) {
    wells.push({
      u: random.range(0.25, 0.75),
      v: random.range(0.3, 0.7),
      swingU: random.range(0.12, 0.25),
      swingV: random.range(0.06, 0.14),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.6, 1.2),
    });
  }

  let particles = [];

  // Where a well is at a time, in pixels.
  function wellAt(well, size, time) {
    const angle = well.phase + DRIFT_SPEED * well.rate * time;
    return {
      x: (well.u + well.swingU * Math.cos(angle)) * size.width,
      y: (well.v + well.swingV * Math.sin(2 * angle)) * size.height,
    };
  }

  function spawn(p, size) {
    p.x = random.range(0, size.width);
    p.y = random.range(0, size.height);
    p.vx = 0;
    p.vy = 0;
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    const count = Math.round(size.width * size.height * PARTICLE_DENSITY);
    particles = [];
    for (let i = 0; i < count; i++) {
      const p = {};
      spawn(p, size);
      particles.push(p);
    }
  }

  // Each particle is pulled toward every well. A particle that leaves the
  // window wraps to the other side.
  function step(size, dt, time) {
    const centres = wells.map(function (well) {
      return wellAt(well, size, time);
    });
    const keep = Math.pow(DAMPING, dt);

    for (const p of particles) {
      for (const c of centres) {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + WELL_SOFTNESS;
        const accel = WELL_STRENGTH / distance;
        p.vx += (dx / distance) * accel * dt;
        p.vy += (dy / distance) * accel * dt;
      }

      p.vx *= keep;
      p.vy *= keep;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > MAX_SPEED) {
        p.vx = (p.vx / speed) * MAX_SPEED;
        p.vy = (p.vy / speed) * MAX_SPEED;
      }

      const fromX = p.x;
      const fromY = p.y;
      p.x = (((p.x + p.vx * dt) % size.width) + size.width) % size.width;
      p.y = (((p.y + p.vy * dt) % size.height) + size.height) % size.height;
      // Where the particle was, unless it wrapped, so no thread crosses the window.
      const wrapped = Math.abs(p.x - fromX) > size.width / 2 || Math.abs(p.y - fromY) > size.height / 2;
      p.px = wrapped ? p.x : fromX;
      p.py = wrapped ? p.y : fromY;
    }
  }

  function drawWarp(ctx, size) {
    ctx.strokeStyle = WARP_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < size.width; x += WARP_SPACING) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);
    drawWarp(ctx, size);

    step(size, dt, time);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1;
    for (const p of particles) {
      const brightness = Math.min(1, Math.hypot(p.vx, p.vy) / MAX_SPEED);
      ctx.strokeStyle =
        'rgba(' + THREAD[0] + ', ' + THREAD[1] + ', ' + THREAD[2] + ', ' + (0.2 + 0.6 * brightness) + ')';
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
