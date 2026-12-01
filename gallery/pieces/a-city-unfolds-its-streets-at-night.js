// A City Unfolds Its Streets at Night: an L-system grown as a road network,
// seen from above. The streets branch outward from a centre, one level at a
// time, the way a city spreads along its roads. Lamps glimmer at the ends of
// the streets as they are laid, and the tip of the growing street is the only
// red. The picture holds, then fades, and the city begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 1984;
  const BACKGROUND = '#070707';
  const INK = '#ededed';
  const RED = '#d72620';
  const ITERATIONS = 3;
  const ANGLE = Math.PI / 2; // streets meet at right angles, as in a city grid
  const STREET_WIDTH = 1.2;
  const CYCLE = 60; // seconds from empty to full and back
  const GROW = 40; // seconds for the streets to be laid
  const HOLD = 10; // seconds the full city stays before fading
  const LAMP_COUNT = 160;
  const LAMP_RADIUS = 1.1;

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The street network in unit lengths. A Koch-like rule with right-angle
  // turns lays out square blocks, and every street is one level deep, so
  // the streets are laid one after another as the city grows.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F+F-F-F+F',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: 1,
    startAngle: 0,
  });

  // Lamps sit at random points in the window, unevenly spread, each twinkling
  // on its own phase.
  const lamps = [];
  for (let i = 0; i < LAMP_COUNT; i++) {
    lamps.push({
      u: random.next(),
      v: random.next(),
      phase: random.range(0, Math.PI * 2),
    });
  }

  let scaledLevels = [];

  // Fits the street network to the window, centred on the window's middle.
  function setup(ctx, size) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const level of levels) {
      for (const s of level) {
        minX = Math.min(minX, s.x1, s.x2);
        maxX = Math.max(maxX, s.x1, s.x2);
        minY = Math.min(minY, s.y1, s.y2);
        maxY = Math.max(maxY, s.y1, s.y2);
      }
    }

    const scale = Math.min(
      (size.width * 0.9) / (maxX - minX),
      (size.height * 0.9) / (maxY - minY)
    );
    const centreX = size.width / 2 - ((minX + maxX) / 2) * scale;
    const centreY = size.height / 2 - ((minY + maxY) / 2) * scale;

    scaledLevels = levels.map(function (level) {
      return level.map(function (s) {
        return {
          x1: centreX + s.x1 * scale,
          y1: centreY + s.y1 * scale,
          x2: centreX + s.x2 * scale,
          y2: centreY + s.y2 * scale,
        };
      });
    });
  }

  // Full strength while the city is laid and held; fades after the hold.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return Math.max(0, 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD));
  }

  function drawLamps(ctx, size, time, alpha) {
    ctx.fillStyle = INK;
    for (const lamp of lamps) {
      const glimmer = 0.5 + 0.5 * Math.sin(0.7 * time + lamp.phase);
      ctx.globalAlpha = alpha * (0.25 + 0.5 * glimmer);
      ctx.beginPath();
      ctx.arc(lamp.u * size.width, lamp.v * size.height, LAMP_RADIUS, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const t = time % CYCLE;
    const alpha = alphaAt(t);
    const progress = Math.min(1, t / GROW);

    drawLamps(ctx, size, time, alpha);

    ctx.strokeStyle = INK;
    const tip = Gallery.drawLSystemGrowth(ctx, scaledLevels, progress * levels.length, {
      widthAt: function () {
        return STREET_WIDTH;
      },
      alphaAt: function (depth) {
        return alpha * (0.45 + 0.55 * (1 - depth / levels.length));
      },
    });

    // The growing street's tip is the only red.
    if (tip && t < GROW) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
