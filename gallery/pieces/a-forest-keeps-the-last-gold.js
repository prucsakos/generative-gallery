// A Forest Keeps the Last Gold: a forest at dusk, drawn as layers of recursive
// branching trees. Each tree is grown from its own seed. Trees far away are
// smaller and fainter, and the nearest are largest. Every branch sways slowly
// on its own phase, more at the tips. The sky darkens to muted green above a
// low gold glow, and the tips of the branches catch that light.
(function () {
  'use strict';

  const DEFAULT_SEED = 3030;
  const TREE_COUNT = 9;
  const LAYERS = 3; // depth layers: 0 is nearest, LAYERS - 1 is furthest
  const MAX_DEPTH = 5;
  const SKY_TOP = '#1d2620';
  const SKY_HORIZON = '#4a4a2c';
  const GLOW = [201, 165, 74];
  const BRANCH = [92, 110, 80];
  const TIP = [201, 165, 74];
  const SWAY_SPEED = 0.16; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.01; // per depth level, so tips move furthest

  // Add ?seed=<number> to the URL for a different forest.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  // Each tree: where it stands, how large, its layer, and its branches in
  // local coordinates. Filled by setup, once the window's size is known.
  let trees = [];

  // Plants the trees in layers, from the far horizon to the near ground.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    trees = [];
    for (let i = 0; i < TREE_COUNT; i++) {
      const layer = i % LAYERS;
      const scale = 1 - layer * 0.28;
      const short = Math.min(size.width, size.height);
      const trunk = short * 0.12 * scale;
      trees.push({
        x: (i + rng.range(0.1, 0.9)) / TREE_COUNT * size.width,
        y: size.height * (0.66 + layer * 0.1),
        layer: layer,
        nodes: Gallery.growBranchTree(rng, {
          maxDepth: MAX_DEPTH,
          trunkLength: trunk,
          trunkWidth: trunk * 0.1,
          widthRatio: 0.66,
          lengthMin: 0.68,
          lengthMax: 0.78,
          spreadMin: 0.3,
          spreadMax: 0.5,
          threeWayChance: 0.35,
        }),
        ends: null,
        angles: null,
      });
    }
    for (const tree of trees) {
      tree.ends = new Float64Array(tree.nodes.length * 2);
      tree.angles = new Float64Array(tree.nodes.length);
    }
    // Nearer trees drawn last, so they cover the far ones.
    trees.sort(function (a, b) {
      return b.layer - a.layer;
    });
  }

  // Works out where each branch ends this frame, sway included.
  function placeTree(tree, time) {
    for (let i = 0; i < tree.nodes.length; i++) {
      const node = tree.nodes[i];
      const startX = node.parent < 0 ? tree.x : tree.ends[node.parent * 2];
      const startY = node.parent < 0 ? tree.y : tree.ends[node.parent * 2 + 1];
      const parentAngle = node.parent < 0 ? -Math.PI / 2 : tree.angles[node.parent];
      const sway = SWAY_AMOUNT * node.depth * Math.sin(SWAY_SPEED * time + node.phase);
      const angle = parentAngle + node.angle + sway;

      tree.angles[i] = angle;
      tree.ends[i * 2] = startX + Math.cos(angle) * node.length;
      tree.ends[i * 2 + 1] = startY + Math.sin(angle) * node.length;
    }
  }

  // How opaque a layer's branches are: near trees are solid, far ones fade
  // into the dusk.
  function alphaFor(layer) {
    return 1 - layer * 0.3;
  }

  function drawSky(ctx, size) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_HORIZON);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    const sun = ctx.createRadialGradient(
      size.width * 0.5, size.height * 0.7, 0,
      size.width * 0.5, size.height * 0.7, size.height * 0.5
    );
    sun.addColorStop(0, 'rgba(' + GLOW.join(', ') + ', 0.55)');
    sun.addColorStop(1, 'rgba(' + GLOW.join(', ') + ', 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  function draw(ctx, size, dt, time) {
    drawSky(ctx, size);

    ctx.lineCap = 'round';
    for (const tree of trees) {
      placeTree(tree, time);
      const alpha = alphaFor(tree.layer);
      const branchColour = 'rgba(' + BRANCH.join(', ') + ', ' + alpha + ')';
      ctx.strokeStyle = branchColour;

      for (let i = 0; i < tree.nodes.length; i++) {
        const node = tree.nodes[i];
        const startX = node.parent < 0 ? tree.x : tree.ends[node.parent * 2];
        const startY = node.parent < 0 ? tree.y : tree.ends[node.parent * 2 + 1];
        ctx.lineWidth = node.width;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(tree.ends[i * 2], tree.ends[i * 2 + 1]);
        ctx.stroke();
      }

      // Gold at the tips, where the last light reaches the branches.
      ctx.fillStyle = 'rgba(' + TIP.join(', ') + ', ' + alpha * 0.9 + ')';
      for (let i = 0; i < tree.nodes.length; i++) {
        if (!tree.nodes[i].tip) continue;
        ctx.beginPath();
        ctx.arc(tree.ends[i * 2], tree.ends[i * 2 + 1], 1.6 + 1.2 * (1 - tree.layer / LAYERS), 0, Math.PI * 2);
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
