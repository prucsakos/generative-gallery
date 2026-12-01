// A Tree of Stars on Old Parchment: recursive branching, drawn as a chart.
// Each branch splits into two or three smaller branches until the tree is
// seven levels deep. Each tip is a star, and some tips are joined by dashed
// lines, as a cartographer would join stars into constellations. The
// branches sway slowly, and faint dashed rings mark the celestial sphere.
(function () {
  'use strict';

  const DEFAULT_SEED = 7474;
  const PARCHMENT = '#efe4cc';
  const INK = '#4a3426';
  const OCHRE = '#b8863b';
  const RUST = '#9a4a2e';
  const SAND = '#d9c49a';
  const MAX_DEPTH = 7;
  const TRUNK_FRACTION = 0.2; // trunk length as a fraction of the shorter side
  const LENGTH_RATIO_MIN = 0.7;
  const LENGTH_RATIO_MAX = 0.8;
  const WIDTH_RATIO = 0.7; // each level's stroke is this fraction of the one below
  const SWAY_SPEED = 0.18; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.012; // per depth level, so tips move furthest
  const CONSTELLATION_EVERY = 9; // join every Nth pair of tips with a dashed line
  const BASE_Y = 0.95; // the trunk's foot, as a fraction of the window height
  const RING_RADII = [0.22, 0.38, 0.54]; // as fractions of the window height

  // Add ?seed=<number> to the URL for a different tree.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  // The tree is a flat list, with each node's parent before it. Positions are
  // computed each frame from the angles, so the sway can move them.
  let nodes = [];
  let angles = new Float64Array(0);
  let ends = new Float64Array(0);
  let tips = []; // node indices of the branch tips, in order
  let base = { x: 0, y: 0, trunk: 0, trunkWidth: 0 };
  let rings = [];

  // Rebuilds the tree for the window's size. The seed is recreated here, so
  // the same seed gives the same tree at every size.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const short = Math.min(size.width, size.height);
    const trunk = short * TRUNK_FRACTION;

    nodes = Gallery.growBranchTree(rng, {
      maxDepth: MAX_DEPTH,
      trunkLength: trunk,
      trunkWidth: short * 0.02,
      widthRatio: WIDTH_RATIO,
      lengthMin: LENGTH_RATIO_MIN,
      lengthMax: LENGTH_RATIO_MAX,
      spreadMin: 0.35,
      spreadMax: 0.55,
      threeWayChance: 0.4,
    });
    tips = [];
    nodes.forEach(function (node, index) {
      if (node.tip) tips.push(index);
    });
    angles = new Float64Array(nodes.length);
    ends = new Float64Array(nodes.length * 2);

    base = {
      x: size.width / 2,
      y: size.height * BASE_Y,
      trunk: trunk,
      trunkWidth: short * 0.02,
    };
    rings = RING_RADII.map(function (f) {
      return f * size.height;
    });
  }

  // Works out where each node ends this frame, sway included.
  function placeNodes(time) {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const startX = node.parent < 0 ? base.x : ends[node.parent * 2];
      const startY = node.parent < 0 ? base.y : ends[node.parent * 2 + 1];
      const parentAngle = node.parent < 0 ? -Math.PI / 2 : angles[node.parent];
      const sway = SWAY_AMOUNT * node.depth * Math.sin(SWAY_SPEED * time + node.phase);
      const angle = parentAngle + node.angle + sway;

      angles[i] = angle;
      ends[i * 2] = startX + Math.cos(angle) * node.length;
      ends[i * 2 + 1] = startY + Math.sin(angle) * node.length;
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, PARCHMENT);

    // Dashed rings for the celestial sphere, drawn behind the tree.
    ctx.strokeStyle = SAND;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 6]);
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(base.x, base.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    placeNodes(time);

    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const startX = node.parent < 0 ? base.x : ends[node.parent * 2];
      const startY = node.parent < 0 ? base.y : ends[node.parent * 2 + 1];
      ctx.lineWidth = node.width;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(ends[i * 2], ends[i * 2 + 1]);
      ctx.stroke();
    }

    // Dashed constellation lines between some tips.
    ctx.strokeStyle = RUST;
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([3, 4]);
    for (let k = 0; k + 1 < tips.length; k += CONSTELLATION_EVERY) {
      const a = tips[k];
      const b = tips[k + 1];
      ctx.beginPath();
      ctx.moveTo(ends[a * 2], ends[a * 2 + 1]);
      ctx.lineTo(ends[b * 2], ends[b * 2 + 1]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // A star at each tip, with a faint halo.
    for (let k = 0; k < tips.length; k++) {
      const i = tips[k];
      const x = ends[i * 2];
      const y = ends[i * 2 + 1];
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = OCHRE;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = k % 11 === 0 ? RUST : OCHRE;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // The trunk's foot, a small compass mark.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(base.x - base.trunk * 0.3, base.y);
    ctx.lineTo(base.x + base.trunk * 0.3, base.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
