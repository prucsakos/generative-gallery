// A Chart of Packed Stars Keeps Its Gold Rings: circle packing, drawn as an old
// star chart. Circles are packed at random, none overlapping, and each becomes a
// star: a small bright core inside a fine gold ring. Faint meridian circles
// turn very slowly behind them, as the sky would on an old chart, over a muted
// green ground. The palette is muted greens with gold.
(function () {
  'use strict';

  const DEFAULT_SEED = 1572;
  const GROUND_TOP = '#1f3328';
  const GROUND_BOTTOM = '#132219';
  const GOLD = '#c9a54a';
  const GOLD_FAINT = 'rgba(201, 165, 74, 0.45)';
  const STAR_CORE = '#e6c86a';
  const MERIDIAN = 'rgba(201, 165, 74, 0.12)';
  const ATTEMPTS = 420;
  const MIN_RADIUS = 0.018; // fraction of the shorter side
  const MAX_RADIUS = 0.06;
  const GAP = 8; // pixels between circles
  const MERIDIAN_COUNT = 5;
  const MERIDIAN_TURN = 0.004; // radians per second the meridians turn

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let stars = [];
  let meridians = [];

  // Packs the stars, each with its own twinkle phase.
  function setup(ctx, size) {
    stars = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return { phase: rng.range(0, Math.PI * 2) };
      },
    });
    meridians = [];
    for (let i = 0; i < MERIDIAN_COUNT; i++) {
      meridians.push(0.2 + (i / MERIDIAN_COUNT) * 0.6 + random.range(-0.02, 0.02));
    }
  }

  // Faint concentric meridian circles, slowly turning as on a rotating chart.
  function drawMeridians(ctx, size, time) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    ctx.strokeStyle = MERIDIAN;
    ctx.lineWidth = 1;
    for (let i = 0; i < meridians.length; i++) {
      const f = meridians[i];
      ctx.beginPath();
      ctx.ellipse(cx, cy, f * short, f * short * 0.6, time * MERIDIAN_TURN * (i % 2 === 0 ? 1 : -1), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);
    drawMeridians(ctx, size, time);

    for (const s of stars) {
      // Each star's core breathes on its own phase.
      const twinkle = 0.7 + 0.3 * Math.sin(time * 0.5 + s.phase);

      ctx.strokeStyle = GOLD_FAINT;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = twinkle;
      ctx.fillStyle = STAR_CORE;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(1, s.r * 0.18), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
