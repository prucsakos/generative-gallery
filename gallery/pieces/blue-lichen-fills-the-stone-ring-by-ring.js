// Blue Lichen Fills the Stone Ring by Ring: circle packing, read as moss and lichen on
// stone, in deep blues with one warm accent. Circles of every size are packed across
// the window, none overlapping, big ones first and then smaller and smaller ones in
// the gaps, the way lichen crowds a rock until almost no bare stone is left. Each
// circle is a rosette: a deep blue disc with a few finer rings inside it and a bright
// speck at its centre. The lichen spreads slowly outward from three starting points,
// each circle growing from nothing to its full size, and one circle, the largest,
// glows amber among the blues. When the stone is full the piece rests, then fades and
// starts again.
(function () {
  'use strict';

  const DEFAULT_SEED = 9042;
  const STONE_TOP = '#070d22';
  const STONE_BOTTOM = '#03060f';
  const BLUES = ['#0f2a5e', '#1a458a', '#2f6db8', '#6aa3dc', '#b4d3f0'];
  const AMBER = [255, 176, 92];
  const ATTEMPTS = 9000;
  const BIGGEST = 0.085; // largest radius, as a fraction of the shorter side
  const SMALLEST = 0.007;
  const GAP = 3.5; // pixels between circles
  const ORIGINS = 3; // points the lichen spreads from
  const SPREAD_SPEED = 38; // pixels per second the growth front moves
  const SPREAD_JITTER = 6; // seconds of random delay in each circle's start
  const GROW_TIME = 11; // seconds for a circle to reach full size
  const HOLD = 28; // seconds the full stone rests before it fades and starts again

  // Add ?seed=<number> to the URL for a different rock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let circles = [];
  let endTime = 1; // when the full stone has rested long enough
  let now = 0; // the piece's time in the latest frame

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    circles = Gallery.packCirclesDescending(rng, size, {
      attempts: ATTEMPTS,
      biggest: BIGGEST,
      smallest: SMALLEST,
      power: 2.2,
      gap: GAP,
    });

    const origins = [];
    for (let i = 0; i < ORIGINS; i++) {
      origins.push({ x: rng.range(0.15, 0.85) * size.width, y: rng.range(0.15, 0.85) * size.height });
    }

    let biggest = 0;
    endTime = 0;
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      let nearest = Infinity;
      for (const o of origins) nearest = Math.min(nearest, Math.hypot(c.x - o.x, c.y - o.y));
      c.born = nearest / SPREAD_SPEED + rng.range(0, SPREAD_JITTER);
      c.rings = 2 + Math.floor(rng.range(0, 3) + (c.r / (size.height * BIGGEST)) * 2);
      c.tone = rng.next();
      c.phase = rng.range(0, Math.PI * 2);
      endTime = Math.max(endTime, c.born + GROW_TIME);
      if (c.r > circles[biggest].r) biggest = i;
    }
    circles[biggest].warm = true;
    endTime += HOLD;
  }

  function smooth(t) {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  }

  function rgba(c, alpha) {
    return 'rgba(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillLinearSky(ctx, size, STONE_TOP, STONE_BOTTOM);

    for (const c of circles) {
      const grown = smooth((time - c.born) / GROW_TIME);
      if (grown <= 0) continue;
      const breath = 1 + 0.012 * Math.sin(time * 0.4 + c.phase);
      const r = c.r * grown * breath;
      if (r < 0.6) continue;

      // The disc and its rings take their blue from the circle's tone, brighter
      // toward the centre; the amber circle uses warm light instead.
      let disc;
      let line;
      let speck;
      if (c.warm) {
        disc = rgba(AMBER, 0.28);
        line = AMBER;
        speck = rgba([255, 226, 170], 0.95);
      } else {
        const body = Gallery.paletteRgb(BLUES, c.tone * 0.55);
        const edge = Gallery.paletteRgb(BLUES, 0.35 + c.tone * 0.65);
        disc = rgba(body, 0.78);
        line = edge;
        speck = rgba(Gallery.paletteRgb(BLUES, 1), 0.85);
      }

      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Gallery.TAU);
      ctx.fill();

      // Rings: the outer edge brightest, then finer rings stepping inward.
      ctx.lineWidth = Math.max(0.8, c.r * 0.035);
      for (let k = 0; k < c.rings; k++) {
        const ringR = r * (1 - k / (c.rings + 0.5));
        if (ringR < 1) break;
        ctx.strokeStyle = rgba(line, 0.75 - k * (0.5 / c.rings));
        ctx.beginPath();
        ctx.arc(c.x, c.y, ringR, 0, Gallery.TAU);
        ctx.stroke();
      }

      ctx.fillStyle = speck;
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(0.8, r * 0.08), 0, Gallery.TAU);
      ctx.fill();

      if (c.warm) {
        // A soft halo around the one warm circle.
        ctx.fillStyle = rgba(AMBER, 0.07 * grown);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r * 1.35, 0, Gallery.TAU);
        ctx.fill();
      }
    }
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
