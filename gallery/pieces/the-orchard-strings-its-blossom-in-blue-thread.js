// The Orchard Strings Its Blossom in Blue Thread: string art of straight chords around a
// circle with a slowly changing multiplier, read as an orchard in bloom at night, in
// deep blues with one warm accent. Each tree's crown is a circle with points set
// round it, and a straight thread joins each point at angle A to the point at angle A
// times a multiplier. As the multiplier drifts, the threads sweep through shapes like
// blossom opening and closing. Seven trees stand in two rows under a deep blue night,
// each with its own multiplier out of step with the others, and one tree glows warm.
(function () {
  'use strict';

  const DEFAULT_SEED = 3377;
  const SKY_TOP = '#050a22';
  const SKY_BOTTOM = '#10234f';
  const GROUND = '#08122e';
  const THREAD = 'rgba(88, 150, 226, 0.5)';
  const RING = 'rgba(88, 150, 226, 0.3)';
  const TRUNK = 'rgba(40, 74, 140, 0.85)';
  const WARM_THREAD = 'rgba(255, 182, 104, 0.62)';
  const WARM_RING = 'rgba(255, 182, 104, 0.4)';
  const CHORDS = 96; // threads per tree
  const MULTIPLIER_MIN = 0.7; // each multiplier drifts slowly between these
  const MULTIPLIER_MAX = 5.6;
  const PERIOD = 300; // seconds for a multiplier to make one slow round
  const FRONT = 4; // trees in the near row
  const BACK = 3; // trees in the far row

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let trees = [];
  let short = 1;

  // Sets the trees: a far row, smaller and higher, then a near row, larger. Each gets
  // its own start in the multiplier's slow round, and one is chosen to glow warm.
  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    const rng = Gallery.createRandom(seed);
    trees = [];
    const rows = [
      { count: BACK, y: 0.44, radius: 0.12, shift: 0.5 },
      { count: FRONT, y: 0.7, radius: 0.16, shift: 0 },
    ];
    for (const row of rows) {
      for (let i = 0; i < row.count; i++) {
        trees.push({
          x: ((i + 0.5 + row.shift) / (row.count + row.shift)) * size.width,
          y: size.height * row.y,
          r: short * row.radius,
          phase: rng.range(0, Math.PI * 2),
          warm: false,
        });
      }
    }
    trees[Math.floor(rng.range(0, trees.length))].warm = true;
  }

  // The multiplier of a tree at a time: it swings slowly between its limits.
  function multiplierAt(tree, time) {
    const swing = 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / PERIOD + tree.phase);
    return MULTIPLIER_MIN + (MULTIPLIER_MAX - MULTIPLIER_MIN) * swing;
  }

  function drawTree(ctx, tree, time) {
    const m = multiplierAt(tree, time);

    // The trunk, below the crown.
    ctx.strokeStyle = TRUNK;
    ctx.lineWidth = Math.max(2, tree.r * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tree.x, tree.y + tree.r);
    ctx.lineTo(tree.x, tree.y + tree.r * 1.75);
    ctx.stroke();

    // The crown's ring, then its threads, which add their light where they cross.
    ctx.lineWidth = 1;
    ctx.strokeStyle = tree.warm ? WARM_RING : RING;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = tree.warm ? WARM_THREAD : THREAD;
    ctx.beginPath();
    for (let i = 0; i < CHORDS; i++) {
      const a = (i / CHORDS) * Math.PI * 2;
      const b = a * m;
      ctx.moveTo(tree.x + Math.cos(a) * tree.r, tree.y + Math.sin(a) * tree.r);
      ctx.lineTo(tree.x + Math.cos(b) * tree.r, tree.y + Math.sin(b) * tree.r);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, size.height * 0.93, size.width, size.height * 0.07);

    for (const tree of trees) {
      drawTree(ctx, tree, time);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
