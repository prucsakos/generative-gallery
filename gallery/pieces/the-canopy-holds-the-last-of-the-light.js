// The Canopy Holds the Last of the Light: a recursive branching tree, seen from
// below, as a canopy of dusk. A trunk rises from the bottom centre and divides
// again and again, each division shorter and finer, until the tips spread
// across the sky. Each branch sways slowly on its own phase, so the tips move
// most. The sky darkens from plum above to warm ochre near the ground, and the
// tips catch the last gold light.
(function () {
  'use strict';

  const DEFAULT_SEED = 5858;
  const SKY_TOP = '#2a1f1a';
  const SKY_MIDDLE = '#5c3a2a';
  const SKY_HORIZON = '#b5793f';
  const BRANCH = '#3b2a20';
  const TIP = '#f0a35a';
  const TIP_HALO = '#e0a46b';
  const MAX_DEPTH = 7;
  const SWAY_SPEED = 0.18; // radians per second of the wind's phase
  const SWAY_AMOUNT = 0.012; // per depth level, so the tips move furthest
  const TRUNK_FRACTION = 0.26; // the trunk's length as a fraction of the shorter side
  const TRUNK_WIDTH_FRACTION = 0.018; // the trunk's width as a fraction of the shorter side

  // Add ?seed=<number> to the URL for a different canopy.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The branches, with each one's start and end filled by setup.
  const nodes = Gallery.growBranchTree(random, {
    maxDepth: MAX_DEPTH,
    threeWayChance: 0.22,
    spreadMin: 0.32,
    spreadMax: 0.58,
    lengthMin: 0.55,
    lengthMax: 0.7,
    trunkLength: 1,
    trunkWidth: 1,
    widthRatio: 0.7,
  });

  let layout = [];
  let rootX = 0;
  let rootY = 0;

  // Places the tree from the bottom centre, once the window's size is known.
  function setup(ctx, size) {
    const short = Math.min(size.width, size.height);
    const trunk = short * TRUNK_FRACTION;
    const trunkWidth = short * TRUNK_WIDTH_FRACTION;
    rootX = size.width / 2;
    rootY = size.height * 0.98;

    // Each branch starts where its parent ends, and turns with its parent.
    layout = new Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const parent = n.parent >= 0 ? layout[n.parent] : null;
      const startX = parent ? parent.endX : rootX;
      const startY = parent ? parent.endY : rootY;
      const heading = parent ? parent.heading + n.angle : -Math.PI / 2 + n.angle;
      // growBranchTree gives each branch's length and width already scaled
      // against the trunk, so both are multiplied by the trunk's size once.
      const length = n.length * trunk;
      const width = n.width * trunkWidth;
      layout[i] = {
        startX: startX,
        startY: startY,
        heading: heading,
        length: length,
        width: width,
        endX: startX + Math.cos(heading) * length,
        endY: startY + Math.sin(heading) * length,
        depth: n.depth,
        phase: n.phase,
        tip: n.tip,
      };
    }
  }

  function drawSky(ctx, size) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(0.6, SKY_MIDDLE);
    sky.addColorStop(1, SKY_HORIZON);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // The branches, drawn from the trunk outward, swaying on their own phases.
  function drawBranches(ctx, time) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = BRANCH;
    for (let i = 0; i < layout.length; i++) {
      const b = layout[i];
      const sway = Math.sin(time * SWAY_SPEED + b.phase) * SWAY_AMOUNT * b.depth;
      const angle = b.heading + sway;
      const endX = b.startX + Math.cos(angle) * b.length;
      const endY = b.startY + Math.sin(angle) * b.length;
      ctx.lineWidth = Math.max(0.6, b.width);
      ctx.beginPath();
      ctx.moveTo(b.startX, b.startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
  }

  // The tips catch the last light, each glowing softly and pulsing a little.
  function drawTips(ctx, time) {
    for (let i = 0; i < layout.length; i++) {
      const b = layout[i];
      if (!b.tip) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.4 + b.phase);
      const sway = Math.sin(time * SWAY_SPEED + b.phase) * SWAY_AMOUNT * b.depth;
      const angle = b.heading + sway;
      const x = b.startX + Math.cos(angle) * b.length;
      const y = b.startY + Math.sin(angle) * b.length;
      ctx.globalAlpha = 0.3 + 0.4 * pulse;
      ctx.fillStyle = TIP_HALO;
      ctx.beginPath();
      ctx.arc(x, y, 4 + 2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = TIP;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    drawSky(ctx, size);
    drawBranches(ctx, time);
    drawTips(ctx, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
