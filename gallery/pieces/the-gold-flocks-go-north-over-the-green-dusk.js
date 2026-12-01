// The Gold Flocks Go North over the Green Dusk: a boids flocking simulation, read as migrating birds, in
// muted greens and gold. A great flock of small birds crosses a dusk sky. Each follows the three
// rules of flocking: steer the way its neighbours steer, draw close to them, and keep clear of
// them. On top of the rules a steady pull toward the north, with a slight lean to the east,
// carries the whole flock the same way, so the birds do not mill about but stream, bunch into
// long ribbons and split and join again as they go. Low in the sky, where the last sun lies,
// the birds are gold, and they grow greener as they climb into the dusk. A faint trail follows each,
// and a ridge of dark hills lies along the foot of the window. A bird that leaves the top
// returns at the bottom, so the migration goes on without end.
(function () {
  'use strict';

  const DEFAULT_SEED = 7451;
  const SKY_TOP = '#0b1510';
  const SKY_MID = '#1a2c21';
  const SKY_LOW = '#4a4a2a';
  const HILLS = '#070c09';
  const GREEN = [132, 168, 122];
  const GOLD = [236, 196, 104];
  const SUN_GLOW = [226, 178, 92];
  const MIN_SPEED = 30;
  const MAX_SPEED = 56;
  const RULES = {
    neighbourRange: 110,
    separationRange: 22,
    align: 1.9,
    cohere: 0.28,
    separate: 38,
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };
  const NORTH = 16; // pixels per second squared the flock is pulled northward
  const LEAN = 0.18; // how far the pull leans east, as a share of its strength
  const TAIL = 12; // positions kept for each bird's trail
  const BIRD_SIZE = 6;

  // Add ?seed=<number> to the URL for a different flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let birds = [];
  let hills = [];
  let clouds = [];

  function setup(ctx, size) {
    const count = Math.min(220, Math.max(80, Math.round((size.width * size.height) / 4800)));
    birds = Gallery.createBoids(Gallery.createRandom(seed), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function () {
        return GREEN;
      },
    });
    for (const b of birds) {
      b.trail = new Float32Array(TAIL * 2);
      for (let i = 0; i < TAIL; i++) {
        b.trail[i * 2] = b.x;
        b.trail[i * 2 + 1] = b.y;
      }
      b.head = 0;
    }
    const rng = Gallery.createRandom(seed + 3);
    // The ridge of hills along the foot, and a few long bands of cloud.
    hills = [];
    for (let x = 0; x <= size.width + 10; x += 10) {
      hills.push({ x: x, y: size.height * (0.93 - 0.05 * (0.5 + 0.5 * Math.sin(x * 0.006 + 1) * Math.cos(x * 0.0021)) - rng.range(0, 0.004)) });
    }
    clouds = [];
    for (let i = 0; i < 5; i++) {
      clouds.push({ y: rng.range(0.15, 0.7), length: rng.range(0.3, 0.6), speed: rng.range(2, 6), x: rng.range(0, 1), thick: rng.range(2, 5) });
    }
  }

  function rgb(c, alpha) {
    return 'rgba(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    // The dusk sky, brightening toward the low sun.
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(0.55, SKY_MID);
    sky.addColorStop(1, SKY_LOW);
    Gallery.fillBackground(ctx, size, sky);
    const glow = ctx.createRadialGradient(size.width * 0.5, size.height, 0, size.width * 0.5, size.height, size.width * 0.6);
    glow.addColorStop(0, rgb(SUN_GLOW, 0.32));
    glow.addColorStop(1, rgb(SUN_GLOW, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size.width, size.height);

    // Long bands of cloud, drifting slowly.
    for (const c of clouds) {
      const x = ((c.x + (c.speed * time) / size.width) % 1.4) - 0.2;
      ctx.fillStyle = rgb(SUN_GLOW, 0.05);
      ctx.fillRect(x * size.width, c.y * size.height, c.length * size.width, c.thick);
    }

    // The flock steers by the rules, then is carried north.
    Gallery.stepBoids(birds, size, dt, RULES);
    for (const b of birds) {
      b.vy -= NORTH * dt;
      b.vx += NORTH * LEAN * dt;
      b.head = (b.head + 1) % TAIL;
      b.trail[b.head * 2] = b.x;
      b.trail[b.head * 2 + 1] = b.y;
    }

    // Each bird: a faint trail, then a small chevron, gold low in the sky and green high.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of birds) {
      const warmth = Math.max(0, Math.min(1, (b.y / size.height - 0.2) / 0.7));
      const c = Gallery.mix(GREEN, GOLD, warmth * warmth);
      const base = Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]);
      ctx.lineWidth = 1;
      for (let i = 1; i < TAIL; i++) {
        const a = (b.head - i + TAIL * 2) % TAIL;
        const p = (a + 1) % TAIL;
        // Skip the segment where a bird wrapped from one edge to the other.
        if (Math.abs(b.trail[p * 2 + 1] - b.trail[a * 2 + 1]) > size.height / 2 || Math.abs(b.trail[p * 2] - b.trail[a * 2]) > size.width / 2) continue;
        ctx.strokeStyle = 'rgba(' + base + ', ' + 0.3 * (1 - i / TAIL) + ')';
        ctx.beginPath();
        ctx.moveTo(b.trail[p * 2], b.trail[p * 2 + 1]);
        ctx.lineTo(b.trail[a * 2], b.trail[a * 2 + 1]);
        ctx.stroke();
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(' + base + ', 0.95)';
      Gallery.drawChevron(ctx, b.x, b.y, Math.atan2(b.vy, b.vx), BIRD_SIZE);
    }

    // The dark hills along the foot.
    ctx.fillStyle = HILLS;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of hills) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
