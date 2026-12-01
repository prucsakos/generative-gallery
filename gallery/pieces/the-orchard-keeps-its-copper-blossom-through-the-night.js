// The Orchard Keeps Its Copper Blossom Through the Night: recursive fractal branching,
// read as an orchard in bloom at night, in burgundy and plum with brushed copper.
// Each tree is grown by a rule that divides a trunk into branches, and each branch
// into smaller ones, again and again. Two rows of trees stand across the window,
// the far row smaller and fainter. Every branch sways slowly on its own rhythm, so
// the tips move most, and the tips carry blossom: small copper and rose points
// that glow and fade. The sky is plum, deepening to burgundy at the ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 4747;
  const SKY_TOP = '#241034';
  const SKY_BOTTOM = '#4a1228';
  const GROUND = '#2a0a1a';
  const BRANCH_FAR = [150, 92, 76];
  const BRANCH_NEAR = [196, 124, 76];
  const BLOSSOM = ['#e8a47a', '#f0bfa0', '#d98a9a', '#e6b28a'];
  const TREES_PER_ROW = 4;
  const ROWS = 2;
  const MAX_DEPTH = 6;
  const SWAY_SPEED = 0.2; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.014; // per depth level, so the tips move furthest
  const TRUNK_FRACTION = 0.19; // the nearer trunk's length, as a fraction of the shorter side
  const BLOSSOM_SIZE = 2.6; // pixels, the nearer blossom's radius

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let trees = [];
  let short = 1;

  // Plants the orchard: a far row, then a nearer row, each tree grown from its own seed.
  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    const rng = Gallery.createRandom(seed);
    trees = [];
    for (let row = 0; row < ROWS; row++) {
      const depth = row / (ROWS - 1); // 0 for the far row, 1 for the near row
      const scale = 0.6 + 0.4 * depth;
      for (let i = 0; i < TREES_PER_ROW; i++) {
        const nodes = Gallery.growBranchTree(rng, {
          maxDepth: MAX_DEPTH,
          threeWayChance: 0.2,
          spreadMin: 0.34,
          spreadMax: 0.6,
          lengthMin: 0.62,
          lengthMax: 0.78,
          trunkLength: 1,
          trunkWidth: 1,
          widthRatio: 0.66,
        });
        trees.push({
          nodes: nodes,
          depth: depth,
          x: ((i + 0.5 + (row === 0 ? 0.5 : 0) + rng.range(-0.18, 0.18)) / (TREES_PER_ROW + 0.5)) * size.width,
          y: size.height * (0.8 + 0.14 * depth),
          trunk: short * TRUNK_FRACTION * scale,
          width: (1.4 + 3 * depth) * 1,
          ends: new Float32Array(nodes.length * 2),
          starts: new Float32Array(nodes.length * 2),
          headings: new Float32Array(nodes.length),
        });
      }
    }
  }

  // Places every branch of a tree at a time: each starts where its parent ends, and
  // turns with its parent, plus a slow sway of its own that grows with depth.
  function placeTree(tree, time) {
    const nodes = tree.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      let sx;
      let sy;
      let heading;
      if (n.parent < 0) {
        sx = tree.x;
        sy = tree.y;
        heading = -Math.PI / 2 + n.angle;
      } else {
        sx = tree.ends[n.parent * 2];
        sy = tree.ends[n.parent * 2 + 1];
        heading = tree.headings[n.parent] + n.angle;
      }
      heading += Math.sin(time * SWAY_SPEED + n.phase) * SWAY_AMOUNT * n.depth;
      const length = n.length * tree.trunk;
      tree.starts[i * 2] = sx;
      tree.starts[i * 2 + 1] = sy;
      tree.headings[i] = heading;
      tree.ends[i * 2] = sx + Math.cos(heading) * length;
      tree.ends[i * 2 + 1] = sy + Math.sin(heading) * length;
    }
  }

  function drawTree(ctx, tree, time) {
    const nodes = tree.nodes;
    const r = BRANCH_FAR[0] + (BRANCH_NEAR[0] - BRANCH_FAR[0]) * tree.depth;
    const g = BRANCH_FAR[1] + (BRANCH_NEAR[1] - BRANCH_FAR[1]) * tree.depth;
    const b = BRANCH_FAR[2] + (BRANCH_NEAR[2] - BRANCH_FAR[2]) * tree.depth;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(' + Math.round(r) + ', ' + Math.round(g) + ', ' + Math.round(b) + ', ' + (0.55 + 0.4 * tree.depth) + ')';
    for (let i = 0; i < nodes.length; i++) {
      ctx.lineWidth = Math.max(0.5, tree.width * nodes[i].width);
      ctx.beginPath();
      ctx.moveTo(tree.starts[i * 2], tree.starts[i * 2 + 1]);
      ctx.lineTo(tree.ends[i * 2], tree.ends[i * 2 + 1]);
      ctx.stroke();
    }

    // Blossom at the tips: a faint halo and a bright point, each glowing on its own phase.
    for (let i = 0; i < nodes.length; i++) {
      if (!nodes[i].tip) continue;
      const glow = 0.55 + 0.45 * Math.sin(time * 0.5 + nodes[i].phase);
      const x = tree.ends[i * 2];
      const y = tree.ends[i * 2 + 1];
      const radius = BLOSSOM_SIZE * (0.7 + 0.5 * tree.depth);
      ctx.fillStyle = BLOSSOM[Math.floor(nodes[i].phase * 3) % BLOSSOM.length];
      ctx.globalAlpha = 0.16 * glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5 + 0.45 * glow;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
    // The ground: a dark band across the bottom of the window.
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, size.height * 0.9, size.width, size.height * 0.1);

    for (const tree of trees) {
      placeTree(tree, time);
      drawTree(ctx, tree, time);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
