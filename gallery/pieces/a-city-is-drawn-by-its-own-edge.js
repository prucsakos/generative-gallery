// A City Is Drawn by Its Own Edge: differential growth of a closed line, seen
// as a city's outline from above at night. A loop of points grows as its edges
// split and its points push apart, so its boundary folds like the edge of a
// town. Lamps glimmer across the ground inside it, in warm ochre and rust,
// over a dark earth-toned night.
(function () {
  'use strict';

  const DEFAULT_SEED = 7373;
  const GROUND_CENTRE = '#2a1d14';
  const GROUND_EDGE = '#0d0906';
  const OUTLINE = '#e0a46b';
  const WARM = ['#e0a46b', '#c8674a', '#f0c48a', '#b5793f'];
  const LAMP_COUNT = 140;
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2;
  const CYCLE = 80; // seconds from the first loop to the full outline, then it begins again

  // Add ?seed=<number> to the URL for a different outline.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.035,
    edgeRest: 0.011,
    edgeSplit: 0.017,
    repelRange: 0.028,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00005,
    damping: 0.92,
    maxPoints: 460,
  });

  let lamps = [];
  let cycleStart = 0;

  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
  }

  // Lamps are scattered across the window, each on its own glimmer.
  function setup(ctx, size) {
    lamps = [];
    for (let i = 0; i < LAMP_COUNT; i++) {
      lamps.push({
        u: random.range(0, 1),
        v: random.range(0, 1),
        size: random.range(0.6, 1.5),
        phase: random.range(0, Math.PI * 2),
        colour: random.pick(WARM),
      });
    }
    reset(size, 0);
  }

  // Whether a point lies inside the outline, by counting crossings of a ray.
  function insideOutline(x, y, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i];
      const b = points[j];
      const crosses = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function drawLamps(ctx, size, time, points) {
    for (const lamp of lamps) {
      const x = lamp.u * size.width;
      const y = lamp.v * size.height;
      if (!insideOutline(x, y, points)) continue;
      const glimmer = 0.5 + 0.5 * Math.sin(0.6 * time + lamp.phase);
      ctx.globalAlpha = 0.3 + 0.6 * glimmer;
      ctx.fillStyle = lamp.colour;
      ctx.beginPath();
      ctx.arc(x, y, lamp.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillRadialGlow(ctx, size, GROUND_CENTRE, GROUND_EDGE);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;
    drawLamps(ctx, size, time, points);

    // The outline, drawn as a soft glow and then a thin line.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    });
    ctx.closePath();
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
