// A Silent Circle Frosts as It Folds: two techniques from the gallery, joined.
// From "The Old Sky Folds Its Silent Circle", differential growth: a closed line
// that grows and folds as its points push apart. From "A Hopalong Frost Forgets
// Its Pattern", a Hopalong attractor drawn as grey frost marks. Here every point
// of the growing line keeps its own Hopalong state, and each step adds a frost
// mark around that point, so frost crystals bloom along the outline as it folds.
// The attractor's constants follow the line's centre, so the crystals change
// shape as the line grows. Neither technique does this alone.
(function () {
  'use strict';

  const DEFAULT_SEED = 3131;
  const PAPER = '#eceeed';
  const INK = 'rgba(38, 38, 38, 0.9)';
  const FROST = 'rgba(30, 34, 36, 0.55)';
  const VEIL = 'rgba(236, 238, 237, 0.02)'; // painted each frame, so frost slowly thaws
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the folding slow
  const CYCLE = 90; // seconds from the start loop to the full fold, then it begins again
  const CRYSTAL_RADIUS = 0.035; // how far a point's frost reaches, as a fraction of the shorter side
  const MARKS_PER_POINT = 1; // marks each point adds per frame
  const MARK_RADIUS = 0.7; // pixels

  // Add ?seed=<number> to the URL for a different fold.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.04,
    edgeRest: 0.012,
    edgeSplit: 0.018,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: 420,
  });

  // Each loop point's own Hopalong state, grown as the loop grows.
  let hop = [];
  let cycleStart = 0;
  let short = 1;

  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    hop = [];
    for (let i = 0; i < START_COUNT; i++) {
      hop.push({ x: random.range(-0.5, 0.5), y: random.range(-0.5, 0.5) });
    }
  }

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    reset(size, 0);
    Gallery.fillBackground(ctx, size, PAPER);
  }

  // One Hopalong step for a state, with constants a, b, c.
  function stepHopalong(s, k) {
    const nx = s.y - Math.sign(s.x) * Math.sqrt(Math.abs(k.b * s.x - k.c));
    s.y = k.a - s.x;
    s.x = nx;
  }

  // The constants follow the centre of the line, so the crystals shift as it grows.
  function constantsFrom(points) {
    let cx = 0;
    let cy = 0;
    for (const p of points) {
      cx += p.x;
      cy += p.y;
    }
    cx /= points.length;
    cy /= points.length;
    const nx = (cx / short) * 2;
    const ny = (cy / short) * 2;
    return { a: 2 + 0.4 * Math.sin(nx), b: 1 + 0.3 * Math.cos(ny), c: 1 + 0.3 * Math.sin(nx + ny) };
  }

  function draw(ctx, size, dt, time) {
    // Frost slowly thaws: a faint veil over the whole window each frame.
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;
    while (hop.length < points.length) {
      hop.push({ x: random.range(-0.5, 0.5), y: random.range(-0.5, 0.5) });
    }

    // Each point adds frost marks around itself, from its own Hopalong state.
    const k = constantsFrom(points);
    const reach = CRYSTAL_RADIUS * short;
    ctx.fillStyle = FROST;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const s = hop[i];
      for (let m = 0; m < MARKS_PER_POINT; m++) {
        stepHopalong(s, k);
        ctx.beginPath();
        ctx.arc(p.x + s.x * reach * 0.2, p.y + s.y * reach * 0.2, MARK_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // The growing line itself, in ink.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    });
    ctx.closePath();
    ctx.stroke();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
