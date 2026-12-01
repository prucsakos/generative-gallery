// The Wind Gathers the Blue Grains into Dunes: a particle system pulled by moving
// gravity wells, in deep blues with one warm accent. Grains of sand drift across
// the window on a steady wind that swells and eases. Three wells wander slowly
// and pull the grains toward them, so the grains bunch into streaming ridges that
// shift and re-form, like dunes in a wind. Each grain leaves a short streak, and a
// faint veil lets the streaks linger. One well is warm: grains caught near it
// glow gold, the single warm light in the dark.
(function () {
  'use strict';

  const DEFAULT_SEED = 9393;
  const SKY_TOP = '#060d1e';
  const SKY_BOTTOM = '#0f2347';
  const VEIL = 'rgba(8, 16, 36, 0.035)'; // slow fade, so streaks linger
  const GRAIN = [150, 192, 240]; // pale blue grains
  const GRAIN_DEEP = [70, 118, 200];
  const WARM = [236, 166, 104]; // the single warm accent
  const PARTICLE_DENSITY = 1 / 2400; // grains per square pixel
  const WELL_COUNT = 3;
  const WARM_WELL = 0; // the well whose grains glow warm
  const WARM_RADIUS = 110; // pixels around the warm well where grains glow
  const WELL_STRENGTH = 3600; // pull of a well, in pixels per second squared, at unit distance
  const WELL_SOFTNESS = 50; // distance below which the pull stops growing
  const WIND = 16; // pixels per second squared, blowing toward the right
  const WIND_GUST = 0.5; // how much the wind swells and eases, as a fraction
  const DAMPING = 0.4; // share of velocity kept each second
  const MAX_SPEED = 48; // pixels per second
  const DRIFT_SPEED = 0.035; // radians per second the wells travel their paths

  // Add ?seed=<number> to the URL for a different drift of dunes.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const wells = [];
  for (let i = 0; i < WELL_COUNT; i++) {
    wells.push({
      u: random.range(0.25, 0.75),
      v: random.range(0.3, 0.7),
      swingU: random.range(0.14, 0.28),
      swingV: random.range(0.06, 0.14),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.6, 1.2),
    });
  }

  let grains = [];

  // Where a well is at a time, in pixels.
  function wellAt(well, size, time) {
    const angle = well.phase + DRIFT_SPEED * well.rate * time;
    return {
      x: (well.u + well.swingU * Math.cos(angle)) * size.width,
      y: (well.v + well.swingV * Math.sin(2 * angle)) * size.height,
    };
  }

  function setup(ctx, size) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
    const count = Math.round(size.width * size.height * PARTICLE_DENSITY);
    grains = [];
    for (let i = 0; i < count; i++) {
      const x = random.range(0, size.width);
      const y = random.range(0, size.height);
      grains.push({ x: x, y: y, px: x, py: y, vx: 0, vy: 0, warm: 0 });
    }
  }

  // Moves every grain: the wind carries it, each well pulls it, and it wraps at
  // the window's edges. `warm` measures how close it is to the warm well.
  function step(size, dt, time) {
    const centres = wells.map(function (well) {
      return wellAt(well, size, time);
    });
    const keep = Math.pow(DAMPING, dt);
    const wind = WIND * (1 + WIND_GUST * Math.sin(time * 0.3));

    for (const g of grains) {
      g.vx += wind * dt;
      g.vy += wind * 0.15 * Math.sin(time * 0.17 + g.x * 0.004) * dt;

      let nearestWarm = Infinity;
      for (let i = 0; i < centres.length; i++) {
        const dx = centres[i].x - g.x;
        const dy = centres[i].y - g.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + WELL_SOFTNESS;
        const accel = WELL_STRENGTH / distance;
        g.vx += (dx / distance) * accel * dt;
        g.vy += (dy / distance) * accel * dt;
        if (i === WARM_WELL) nearestWarm = distance;
      }
      g.warm = Math.max(0, 1 - nearestWarm / WARM_RADIUS);

      g.vx *= keep;
      g.vy *= keep;
      const speed = Math.hypot(g.vx, g.vy);
      if (speed > MAX_SPEED) {
        g.vx = (g.vx / speed) * MAX_SPEED;
        g.vy = (g.vy / speed) * MAX_SPEED;
      }

      const fromX = g.x;
      const fromY = g.y;
      g.x = (((g.x + g.vx * dt) % size.width) + size.width) % size.width;
      g.y = (((g.y + g.vy * dt) % size.height) + size.height) % size.height;
      // Where the grain was, unless it wrapped, so no streak crosses the window.
      const wrapped = Math.abs(g.x - fromX) > size.width / 2 || Math.abs(g.y - fromY) > size.height / 2;
      g.px = wrapped ? g.x : fromX;
      g.py = wrapped ? g.y : fromY;
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    step(size, dt, time);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.4;
    for (const g of grains) {
      const speed = Math.min(1, Math.hypot(g.vx, g.vy) / MAX_SPEED);
      // Blue grains brighten with speed; grains near the warm well turn gold.
      const r = GRAIN_DEEP[0] + (GRAIN[0] - GRAIN_DEEP[0]) * speed;
      const gr = GRAIN_DEEP[1] + (GRAIN[1] - GRAIN_DEEP[1]) * speed;
      const b = GRAIN_DEEP[2] + (GRAIN[2] - GRAIN_DEEP[2]) * speed;
      const red = Math.round(r + (WARM[0] - r) * g.warm);
      const green = Math.round(gr + (WARM[1] - gr) * g.warm);
      const blue = Math.round(b + (WARM[2] - b) * g.warm);
      ctx.strokeStyle = 'rgba(' + red + ', ' + green + ', ' + blue + ', ' + (0.5 + 0.45 * speed + 0.05 * g.warm) + ')';
      ctx.beginPath();
      ctx.moveTo(g.px, g.py);
      ctx.lineTo(g.x, g.y);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
