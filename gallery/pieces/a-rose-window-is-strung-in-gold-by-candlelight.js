// A Rose Window Is Strung in Gold by Candlelight: string art, straight chords
// around a circle with a slowly changing multiplier. Points are set evenly round a
// circle, and a straight thread joins each point at angle A to the point at angle
// A times a multiplier. A multiplier of 2 makes a heart-shaped curve, 3 makes a
// two-lobed one, and values between make shapes that flow from one to the next.
// Here the multiplier drifts slowly, so the threads sweep through those shapes like
// the tracery of a great rose window. The threads are gold and muted green over a
// dark green wall, and a row of candle flames flickers along the floor.
(function () {
  'use strict';

  const DEFAULT_SEED = 1666;
  const WALL_TOP = '#101c16';
  const WALL_BOTTOM = '#1b2d22';
  const GOLD = 'rgba(214, 178, 88, 0.7)';
  const GREEN = 'rgba(122, 164, 116, 0.6)';
  const RING = 'rgba(214, 178, 88, 0.55)';
  const FLAME = '#e6c86a';
  const CHORDS = 150; // threads, one from each point round the circle; more is too slow to draw
  const RADIUS_FRACTION = 0.43; // the circle's radius, as a fraction of the shorter side
  const MULTIPLIER_MIN = 0.6; // the multiplier drifts slowly between these
  const MULTIPLIER_MAX = 6.4;
  const MULTIPLIER_PERIOD = 360; // seconds for the multiplier to make one slow round
  const CANDLE_COUNT = 11;

  // Add ?seed=<number> to the URL for a different start in the multiplier's round.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startPhase = random.range(0, Math.PI * 2);

  const candles = [];
  for (let i = 0; i < CANDLE_COUNT; i++) {
    candles.push({ u: (i + 0.5) / CANDLE_COUNT, phase: random.range(0, Math.PI * 2), rate: random.range(1.1, 2.3) });
  }

  let cx = 0;
  let cy = 0;
  let radius = 1;

  function setup(ctx, size) {
    cx = size.width / 2;
    cy = size.height * 0.47;
    radius = Math.min(size.width, size.height) * RADIUS_FRACTION;
  }

  // The multiplier at a time: it swings slowly between its limits.
  function multiplierAt(time) {
    const swing = 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / MULTIPLIER_PERIOD + startPhase);
    return MULTIPLIER_MIN + (MULTIPLIER_MAX - MULTIPLIER_MIN) * swing;
  }

  // Strokes every thread: from the point at angle A to the point at angle A times
  // the multiplier. Alternate threads are gold and green.
  function drawStrings(ctx, multiplier) {
    ctx.lineWidth = 0.9;
    for (let colour = 0; colour < 2; colour++) {
      ctx.strokeStyle = colour === 0 ? GOLD : GREEN;
      ctx.beginPath();
      for (let i = colour; i < CHORDS; i += 2) {
        const a = (i / CHORDS) * Math.PI * 2;
        const b = a * multiplier;
        ctx.moveTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
        ctx.lineTo(cx + Math.cos(b) * radius, cy + Math.sin(b) * radius);
      }
      ctx.stroke();
    }
  }

  function drawFrame(ctx) {
    ctx.strokeStyle = RING;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // A row of candle flames along the floor, each flickering on its own rhythm.
  function drawCandles(ctx, size, time) {
    const baseY = size.height * 0.95;
    ctx.fillStyle = FLAME;
    for (const c of candles) {
      const flicker = 0.7 + 0.3 * Math.sin(time * c.rate + c.phase) * Math.sin(time * c.rate * 0.37 + c.phase * 2);
      const fx = c.u * size.width;
      ctx.globalAlpha = 0.07 * flicker;
      ctx.beginPath();
      ctx.arc(fx, baseY - 7, 18 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9 * flicker;
      ctx.beginPath();
      ctx.ellipse(fx, baseY - 7, 2.2, 5.5 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, WALL_TOP, WALL_BOTTOM);

    // The threads add their light where they cross.
    ctx.globalCompositeOperation = 'lighter';
    drawStrings(ctx, multiplierAt(time));
    ctx.globalCompositeOperation = 'source-over';

    drawFrame(ctx);
    drawCandles(ctx, size, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
