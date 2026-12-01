// The Old Sky Is Packed with Silver Rings: circle packing, read as an old star chart, in monochrome
// with fine grain. Circles of every size are packed across the sky without touching, big ones
// first and then smaller and smaller ones in the gaps, so the sky is full of stars of every
// magnitude. A large star is a ring with a cross of rays, a middle one a ring, and the smallest
// a dot. The brightest stars are joined to their neighbours by thin dashed lines into
// constellations. The whole sky turns very slowly about its centre while the chart's own frame,
// a ring of degree ticks, stays still, and each star twinkles a little at its own pace.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1618;
  const GROUND = '#070707';
  const ATTEMPTS = 42000;
  const BIGGEST = 0.03; // largest radius, as a fraction of the sky's width
  const SMALLEST = 0.0026;
  const GAP = 5; // pixels between circles
  const BRIGHT_STARS = 46; // stars joined into constellations
  const LINK_REACH = 0.2; // furthest a constellation line reaches, as a fraction of the sky's width
  const TURN_SPEED = 0.0035; // radians per second the sky turns
  const SETTLE = 28; // seconds over which the stars appear, the biggest first
  const GROW = 6; // seconds a star takes to reach its full size
  const WHITE = [240, 240, 238];

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let stars = [];
  let links = [];
  let span = 1; // the sky is a square this wide, large enough to cover the window at any turn
  let biggest = 1;

  function white(alpha) {
    return 'rgba(' + WHITE[0] + ', ' + WHITE[1] + ', ' + WHITE[2] + ', ' + alpha + ')';
  }

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    span = Math.hypot(size.width, size.height);
    stars = Gallery.packCirclesDescending(rng, { width: span, height: span }, {
      attempts: ATTEMPTS,
      biggest: BIGGEST,
      smallest: SMALLEST,
      power: 2.4,
      gap: GAP,
    });
    biggest = 0;
    for (const s of stars) biggest = Math.max(biggest, s.r);
    for (const s of stars) {
      s.born = (1 - s.r / biggest) * SETTLE + rng.range(0, 2);
      s.phase = rng.range(0, TAU);
      s.rate = rng.range(0.3, 1.1);
      s.tier = s.r > biggest * 0.72 ? 2 : s.r > biggest * 0.22 ? 1 : 0;
    }

    // Constellations: each of the brightest stars is joined to its two nearest neighbours among them.
    const bright = stars.slice().sort(function (a, b) {
      return b.r - a.r;
    }).slice(0, BRIGHT_STARS);
    links = [];
    for (const a of bright) {
      const near = bright
        .filter(function (b) {
          return b !== a && Math.hypot(a.x - b.x, a.y - b.y) < LINK_REACH * span;
        })
        .sort(function (p, q) {
          return Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(a.x - q.x, a.y - q.y);
        })
        .slice(0, 2);
      for (const b of near) {
        if (!links.some(function (l) { return (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a); })) links.push([a, b]);
      }
    }
  }

  function smooth(t) {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  }

  // The chart's own frame, which does not turn: a ring with degree ticks, long every fifteen.
  function drawFrame(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const r = Math.min(size.width, size.height) * 0.46;
    ctx.lineWidth = 1;
    ctx.strokeStyle = white(0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg / 360) * TAU;
      const long = deg % 15 === 0;
      ctx.moveTo(cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3));
      ctx.lineTo(cx + Math.cos(a) * (r + (long ? 15 : 8)), cy + Math.sin(a) * (r + (long ? 15 : 8)));
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, GROUND);

    // Only stars that are on the window at this turn of the sky are drawn.
    const turn = time * TURN_SPEED;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const margin = biggest * 2 + 20;
    for (const s of stars) {
      const dx = s.x - span / 2;
      const dy = s.y - span / 2;
      const sx = dx * cos - dy * sin;
      const sy = dx * sin + dy * cos;
      s.visible = Math.abs(sx) < size.width / 2 + margin && Math.abs(sy) < size.height / 2 + margin;
    }

    ctx.save();
    ctx.translate(size.width / 2, size.height / 2);
    ctx.rotate(turn);
    ctx.translate(-span / 2, -span / 2);

    // The sky's graticule: faint rings round its centre and spokes every fifteen degrees.
    ctx.lineWidth = 1;
    ctx.strokeStyle = white(0.09);
    ctx.beginPath();
    for (let r = span * 0.1; r < span * 0.72; r += span * 0.1) {
      ctx.moveTo(span / 2 + r, span / 2);
      ctx.arc(span / 2, span / 2, r, 0, TAU);
    }
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      ctx.moveTo(span / 2, span / 2);
      ctx.lineTo(span / 2 + Math.cos(a) * span * 0.72, span / 2 + Math.sin(a) * span * 0.72);
    }
    ctx.stroke();

    // Constellation lines, thin and dashed.
    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = white(0.4);
    ctx.beginPath();
    for (const l of links) {
      if (!l[0].visible && !l[1].visible) continue;
      if (time < Math.max(l[0].born, l[1].born) + GROW) continue;
      ctx.moveTo(l[0].x, l[0].y);
      ctx.lineTo(l[1].x, l[1].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Stars by magnitude: dots, rings, and rings with a cross of rays. Each tier is one path, drawn
    // with the tier's own brightness, which breathes slowly.
    const breath = 0.88 + 0.12 * Math.sin(time * 0.6);
    for (let tier = 0; tier < 3; tier++) {
      ctx.beginPath();
      for (const s of stars) {
        if (s.tier !== tier || !s.visible) continue;
        const grown = smooth((time - s.born) / GROW);
        if (grown <= 0) continue;
        const r = s.r * grown;
        if (tier === 0) {
          ctx.moveTo(s.x + r, s.y);
          ctx.arc(s.x, s.y, Math.max(0.7, r * 0.7), 0, TAU);
        } else {
          ctx.moveTo(s.x + r, s.y);
          ctx.arc(s.x, s.y, r, 0, TAU);
          if (tier === 2) {
            const ray = r * 1.4;
            ctx.moveTo(s.x - ray, s.y);
            ctx.lineTo(s.x + ray, s.y);
            ctx.moveTo(s.x, s.y - ray);
            ctx.lineTo(s.x, s.y + ray);
            ctx.moveTo(s.x + r * 0.3, s.y);
            ctx.arc(s.x, s.y, r * 0.3, 0, TAU);
          }
        }
      }
      if (tier === 0) {
        ctx.fillStyle = white(0.8 * breath);
        ctx.fill();
      } else {
        ctx.strokeStyle = white((tier === 2 ? 0.95 : 0.7) * breath);
        ctx.lineWidth = tier === 2 ? 1.3 : 1;
        ctx.stroke();
      }
    }
    ctx.restore();

    drawFrame(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
