// Soft Lichen Writes Its Slow Rosettes on Stone: an L-system that grows over time,
// read as moss and lichen spreading on pale stone. An L-system is a rule that
// rewrites a short string again and again; read as turtle moves, the string
// becomes a branching shape. Here the rule makes a radial rosette: nine arms that
// each branch and branch again. Colonies are placed across the stone with circle
// packing so none overlap, and each one grows outward from its centre, one level
// at a time, starting at its own moment. The palette is pastel on a pale ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 5252;
  const STONE_TOP = '#f4f1ea';
  const STONE_BOTTOM = '#e8e3d8';
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#d5e8b8', '#f5e7a1'];
  const ITERATIONS = 2; // levels of branching; one more makes ten times the segments and is too slow
  const ANGLE = (40 * Math.PI) / 180; // the angle at each branching
  const ARMS = 9; // arms in a rosette, spaced evenly around its centre
  const SHRINK = 0.72; // each level of branching is this fraction of the one before
  const COLONY_ATTEMPTS = 220;
  const COLONY_MIN_RADIUS = 0.09; // fraction of the shorter side
  const COLONY_MAX_RADIUS = 0.2;
  const COLONY_GAP = 10; // pixels between colonies
  const CYCLE = 100; // seconds for the whole stone to grow, hold, and fade
  const START_SPREAD = 38; // colonies start growing at times spread over this many seconds
  const GROW = 40; // seconds a colony takes to spread fully
  const FADE = 12; // seconds at the end of the cycle when everything fades

  // Add ?seed=<number> to the URL for a different stone.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  // One arm of a rosette, in unit space, branching again and again. A colony
  // turns copies of this arm around its centre.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]F',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: 0,
  });

  // The farthest any segment reaches from the centre, so a colony can be scaled
  // to fit its circle.
  let unitReach = 1;
  for (const level of levels) {
    for (const s of level) {
      unitReach = Math.max(unitReach, Math.hypot(s.x1, s.y1), Math.hypot(s.x2, s.y2));
    }
  }

  let colonies = [];

  // Places the colonies, then scales and turns a copy of the rosette for each.
  function setup(ctx, size) {
    const placed = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: COLONY_ATTEMPTS,
      minRadius: COLONY_MIN_RADIUS,
      maxRadius: COLONY_MAX_RADIUS,
      gap: COLONY_GAP,
      extra: function (rng) {
        return {
          colour: rng.pick(PASTELS),
          rotation: rng.range(0, Math.PI * 2),
          start: rng.range(0, START_SPREAD),
        };
      },
    });

    colonies = placed.map(function (c) {
      const scale = (c.r * 0.96) / unitReach;
      const cos = Math.cos(c.rotation);
      const sin = Math.sin(c.rotation);
      const place = function (x, y) {
        return {
          x: c.x + (x * cos - y * sin) * scale,
          y: c.y + (x * sin + y * cos) * scale,
        };
      };
      return {
        colour: c.colour,
        start: c.start,
        // Each level holds every arm's segments, interleaved arm by arm, so all
        // the arms of a rosette grow together.
        levels: levels.map(function (level) {
          const segments = [];
          for (const s of level) {
            for (let k = 0; k < ARMS; k++) {
              const turn = (k / ARMS) * Math.PI * 2;
              const tc = Math.cos(turn);
              const ts = Math.sin(turn);
              const a = place(s.x1 * tc - s.y1 * ts, s.x1 * ts + s.y1 * tc);
              const b = place(s.x2 * tc - s.y2 * ts, s.x2 * ts + s.y2 * tc);
              segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
            }
          }
          return segments;
        }),
      };
    });
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, STONE_TOP, STONE_BOTTOM);

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const colony of colonies) {
      const progress = Math.min(1, Math.max(0, (t - colony.start) / GROW));
      if (progress <= 0) continue;
      ctx.strokeStyle = colony.colour;
      Gallery.drawLSystemGrowth(ctx, colony.levels, progress * levels.length, {
        widthAt: function (depth) {
          return Math.max(1.1, 3.4 - depth * 0.7);
        },
        alphaAt: function (depth) {
          return fade * (0.95 - 0.12 * depth);
        },
      });
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
