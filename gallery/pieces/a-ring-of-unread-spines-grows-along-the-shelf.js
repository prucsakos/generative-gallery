// A Ring of Unread Spines Grows Along the Shelf: differential growth of a closed
// line, drawn as a ring of book spines. A small loop grows as each edge lengthens
// and splits, and its points push one another apart, so the ring folds. Along the
// loop, a spine is set at every second edge, turned to follow the edge, so the
// closed line reads as shelved books. The spines are muted greens, with gold bands
// on some, and faint shelf rules run behind them. The ring grows slowly, then
// begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 3636;
  const SHELF_TOP = '#1d2a22';
  const SHELF_BOTTOM = '#14201a';
  const SHELF_RULE = 'rgba(201, 165, 74, 0.12)';
  const SHELF_COUNT = 9;
  const SPINE_COLOURS = ['#2f4f3c', '#3d5a3e', '#6f8b4e', '#1f3b2c', '#9a9a4e'];
  const GOLD = '#c9a54a';
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the growth slow and stable
  const CYCLE = 85; // seconds from the start loop to the full ring, then it begins again
  const SPINE_EVERY = 2; // a spine is set at every second edge of the loop
  const SPINE_LENGTH = 12; // pixels, the long side of each spine
  const SPINE_WIDTH = 4; // pixels, the short side
  const GOLD_ONE_IN = 6; // one spine in this many carries a gold band

  // Add ?seed=<number> to the URL for a different ring.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.04,
    edgeRest: 0.014,
    edgeSplit: 0.02,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: 380,
  });

  let cycleStart = 0;
  let spineColours = [];

  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    spineColours = [];
  }

  function setup(ctx, size) {
    reset(size, 0);
  }

  function drawShelves(ctx, size) {
    const gradient = ctx.createLinearGradient(0, 0, 0, size.height);
    gradient.addColorStop(0, SHELF_TOP);
    gradient.addColorStop(1, SHELF_BOTTOM);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size.width, size.height);

    ctx.strokeStyle = SHELF_RULE;
    ctx.lineWidth = 1;
    for (let i = 1; i <= SHELF_COUNT; i++) {
      const y = Math.round((i / (SHELF_COUNT + 1)) * size.height) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size.width, y);
      ctx.stroke();
    }
  }

  // Sets a spine at the midpoint of an edge, turned to follow it.
  function drawSpine(ctx, a, b, colour, gold) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);
    ctx.fillStyle = colour;
    ctx.fillRect(-SPINE_LENGTH / 2, -SPINE_WIDTH / 2, SPINE_LENGTH, SPINE_WIDTH);
    if (gold) {
      ctx.fillStyle = GOLD;
      ctx.fillRect(-SPINE_LENGTH / 2, -SPINE_WIDTH / 2, SPINE_LENGTH, 1);
      ctx.fillRect(-SPINE_LENGTH / 2, SPINE_WIDTH / 2 - 1, SPINE_LENGTH, 1);
    }
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    drawShelves(ctx, size);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }

    const points = loop.points;
    const n = points.length;
    // Keep one colour and gold flag per edge, so spines do not change as they grow.
    for (let i = spineColours.length; i < n; i++) {
      spineColours.push({
        colour: random.pick(SPINE_COLOURS),
        gold: random.next() < 1 / GOLD_ONE_IN,
      });
    }
    for (let i = 0; i < n; i += SPINE_EVERY) {
      const a = points[i];
      const b = points[(i + 1) % n];
      drawSpine(ctx, a, b, spineColours[i].colour, spineColours[i].gold);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
