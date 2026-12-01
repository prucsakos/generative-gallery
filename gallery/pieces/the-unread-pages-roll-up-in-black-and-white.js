// The Unread Pages Roll Up in Black and White: circle packing, read as a library of unread
// books, in black, white and a single red. Circles of every size are packed across the
// window, none touching, big ones first and then smaller and smaller ones in the gaps, like
// the rolled ends of manuscripts stacked in a library vault. Each circle shows its pages as
// a spiral line, white paper with black ink or black with white, and the spirals turn very
// slowly, each at its own pace, as if the rolls were being unwound and wound again. The
// circles settle in from the largest to the smallest, and one circle, the single one nobody
// has closed, is red. When the shelves are full the piece rests, then fades and starts again.
(function () {
  'use strict';

  const DEFAULT_SEED = 7771;
  const BLACK = '#060606';
  const WHITE = '#f1efe9';
  const RED = '#d4161f';
  const ATTEMPTS = 8000;
  const BIGGEST = 0.09; // largest radius, as a fraction of the shorter side
  const SMALLEST = 0.008;
  const GAP = 4; // pixels between circles
  const BLACK_SHARE = 0.32; // share of the circles drawn as black discs with white pages
  const ARM = 3.2; // pixels between the arms of a spiral
  const SETTLE = 38; // seconds over which the circles settle in, largest first
  const GROW = 9; // seconds a circle takes to reach its full size
  const HOLD = 30; // seconds the full library rests before it fades and starts again

  // Add ?seed=<number> to the URL for a different arrangement of rolls.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let circles = [];
  let biggestRadius = 1;
  let endTime = 1;
  let now = 0;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    circles = Gallery.packCirclesDescending(rng, size, {
      attempts: ATTEMPTS,
      biggest: BIGGEST,
      smallest: SMALLEST,
      power: 2,
      gap: GAP,
    });
    biggestRadius = 0;
    for (const c of circles) biggestRadius = Math.max(biggestRadius, c.r);

    endTime = 0;
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      c.dark = rng.next() < BLACK_SHARE;
      c.turns = Math.max(3, Math.round((c.r * 0.92) / ARM));
      c.spin = rng.range(0.03, 0.1) * (rng.next() < 0.5 ? -1 : 1);
      c.phase = rng.range(0, Gallery.TAU);
      // The largest circles settle first.
      c.born = (1 - c.r / biggestRadius) * SETTLE + rng.range(0, 3);
      endTime = Math.max(endTime, c.born + GROW);
    }
    // The red circle is one of the larger ones.
    const large = circles.filter(function (c) {
      return c.r > biggestRadius * 0.7;
    });
    if (large.length) rng.pick(large).red = true;
    endTime += HOLD;
  }

  function smooth(t) {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  }

  // Adds one circle's spiral of pages to the current path.
  function addSpiral(ctx, c, r, time) {
    const steps = Math.max(24, c.turns * 22);
    const turn = c.phase + c.spin * time;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = turn + f * c.turns * Gallery.TAU;
      const rho = r * 0.92 * f;
      const x = c.x + Math.cos(a) * rho;
      const y = c.y + Math.sin(a) * rho;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillBackground(ctx, size, BLACK);

    // Discs first, one fill for each colour, then the spirals the same way.
    const groups = [
      { fill: WHITE, line: BLACK, test: function (c) { return !c.dark && !c.red; } },
      { fill: BLACK, line: WHITE, test: function (c) { return c.dark && !c.red; } },
      { fill: RED, line: WHITE, test: function (c) { return c.red; } },
    ];
    ctx.lineJoin = 'round';
    for (const g of groups) {
      ctx.fillStyle = g.fill;
      ctx.beginPath();
      let any = false;
      for (const c of circles) {
        if (!g.test(c)) continue;
        const grown = smooth((time - c.born) / GROW);
        if (grown <= 0) continue;
        const r = c.r * grown;
        ctx.moveTo(c.x + r, c.y);
        ctx.arc(c.x, c.y, r, 0, Gallery.TAU);
        any = true;
      }
      if (any) ctx.fill();

      ctx.strokeStyle = g.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      any = false;
      for (const c of circles) {
        if (!g.test(c)) continue;
        const grown = smooth((time - c.born) / GROW);
        if (grown <= 0.05) continue;
        addSpiral(ctx, c, c.r * grown, time);
        any = true;
      }
      if (any) ctx.stroke();
    }

    // A thin white ring round each black disc, so it reads against the black ground.
    ctx.strokeStyle = 'rgba(241, 239, 233, 0.55)';
    ctx.beginPath();
    for (const c of circles) {
      if (!c.dark) continue;
      const grown = smooth((time - c.born) / GROW);
      if (grown <= 0) continue;
      ctx.moveTo(c.x + c.r * grown, c.y);
      ctx.arc(c.x, c.y, c.r * grown, 0, Gallery.TAU);
    }
    ctx.stroke();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= endTime;
    },
    setup: setup,
    draw: draw,
  });
})();
