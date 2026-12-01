// The Swifts of the Nave Turn Toward the Candles: a boids flocking simulation, read as a cathedral
// lit by candles, in deep blues with one warm accent. A flock of small birds wheels through the
// dark of a great nave. Each bird follows the three rules of flocking: steer the way its
// neighbours steer, draw close to them, and keep clear of them. A row of candles burns along the
// floor, and the birds are drawn gently toward the flames, so the flock swirls and bunches round
// them. A bird is pale blue in the dark and warms toward cream where a flame lights it, and the
// candle flames, in amber, are the one warm colour. Faint pointed arches rise behind.
(function () {
  'use strict';

  const DEFAULT_SEED = 1342;
  const TOP = '#050a22';
  const BOTTOM = '#10205a';
  const ARCH = 'rgba(70, 110, 200, 0.2)';
  const BIRD = [120, 166, 255];
  const LIT = [255, 226, 176];
  const AMBER = [255, 176, 84];
  const MIN_SPEED = 26;
  const MAX_SPEED = 52;
  const RULES = {
    neighbourRange: 120,
    separationRange: 24,
    align: 1.3,
    cohere: 0.22,
    separate: 40,
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };
  const CANDLES = 7;
  const FLOOR = 0.92; // where the candles stand, as a fraction of the height
  const ATTRACTION = 14; // how strongly a flame draws a bird, in pixels per second squared
  const LIGHT_REACH = 0.28; // how far a flame lights a bird, as a fraction of the shorter side
  const TAIL = 10; // positions kept for each bird's trail
  const BIRD_SIZE = 6;

  // Add ?seed=<number> to the URL for a different flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const flames = [];
  for (let i = 0; i < CANDLES; i++) {
    flames.push({ u: (i + 0.5) / CANDLES, phase: random.range(0, Gallery.TAU), rate: random.range(1.2, 2.4) });
  }

  let birds = [];
  let short = 1;

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    const count = Math.min(160, Math.max(60, Math.round((size.width * size.height) / 6500)));
    birds = Gallery.createBoids(Gallery.createRandom(seed), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function () {
        return BIRD;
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
  }

  function amber(alpha) {
    return 'rgba(' + AMBER[0] + ', ' + AMBER[1] + ', ' + AMBER[2] + ', ' + alpha + ')';
  }

  // A row of pointed arches along the back of the nave, in fine lines.
  function drawArches(ctx, size) {
    const count = 5;
    const w = size.width / count;
    const base = size.height * 0.9;
    const spring = size.height * 0.5;
    ctx.lineWidth = 1;
    ctx.strokeStyle = ARCH;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x0 = i * w + w * 0.12;
      const x1 = (i + 1) * w - w * 0.12;
      const cx = (x0 + x1) / 2;
      const half = (x1 - x0) / 2;
      const apex = base - spring - half * 1.5;
      ctx.moveTo(x0, base);
      ctx.lineTo(x0, base - spring);
      ctx.bezierCurveTo(x0, base - spring - half * 0.8, cx - half * 0.3, apex + half * 0.45, cx, apex);
      ctx.bezierCurveTo(cx + half * 0.3, apex + half * 0.45, x1, base - spring - half * 0.8, x1, base - spring);
      ctx.lineTo(x1, base);
    }
    ctx.stroke();
  }

  function flamePosition(f, size) {
    return { x: size.width * (0.08 + 0.84 * f.u), y: size.height * FLOOR };
  }

  function draw(ctx, size, dt, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, TOP);
    sky.addColorStop(1, BOTTOM);
    Gallery.fillBackground(ctx, size, sky);
    drawArches(ctx, size);

    const lights = flames.map(function (f) {
      return flamePosition(f, size);
    });

    // The flock steers by the rules, and each bird is drawn a little toward the nearest flame.
    Gallery.stepBoids(birds, size, dt, RULES);
    for (const b of birds) {
      let nearest = null;
      let best = Infinity;
      for (const l of lights) {
        const d = Math.hypot(l.x - b.x, l.y - b.y);
        if (d < best) {
          best = d;
          nearest = l;
        }
      }
      if (nearest && best > 1) {
        b.vx += ((nearest.x - b.x) / best) * ATTRACTION * dt;
        b.vy += ((nearest.y - b.y) / best) * ATTRACTION * dt;
      }
      b.head = (b.head + 1) % TAIL;
      b.trail[b.head * 2] = b.x;
      b.trail[b.head * 2 + 1] = b.y;
      b.glow = Math.exp(-Math.pow(best / (LIGHT_REACH * short), 2));
    }

    // Each bird: a faint trail, then a small chevron, pale blue warming to cream near a flame.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of birds) {
      const c = Gallery.mix(BIRD, LIT, b.glow);
      const rgb = Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]);
      ctx.lineWidth = 1;
      for (let i = 1; i < TAIL; i++) {
        const a = (b.head - i + TAIL * 2) % TAIL;
        const p = (a + 1) % TAIL;
        ctx.strokeStyle = 'rgba(' + rgb + ', ' + 0.3 * (1 - i / TAIL) + ')';
        ctx.beginPath();
        ctx.moveTo(b.trail[p * 2], b.trail[p * 2 + 1]);
        ctx.lineTo(b.trail[a * 2], b.trail[a * 2 + 1]);
        ctx.stroke();
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(' + rgb + ', 0.95)';
      Gallery.drawChevron(ctx, b.x, b.y, Math.atan2(b.vy, b.vx), BIRD_SIZE);
    }

    // The candles: a soft glow, a flame, and a stub.
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const p = lights[i];
      const flicker = 0.78 + 0.22 * Math.sin(time * f.rate + f.phase) * Math.sin(time * f.rate * 0.43 + f.phase * 2);
      const glow = ctx.createRadialGradient(p.x, p.y - 8, 0, p.x, p.y - 8, 70 * flicker);
      glow.addColorStop(0, amber(0.32 * flicker));
      glow.addColorStop(1, amber(0));
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 80, p.y - 88, 160, 160);
      ctx.fillStyle = amber(0.95);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 8, 2.6, 8 * flicker, 0, 0, Gallery.TAU);
      ctx.fill();
      ctx.strokeStyle = amber(0.5);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y + size.height * 0.07);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
