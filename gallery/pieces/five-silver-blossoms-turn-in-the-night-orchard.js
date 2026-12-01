// Five Silver Blossoms Turn in the Night Orchard: a spirograph of nested rotating circles, read as an
// orchard in bloom at night, in charcoal with teal and pale silver. A spirograph is the path of a
// pen fixed inside a small circle that rolls round the inside of a larger one. Each of the five
// blossoms in this orchard is such a path, a rosette of looping petals, drawn twice with the pen
// at slightly different distances, in teal and in pale silver. The pen's distance swells and
// shrinks very slowly, so every blossom opens and closes, and each turns on its trunk. Fine rings
// show the circles that make it, with a small wheel rolling round the inside of the large one,
// carrying the pen. Pale petals drift down through the dark between the trees.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7007;
  const GROUND_TOP = '#101517';
  const GROUND_BOTTOM = '#060809';
  const TEAL = [48, 150, 154];
  const SILVER = [216, 228, 232];
  // [x, y, radius] as fractions of the window and of the shorter side; then the outer circle, the
  // rolling circle and the pen distance, in the same units, and how fast the blossom turns.
  const TREES = [
    { x: 0.5, y: 0.5, radius: 0.27, outer: 9, rolling: 4, pen: 6, turn: 0.012 },
    { x: 0.17, y: 0.6, radius: 0.15, outer: 7, rolling: 3, pen: 4.4, turn: -0.016 },
    { x: 0.83, y: 0.6, radius: 0.15, outer: 8, rolling: 3, pen: 5, turn: 0.015 },
    { x: 0.31, y: 0.23, radius: 0.1, outer: 10, rolling: 7, pen: 5.5, turn: -0.02 },
    { x: 0.69, y: 0.23, radius: 0.1, outer: 11, rolling: 4, pen: 6.4, turn: 0.019 },
  ];
  const SAMPLES = 640;
  const BREATH = 0.12; // how far the pen's distance swells and shrinks, as a share
  const BREATH_SPEED = 0.07; // radians per second
  const RING_SPEED = 0.18; // radians per second the rolling circle travels round the outer one
  const PETALS = 90; // petals falling through the orchard

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const phases = TREES.map(function () {
    return random.range(0, TAU);
  });
  let petals = [];

  function gcd(a, b) {
    return b === 0 ? a : gcd(b, a % b);
  }

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed + 3);
    petals = [];
    for (let i = 0; i < PETALS; i++) {
      petals.push({ x: rng.range(0, size.width), y: rng.range(0, size.height), fall: rng.range(5, 16), sway: rng.range(0, TAU), size: rng.range(0.7, 1.8) });
    }
  }

  function rgba(c, alpha) {
    return 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + alpha + ')';
  }

  function drawTree(ctx, size, tree, index, time) {
    const short = Math.min(size.width, size.height);
    const cx = tree.x * size.width;
    const cy = tree.y * size.height;
    const radius = tree.radius * short;
    const turns = (TAU * tree.rolling) / gcd(tree.outer, tree.rolling);
    const reach = tree.outer - tree.rolling + tree.pen * (1 + BREATH);
    const scale = radius / reach;
    const pen = tree.pen * (1 + BREATH * Math.sin(BREATH_SPEED * time + phases[index]));

    // The trunk, rising from the ground to the blossom.
    ctx.strokeStyle = 'rgba(120, 140, 146, 0.35)';
    ctx.lineWidth = 2 + radius * 0.03;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy + radius * 0.9);
    ctx.lineTo(cx, size.height * 1.01);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tree.turn * time + phases[index]);

    // The two circles that make the curve: the large one, and the small one rolling inside it.
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(SILVER, 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, tree.outer * scale, 0, TAU);
    ctx.stroke();
    const t = RING_SPEED * time + phases[index];
    const gap = tree.outer - tree.rolling;
    const rx = gap * Math.cos(t) * scale;
    const ry = gap * Math.sin(t) * scale;
    ctx.beginPath();
    ctx.arc(rx, ry, tree.rolling * scale, 0, TAU);
    ctx.stroke();

    // The blossom: the curve twice, teal under silver, the pen a little nearer the centre in the silver.
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgba(TEAL, 0.7);
    Gallery.strokeHypotrochoid(ctx, { outer: tree.outer, rolling: tree.rolling, pen: pen }, scale, SAMPLES, turns);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = rgba(SILVER, 0.85);
    Gallery.strokeHypotrochoid(ctx, { outer: tree.outer, rolling: tree.rolling, pen: pen * 0.86 }, scale, SAMPLES, turns);

    // The pen itself, a small bright point on the rolling circle's spoke.
    const p = Gallery.hypotrochoidPoint(tree.outer, tree.rolling, pen, t);
    ctx.fillStyle = rgba(SILVER, 0.95);
    ctx.beginPath();
    ctx.arc(p.x * scale, p.y * scale, 2.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);

    // The orchard floor.
    ctx.strokeStyle = 'rgba(120, 140, 146, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, size.height * 0.96);
    ctx.lineTo(size.width, size.height * 0.96);
    ctx.stroke();

    // The trees farthest away first, so nearer ones draw over them.
    const order = TREES.map(function (tree, i) {
      return i;
    }).sort(function (a, b) {
      return TREES[a].radius - TREES[b].radius;
    });
    for (const i of order) drawTree(ctx, size, TREES[i], i, time);

    // Petals drifting down.
    ctx.fillStyle = rgba(SILVER, 0.45);
    for (const q of petals) {
      q.y += q.fall * dt;
      if (q.y > size.height + 4) q.y = -4;
      const x = q.x + Math.sin(time * 0.35 + q.sway) * 9;
      ctx.beginPath();
      ctx.arc(x, q.y, q.size, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
