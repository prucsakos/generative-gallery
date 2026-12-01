// What the Shuttle Carries Across: circles packed so that none overlap,
// the way threads fill a cloth. A warm shuttle line sways slowly over the
// packing and lights each circle it crosses, in proportion to how close
// the circle's centre is to the line.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 606;
  const BACKGROUND = '#0b1a2e';
  const WARP_COLOR = 'rgba(120, 160, 210, 0.06)';
  const WARP_SPACING = 12; // pixels between the faint vertical threads
  const ACCENT = '232, 131, 74'; // the warm colour, as r, g, b for rgba()
  const ATTEMPTS = 6000; // random placements tried per packing
  const GAP = 3; // pixels of space kept between neighbouring circles
  const MIN_RADIUS = 0.025; // fraction of the shorter side of the window
  const MAX_RADIUS = 0.09;
  const SHUTTLE_SPEED = 0.05; // radians per second of the sway
  const SHUTTLE_TRAVEL = 0.8; // fraction of the height the line sweeps
  const PALETTE = Gallery.palettes.indigo;

  // Add ?seed=<number> to the URL for a different packing.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let circles = [];

  // Greedy random packing: each trial circle is kept only if it fits inside
  // the window and clears every circle already placed. The seed is recreated
  // here, so each window size gets the same random sequence.
  function pack(size) {
    return Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return { color: rng.pick(PALETTE), phase: rng.range(0, TAU) };
      },
    });
  }

  function setup(ctx, size) {
    circles = pack(size);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    // Faint vertical threads, the warp of the cloth.
    ctx.strokeStyle = WARP_COLOR;
    ctx.lineWidth = 1;
    for (let x = 0; x < size.width; x += WARP_SPACING) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
      ctx.stroke();
    }

    const shuttleY =
      size.height * (0.5 + (SHUTTLE_TRAVEL / 2) * Math.sin(SHUTTLE_SPEED * time));

    for (const c of circles) {
      // Each circle breathes a little on its own phase.
      const r = c.r * (1 + 0.02 * Math.sin(0.3 * time + c.phase));

      ctx.globalAlpha = 1;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, TAU);
      ctx.fill();

      const distance = Math.abs(c.y - shuttleY);
      if (distance < r) {
        ctx.globalAlpha = 0.85 * (1 - distance / r);
        ctx.fillStyle = 'rgb(' + ACCENT + ')';
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, TAU);
        ctx.fill();
      }
    }

    // The shuttle's weft thread, drawn across the whole cloth.
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = 'rgb(' + ACCENT + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, shuttleY);
    ctx.lineTo(size.width, shuttleY);
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
