// The Circles Tremble Before the Storm: circle packing as a storm gathers. The
// circles are packed so none overlap, in muted greens. Through a one-minute
// cycle the tension rises: the circles tremble more, their gold rims brighten,
// and a band of gold light sweeps across the window like the front of a storm.
// Then the sky eases and the cycle begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 9090;
  const BACKGROUND_CENTRE = '#1f2a22';
  const BACKGROUND_EDGE = '#0b110d';
  const GREENS = Gallery.palettes.moss;
  const GOLD = [201, 165, 74];
  const ATTEMPTS = 4500;
  const GAP = 4;
  const MIN_RADIUS = 0.022; // fractions of the shorter side
  const MAX_RADIUS = 0.075;
  const CYCLE = 60; // seconds from calm, through the storm, to calm
  const TREMBLE = 1.6; // pixels of tremble at the height of the storm
  const FRONT_SPEED = 0.14; // radians per second the front sweeps across

  // Add ?seed=<number> to the URL for a different packing.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let circles = [];

  // Packs the circles, each with a green fill and a tremble phase.
  function setup(ctx, size) {
    circles = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return { colour: rng.pick(GREENS), phase: rng.range(0, Math.PI * 2) };
      },
    });
  }

  // How far into the storm the cycle is: 0 when calm, 1 at the height.
  function tensionAt(time) {
    const phase = (time % CYCLE) / CYCLE;
    return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillRadialGlow(ctx, size, BACKGROUND_CENTRE, BACKGROUND_EDGE);

    const tension = tensionAt(time);
    // The front is a band of gold light that crosses the window and returns.
    const frontX = size.width * (0.5 + 0.55 * Math.sin(FRONT_SPEED * time));
    const frontWidth = size.width * 0.14;

    for (const c of circles) {
      const trembleX = Math.sin(1.7 * time + c.phase) * TREMBLE * tension;
      const trembleY = Math.cos(1.3 * time + c.phase * 1.3) * TREMBLE * tension;
      const x = c.x + trembleX;
      const y = c.y + trembleY;

      ctx.globalAlpha = 0.55 + 0.35 * tension;
      ctx.fillStyle = c.colour;
      ctx.beginPath();
      ctx.arc(x, y, c.r, 0, Math.PI * 2);
      ctx.fill();

      // The gold rim: brighter where the front passes and as the storm builds.
      const near = Math.max(0, 1 - Math.abs(c.x - frontX) / frontWidth);
      const rim = Math.min(1, 0.15 + 0.5 * tension + 0.6 * near);
      ctx.globalAlpha = rim;
      ctx.strokeStyle = 'rgb(' + GOLD.join(', ') + ')';
      ctx.lineWidth = 0.8 + 1.2 * near;
      ctx.beginPath();
      ctx.arc(x, y, c.r, 0, Math.PI * 2);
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
