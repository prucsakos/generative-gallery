// A Ring Folds Itself on Still Water: differential growth of a closed line.
// A small loop of points grows as each edge lengthens and splits, while the
// points push one another apart. The result is a folding, coral-like outline
// that expands slowly across the lake. Faint rain rings spread beneath it.
// The line is deep blue, and one stretch of it carries the single warm accent.
(function () {
  'use strict';

  const DEFAULT_SEED = 5151;
  const BACKGROUND_TOP = '#061427';
  const BACKGROUND_BOTTOM = '#0d2a4d';
  const LINE = 'rgba(143, 180, 222, 0.85)';
  const ACCENT = '#f0a35a';
  const RAIN_COUNT = 5;
  const RAIN_PERIOD = 7; // seconds per ring cycle
  const RAIN_SPEED = 22; // pixels per second the rings grow
  const START_COUNT = 24;
  const ACCENT_FRACTION = 0.12; // share of the loop that carries the warm accent
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the motion slow and stable
  const CYCLE = 70; // seconds from the start loop to the full fold, then it begins again
  const PUSH_RADIUS = 0.12; // fraction of the shorter side where the pointer nudges the line
  const PUSH_STRENGTH = 0.02; // gentle nudge per step, as a fraction of the shorter side
  const RIPPLE_LIFE = 6; // seconds a ripple made by a touch or click stays visible
  const RIPPLE_MAX_RADIUS = 160; // pixels a ripple grows to before it fades

  // Add ?seed=<number> to the URL for a different fold.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const canvas = document.querySelector('.piece-canvas');
  let pointer = null; // { x, y } in pixels while a mouse or finger is over the canvas
  let ripples = []; // rings started by a click or tap: { x, y, born }
  let pendingRipples = []; // taps waiting for the next frame to learn their start time

  // Pointer events cover both mouse and touch; the canvas keeps touch-action: none.
  canvas.addEventListener('pointermove', function (event) {
    const box = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  });
  canvas.addEventListener('pointerleave', function () {
    pointer = null;
  });
  canvas.addEventListener('pointerdown', function (event) {
    const box = canvas.getBoundingClientRect();
    pendingRipples.push({ x: event.clientX - box.left, y: event.clientY - box.top });
  });

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.04,
    edgeRest: 0.012,
    edgeSplit: 0.018,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: 420,
  });

  let cycleStart = 0;
  let accentStart = 0;
  let rain = [];

  // Starts a small loop at the centre of the window.
  function reset(size, time) {
    loop.reset(size, START_COUNT);
    accentStart = random.range(0, loop.points.length);
    cycleStart = time;
  }

  function setup(ctx, size) {
    rain = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      rain.push({
        u: random.range(0.05, 0.95),
        v: random.range(0.05, 0.95),
        phase: random.range(0, RAIN_PERIOD),
      });
    }
    reset(size, 0);
  }

  // Moves the line's points a little away from the pointer, so it bends around a finger.
  function nudgeFromPointer(points, scale) {
    if (!pointer) return;
    const radius = PUSH_RADIUS * scale;
    for (const p of points) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0 || dist >= radius) continue;
      const push = (1 - dist / radius) * PUSH_STRENGTH * scale;
      p.x += (dx / dist) * push;
      p.y += (dy / dist) * push;
    }
  }

  // Rings spread from each tap, then fade, like rain on the same water.
  function drawRipples(ctx, time) {
    for (const r of pendingRipples) {
      ripples.push({ x: r.x, y: r.y, born: time });
    }
    pendingRipples = [];
    ripples = ripples.filter(function (r) {
      return time - r.born < RIPPLE_LIFE;
    });
    ctx.lineWidth = 1.2;
    for (const r of ripples) {
      const age = (time - r.born) / RIPPLE_LIFE;
      ctx.globalAlpha = 0.45 * (1 - age);
      ctx.strokeStyle = '#9fc4ec';
      ctx.beginPath();
      ctx.arc(r.x, r.y, age * RIPPLE_MAX_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawRain(ctx, size, time) {
    ctx.lineWidth = 1;
    for (const drop of rain) {
      const age = (time + drop.phase) % RAIN_PERIOD;
      ctx.globalAlpha = 0.18 * (1 - age / RAIN_PERIOD);
      ctx.strokeStyle = '#9fc4ec';
      ctx.beginPath();
      ctx.arc(drop.u * size.width, drop.v * size.height, age * RAIN_SPEED, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, BACKGROUND_TOP);
    sky.addColorStop(1, BACKGROUND_BOTTOM);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    drawRain(ctx, size, time);
    drawRipples(ctx, time);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }

    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;
    nudgeFromPointer(points, loop.scale());

    // The line is one closed path, stroked in deep blue.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    });
    ctx.closePath();
    ctx.stroke();

    // The warm accent runs along one stretch of the line.
    const n = points.length;
    const span = Math.max(2, Math.floor(n * ACCENT_FRACTION));
    const start = Math.floor(accentStart) % n;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let k = 0; k <= span; k++) {
      const p = points[(start + k) % n];
      if (k === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
