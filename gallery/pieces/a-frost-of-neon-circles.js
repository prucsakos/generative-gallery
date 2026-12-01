// A Frost of Neon Circles: circle packing with the look of frost on a window.
// Circles are packed so none overlap. Each has a near-black centre, the frozen
// pane, and a neon rim, the light caught in the ice. A slow shimmer passes
// across the window, brightening the rims it reaches, and each circle breathes
// a little on its own phase.
(function () {
  'use strict';

  const DEFAULT_SEED = 7070;
  const BACKGROUND = '#06070b';
  const NEON = Gallery.palettes.neon;
  const ATTEMPTS = 5000;
  const GAP = 4; // pixels between neighbouring circles
  const MIN_RADIUS = 0.02; // fractions of the shorter side
  const MAX_RADIUS = 0.07;
  const SHIMMER_SPEED = 0.12; // radians per second the shimmer travels
  const BREATH_AMOUNT = 0.025; // how much each circle breathes

  // Add ?seed=<number> to the URL for a different frost.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let circles = [];

  // Packs the circles, each with a neon colour and a breathing phase.
  function setup(ctx, size) {
    circles = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return { colour: rng.pick(NEON), phase: rng.range(0, Math.PI * 2) };
      },
    });
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    // The shimmer is a band of light that travels across the window.
    const shimmerX = size.width * (0.5 + 0.6 * Math.sin(SHIMMER_SPEED * time));
    const shimmerWidth = size.width * 0.18;

    for (const c of circles) {
      const r = c.r * (1 + BREATH_AMOUNT * Math.sin(0.3 * time + c.phase));

      // The frozen pane: a dark centre with a faint pale wash.
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#0c0e14';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();

      // The neon rim brightens where the shimmer passes.
      const near = Math.max(0, 1 - Math.abs(c.x - shimmerX) / shimmerWidth);
      ctx.globalAlpha = 0.35 + 0.6 * near;
      ctx.strokeStyle = c.colour;
      ctx.lineWidth = 1 + 1.2 * near;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
