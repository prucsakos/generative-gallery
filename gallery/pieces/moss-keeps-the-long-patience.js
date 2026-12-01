// Moss Keeps the Long Patience: a branching tree grown by recursion, with
// pastel lichen at the tips and moss at its foot. Each branch sways a
// little on its own phase, so the crown moves more than the trunk.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 811;
  const BACKGROUND = '#f1efe8';
  const STEM = '#a7ae9c';
  const TRUNK = '#8f9685';
  const MOSS = '#cfe0c0';
  const ROOT_ANGLE = -Math.PI / 2; // straight up
  const MAX_DEPTH = 8;
  const SWAY_SPEED = 0.2; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.012; // per depth level, so tips move furthest
  const LICHEN = Gallery.palettes.pastel;

  // Add ?seed=<number> to the URL for a different tree.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  // The tree is stored as a flat list. A node's parent always comes before it,
  // so one forward pass computes every position.
  let nodes = [];
  let angles = new Float64Array(0);
  let ends = new Float64Array(0); // x, y pairs
  let base = { x: 0, y: 0, trunk: 0, trunkWidth: 0 };

  // Grows a branch and, unless it is at the maximum depth, its children.
  function grow(rng, parent, depth, angle, length, width) {
    const index = nodes.length;
    const leaf = depth === MAX_DEPTH;
    nodes.push({
      parent: parent,
      depth: depth,
      angle: angle,
      length: length,
      width: width,
      phase: rng.range(0, TAU),
      color: leaf ? rng.pick(LICHEN) : STEM,
      leaf: leaf,
    });
    if (leaf) {
      return;
    }

    const count = rng.next() < 0.35 ? 3 : 2;
    const spread = rng.range(0.35, 0.55);
    for (let k = 0; k < count; k++) {
      const offset = (k - (count - 1) / 2) * spread;
      grow(
        rng,
        index,
        depth + 1,
        offset + rng.range(-0.1, 0.1),
        length * rng.range(0.7, 0.8),
        width * 0.72
      );
    }
  }

  // Rebuilds the tree for the current window size. The seed is recreated
  // here, so the same seed gives the same shape at every size.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const trunk = Math.min(size.width, size.height) * 0.22;
    const trunkWidth = Math.min(size.width, size.height) * 0.018;

    nodes = [];
    grow(rng, -1, 0, 0, trunk, trunkWidth);
    angles = new Float64Array(nodes.length);
    ends = new Float64Array(nodes.length * 2);

    base = {
      x: size.width / 2,
      y: size.height * 0.94,
      trunk: trunk,
      trunkWidth: trunkWidth,
    };
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    // Moss at the foot of the trunk.
    ctx.fillStyle = MOSS;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + 4, base.trunk * 0.6, base.trunk * 0.1, 0, 0, TAU);
    ctx.fill();

    ctx.lineCap = 'round';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];

      const startX = node.parent < 0 ? base.x : ends[node.parent * 2];
      const startY = node.parent < 0 ? base.y : ends[node.parent * 2 + 1];
      const parentAngle = node.parent < 0 ? ROOT_ANGLE : angles[node.parent];
      const sway = SWAY_AMOUNT * node.depth * Math.sin(SWAY_SPEED * time + node.phase);
      const angle = parentAngle + node.angle + sway;
      const endX = startX + Math.cos(angle) * node.length;
      const endY = startY + Math.sin(angle) * node.length;

      angles[i] = angle;
      ends[i * 2] = endX;
      ends[i * 2 + 1] = endY;

      ctx.strokeStyle = node.parent < 0 ? TRUNK : node.color;
      ctx.lineWidth = node.width;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      if (node.leaf) {
        // Lichen: a small pastel blot where the branch ends.
        ctx.fillStyle = node.color;
        ctx.beginPath();
        ctx.arc(endX, endY, node.width * 1.8 + 2.5, 0, TAU);
        ctx.fill();
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
