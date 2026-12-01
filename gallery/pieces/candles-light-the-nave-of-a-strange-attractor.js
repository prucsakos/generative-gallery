// Candles Light the Nave of a Strange Attractor: a Svensson strange attractor drawn
// point by point, in neon on near-black, read as a cathedral lit by candles. A
// strange attractor is a rule that is simple to state but whose points never
// settle into a repeating pattern. The Svensson rule takes each point to the next
// with sines and cosines, and its points gather into a wide, lace-like shape. The
// shape is mirrored left to right, like the symmetry of a nave, and drawn in
// bands of neon. A row of candle flames flickers along the bottom of the window,
// and a faint veil lets old points fade. The rule's constants drift slowly.
(function () {
  'use strict';

  const DEFAULT_SEED = 7007;
  const BACKGROUND = '#07080c';
  const NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000', '#00ff9c'];
  const FLAME = '#ffb000';
  const VEIL = 'rgba(7, 8, 12, 0.03)'; // painted each frame, so old points slowly fade
  const POINTS_PER_FRAME = 420;
  const BURN_IN = 200; // steps taken before drawing, so the rule settles onto its shape
  const POINT_RADIUS = 0.8; // pixels
  const BAND_LENGTH = 40000; // points per colour band, long enough that each colour reads on its own
  const DRIFT_PERIOD = 140; // seconds for the constants to make one slow loop
  const BASE = { a: 1.4, b: 1.56, c: 1.4, d: -6.56 };
  const DRIFT = { a: 0.05, b: 0.05, c: 0.04, d: 0.1 };
  const X_RANGE = 7.6; // the attractor's x values lie in about [-X_RANGE, X_RANGE]
  const Y_RANGE = 2.4; // and its y values in about [-Y_RANGE, Y_RANGE]
  const FILL = 0.46; // share of each half-side the attractor spans
  const CANDLE_COUNT = 11;

  // Add ?seed=<number> to the URL for a different cathedral.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const candles = [];
  for (let i = 0; i < CANDLE_COUNT; i++) {
    candles.push({ u: (i + 0.5) / CANDLE_COUNT, phase: random.range(0, Math.PI * 2), rate: random.range(1.2, 2.4) });
  }

  let x = 0;
  let y = 0;
  let plotted = 0;
  let sx = 1;
  let sy = 1;
  let cx = 0;
  let cy = 0;

  // The constants at a time: each drifts slowly around its base value.
  function constantsAt(time) {
    const phase = (2 * Math.PI * time) / DRIFT_PERIOD;
    return {
      a: BASE.a + DRIFT.a * Math.sin(phase),
      b: BASE.b + DRIFT.b * Math.sin(phase * 0.8 + 1.1),
      c: BASE.c + DRIFT.c * Math.sin(phase * 1.2 + 2.3),
      d: BASE.d + DRIFT.d * Math.sin(phase * 0.6 + 0.5),
    };
  }

  // One step of the Svensson rule.
  function stepRule(k) {
    const nx = k.d * Math.sin(k.a * x) - Math.sin(k.b * y);
    y = k.c * Math.cos(k.a * x) + Math.cos(k.b * y);
    x = nx;
  }

  function setup(ctx, size) {
    cx = size.width / 2;
    cy = size.height * 0.46;
    // Each axis spans its own side of the window, so the shape fills it.
    sx = (size.width * FILL) / X_RANGE;
    sy = (size.height * FILL) / Y_RANGE;
    x = random.range(-0.5, 0.5);
    y = random.range(-0.5, 0.5);
    const k = constantsAt(0);
    for (let i = 0; i < BURN_IN; i++) {
      stepRule(k);
    }
    plotted = 0;
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  // A row of candle flames along the bottom: a warm glow and a small bright core,
  // each flickering on its own rhythm.
  function drawCandles(ctx, size, time) {
    const baseY = size.height * 0.94;
    for (const c of candles) {
      const flicker = 0.7 + 0.3 * Math.sin(time * c.rate + c.phase) * Math.sin(time * c.rate * 0.37 + c.phase * 2);
      const fx = c.u * size.width;
      ctx.globalAlpha = 0.05 * flicker;
      ctx.fillStyle = FLAME;
      ctx.beginPath();
      ctx.arc(fx, baseY - 8, 18 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.85 * flicker;
      ctx.beginPath();
      ctx.ellipse(fx, baseY - 8, 2.2, 5.5 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const k = constantsAt(time);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      stepRule(k);
      ctx.fillStyle = NEON[Math.floor(plotted / BAND_LENGTH) % NEON.length];
      ctx.globalAlpha = 0.3;
      // The point, and its mirror across the vertical centre line.
      ctx.beginPath();
      ctx.arc(cx + x * sx, cy + y * sy, POINT_RADIUS, 0, Math.PI * 2);
      ctx.arc(cx - x * sx, cy + y * sy, POINT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      plotted++;
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    drawCandles(ctx, size, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
