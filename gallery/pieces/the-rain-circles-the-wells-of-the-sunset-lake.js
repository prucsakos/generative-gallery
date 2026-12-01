// The Rain Circles the Wells of the Sunset Lake: a particle system pulled by moving
// gravity wells, read as rain on a lake at sunset. A lake is shaded from violet at
// the top to orange at the bottom, like a sky at dusk. Four wells wander slowly
// across it. Each one pulls the drops toward it and also turns them around it, so
// the drops gather into rings, like ripples spreading where rain lands. Each drop
// leaves a short streak, and a faint veil lets the streaks linger. The streaks take
// their colour from where they lie in the sunset.
(function () {
  'use strict';

  const DEFAULT_SEED = 6161;
  const SUNSET = ['#3a1a63', '#7a3a8c', '#d65a7a', '#ff9a4c'];
  const STREAK_LIGHTEN = 0.45; // how far a streak's colour is mixed toward cream
  const CREAM = [255, 236, 214];
  const PARTICLE_DENSITY = 1 / 2200; // drops per square pixel
  const WELL_COUNT = 4;
  const WELL_PULL = 2600; // pull toward a well, in pixels per second squared, at unit distance
  const WELL_SWIRL = 1700; // push around a well, which turns the drops into rings
  const WELL_SOFTNESS = 36; // distance below which the pull stops growing
  const DAMPING = 0.45; // share of velocity kept each second
  const MAX_SPEED = 52; // pixels per second
  const DRIFT_SPEED = 0.03; // radians per second the wells travel their paths
  const VEIL_ALPHA = 0.045; // slow fade, so streaks linger

  // Add ?seed=<number> to the URL for a different lake.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const wells = [];
  for (let i = 0; i < WELL_COUNT; i++) {
    wells.push({
      u: random.range(0.2, 0.8),
      v: random.range(0.25, 0.75),
      swingU: random.range(0.1, 0.22),
      swingV: random.range(0.06, 0.14),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.6, 1.2),
      spin: i % 2 === 0 ? 1 : -1, // wells turn the drops in alternating directions
    });
  }

  let drops = [];
  let ground = [];

  // Where a well is at a time, in pixels.
  function wellAt(well, size, time) {
    const angle = well.phase + DRIFT_SPEED * well.rate * time;
    return {
      x: (well.u + well.swingU * Math.cos(angle)) * size.width,
      y: (well.v + well.swingV * Math.sin(2 * angle)) * size.height,
    };
  }

  // The sunset colour at a height, as [r, g, b] numbers.
  function sunsetAt(t) {
    return Gallery.paletteAt(SUNSET, t).match(/\d+/g).map(Number);
  }

  function setup(ctx, size) {
    Gallery.fillLinearSky(ctx, size, SUNSET[0], SUNSET[3]);
    const count = Math.round(size.width * size.height * PARTICLE_DENSITY);
    drops = [];
    for (let i = 0; i < count; i++) {
      const x = random.range(0, size.width);
      const y = random.range(0, size.height);
      drops.push({ x: x, y: y, px: x, py: y, vx: 0, vy: 0 });
    }
    // The streak colours, one per row of pixels, so drawing does no colour maths.
    ground = [];
    for (let row = 0; row <= 100; row++) {
      const base = sunsetAt(row / 100);
      ground.push([
        Math.round(base[0] + (CREAM[0] - base[0]) * STREAK_LIGHTEN),
        Math.round(base[1] + (CREAM[1] - base[1]) * STREAK_LIGHTEN),
        Math.round(base[2] + (CREAM[2] - base[2]) * STREAK_LIGHTEN),
      ]);
    }
  }

  // Moves every drop: each well pulls it in and turns it around, and it wraps at
  // the window's edges.
  function step(size, dt, time) {
    const centres = wells.map(function (well) {
      return wellAt(well, size, time);
    });
    const keep = Math.pow(DAMPING, dt);

    for (const d of drops) {
      for (let i = 0; i < centres.length; i++) {
        const dx = centres[i].x - d.x;
        const dy = centres[i].y - d.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + WELL_SOFTNESS;
        const pull = WELL_PULL / distance;
        const swirl = (WELL_SWIRL / distance) * wells[i].spin;
        // The pull points at the well, and the swirl points across it.
        d.vx += ((dx / distance) * pull - (dy / distance) * swirl) * dt;
        d.vy += ((dy / distance) * pull + (dx / distance) * swirl) * dt;
      }
      d.vx *= keep;
      d.vy *= keep;
      const speed = Math.hypot(d.vx, d.vy);
      if (speed > MAX_SPEED) {
        d.vx = (d.vx / speed) * MAX_SPEED;
        d.vy = (d.vy / speed) * MAX_SPEED;
      }

      const fromX = d.x;
      const fromY = d.y;
      d.x = (((d.x + d.vx * dt) % size.width) + size.width) % size.width;
      d.y = (((d.y + d.vy * dt) % size.height) + size.height) % size.height;
      // Where the drop was, unless it wrapped, so no streak crosses the window.
      const wrapped = Math.abs(d.x - fromX) > size.width / 2 || Math.abs(d.y - fromY) > size.height / 2;
      d.px = wrapped ? d.x : fromX;
      d.py = wrapped ? d.y : fromY;
    }
  }

  function draw(ctx, size, dt, time) {
    // The veil is the lake's own gradient at low strength, so streaks fade into it.
    const lake = ctx.createLinearGradient(0, 0, 0, size.height);
    lake.addColorStop(0, SUNSET[0]);
    lake.addColorStop(0.45, SUNSET[1]);
    lake.addColorStop(0.75, SUNSET[2]);
    lake.addColorStop(1, SUNSET[3]);
    ctx.globalAlpha = VEIL_ALPHA;
    ctx.fillStyle = lake;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.globalAlpha = 1;

    step(size, dt, time);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.3;
    for (const d of drops) {
      const speed = Math.min(1, Math.hypot(d.vx, d.vy) / MAX_SPEED);
      const row = Math.max(0, Math.min(100, Math.round((d.y / size.height) * 100)));
      const c = ground[row];
      ctx.strokeStyle = 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + (0.35 + 0.55 * speed) + ')';
      ctx.beginPath();
      ctx.moveTo(d.px, d.py);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
