// A Curtain of Light Is Pulled North: a particle system pulled by moving
// gravity wells. Each particle is attracted toward the wells, which drift
// slowly along looping paths. Particles leave faint trails, so the flow
// shows as curtains of light, like the aurora. Monochrome on a night sky.
(function () {
  'use strict';

  const DEFAULT_SEED = 7272;
  const BACKGROUND = '#05070a';
  const VEIL = 'rgba(5, 7, 10, 0.006)'; // slow fade, so trails linger for seconds
  const LIGHT = [236, 240, 244];
  const PARTICLE_DENSITY = 1 / 1800; // particles per square pixel
  const WELL_COUNT = 3;
  const WELL_STRENGTH = 5000; // pull of a well, in pixels per second squared, at unit distance
  const WELL_SOFTNESS = 40; // distance below which the pull stops growing
  const DAMPING = 0.3; // share of velocity kept each second, so motion settles
  const MAX_SPEED = 26; // pixels per second
  const DRIFT_SPEED = 0.05; // radians per second the wells travel their paths

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each well travels a slow loop around a point in the window.
  const wells = [];
  for (let i = 0; i < WELL_COUNT; i++) {
    wells.push({
      u: random.range(0.25, 0.75),
      v: random.range(0.3, 0.6),
      swingU: random.range(0.1, 0.22),
      swingV: random.range(0.05, 0.12),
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

  // Pulls every particle toward each well, then moves it. A particle that
  // leaves the window wraps to the other side.
  function step(size, dt, time) {
    const centres = wells.map(function (well) {
      return wellAt(well, size, time);
    });

    for (const p of particles) {
      for (const c of centres) {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + WELL_SOFTNESS;
        const accel = WELL_STRENGTH / distance;
        p.vx += (dx / distance) * accel * dt;
        p.vy += (dy / distance) * accel * dt;
      }

      // Damping is per second, so the motion settles at the same rate at any frame rate.
      const keep = Math.pow(DAMPING, dt);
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
      // Stores where the particle was, so the wrap does not draw across the window.
      p.px = Math.abs(p.x - fromX) > size.width / 2 || Math.abs(p.y - fromY) > size.height / 2 ? p.x : fromX;
      p.py = Math.abs(p.x - fromX) > size.width / 2 || Math.abs(p.y - fromY) > size.height / 2 ? p.y : fromY;
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    step(size, dt, time);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.1;
    for (const p of particles) {
      const speed = Math.hypot(p.vx, p.vy);
      const brightness = Math.min(1, speed / MAX_SPEED);
      ctx.strokeStyle =
        'rgba(' + LIGHT[0] + ', ' + LIGHT[1] + ', ' + LIGHT[2] + ', ' + (0.15 + 0.55 * brightness) + ')';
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
