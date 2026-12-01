// The Last Violet Light Bends the Bare Tree Before the Storm: recursive fractal branching, read as a storm
// gathering, in a sunset gradient from violet to orange. A bare tree grows from the ground on the left
// of the window: a trunk divides into two or three branches, each of those divides again, each division
// shorter and finer, until nine generations of twigs fill the sky. The branches grow out generation by
// generation. Behind them the sky runs from deep violet above, through plum and rose, to burning orange at
// the horizon, and dark clouds drift in over it, thickening as the minutes pass. The wind rises with them:
// the twigs, which sway most, lean further and further with each gust. When the storm has closed in,
// the piece fades and a bare tree grows again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3141;
  const SKY = [
    [0, '#1d0f3d'],
    [0.35, '#4a2278'],
    [0.62, '#a23a82'],
    [0.82, '#e8683f'],
    [1, '#ffa94d'],
  ];
  const TREE = '#10061a';
  const GLOW = 'rgba(255, 190, 110, 0.55)';
  const MAX_DEPTH = 9;
  const GROW_PER_GENERATION = 3.2; // seconds between one generation starting to grow and the next
  const GROW_TIME = 5; // seconds a branch takes to reach full length
  const STORM_TIME = 150; // seconds the clouds and wind take to build to their fullest
  const END_TIME = 190; // seconds before the fade and a new tree
  const CLOUDS = 16;

  // Add ?seed=<number> to the URL for a different tree.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const nodes = Gallery.growBranchTree(random, {
    maxDepth: MAX_DEPTH,
    threeWayChance: 0.14,
    spreadMin: 0.34,
    spreadMax: 0.62,
    lengthMin: 0.66,
    lengthMax: 0.78,
    trunkLength: 1,
    trunkWidth: 1,
    widthRatio: 0.68,
  });
  const clouds = [];
  for (let i = 0; i < CLOUDS; i++) {
    clouds.push({
      x: random.next(),
      y: random.range(0.04, 0.5),
      r: random.range(0.16, 0.34),
      speed: random.range(0.002, 0.006),
      stretch: random.range(1.6, 2.6),
      dark: random.range(0.6, 1),
      late: random.range(0, 0.55), // how far into the storm the cloud arrives
    });
  }

  let layout = [];
  let rootX = 0;
  let rootY = 0;
  let sky = null;
  let skySize = '';

  function setup(ctx, size) {
    const short = Math.min(size.width, size.height);
    const trunk = short * 0.27;
    const trunkWidth = short * 0.032;
    rootX = size.width * 0.34;
    rootY = size.height * 0.9;
    layout = new Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const parent = n.parent >= 0 ? layout[n.parent] : null;
      layout[i] = {
        parent: n.parent,
        heading: (parent ? parent.heading : -Math.PI / 2) + n.angle - (parent ? 0 : 0.06),
        length: n.length * trunk,
        width: Math.max(0.7, n.width * trunkWidth),
        depth: n.depth,
        phase: n.phase,
        startX: 0,
        startY: 0,
        endX: 0,
        endY: 0,
      };
    }
    sky = null;
  }

  function ease(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }

  function drawSky(ctx, size, storm) {
    const key = size.width + 'x' + size.height;
    if (!sky || skySize !== key) {
      sky = ctx.createLinearGradient(0, 0, 0, size.height);
      for (const stop of SKY) sky.addColorStop(stop[0], stop[1]);
      skySize = key;
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    // The low sun's glow, fading as the storm closes over it.
    const glow = ctx.createRadialGradient(
      size.width * 0.62, size.height * 0.92, 0,
      size.width * 0.62, size.height * 0.92, size.width * 0.5
    );
    glow.addColorStop(0, 'rgba(255, 190, 100, ' + (0.55 * (1 - 0.6 * storm)).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // Dark clouds, soft ellipses that drift to the left and thicken with the storm.
  function drawClouds(ctx, size, time, storm) {
    for (const c of clouds) {
      const arrive = ease((storm - c.late) / 0.35);
      if (arrive <= 0) continue;
      const x = (((c.x - time * c.speed) % 1.4) + 1.4) % 1.4 - 0.2;
      const cx = x * size.width;
      const cy = c.y * size.height;
      const rx = c.r * size.width * c.stretch * 0.5;
      const ry = c.r * size.height * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      const a = 0.62 * arrive * c.dark;
      g.addColorStop(0, 'rgba(22, 8, 40, ' + a.toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(34, 12, 56, ' + (a * 0.5).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(40, 14, 64, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTree(ctx, size, time, storm) {
    const wind = 0.5 + 1.5 * storm;
    const gust = Math.sin(time * 0.31) * 0.6 + Math.sin(time * 0.77 + 1.3) * 0.4; // slow, uneven
    // Place every branch: it starts where its parent ends, and leans with the wind.
    const byDepth = [];
    for (let d = 0; d <= MAX_DEPTH; d++) byDepth.push([]);
    for (let i = 0; i < layout.length; i++) {
      const b = layout[i];
      const p = b.parent >= 0 ? layout[b.parent] : null;
      b.startX = p ? p.endX : rootX;
      b.startY = p ? p.endY : rootY;
      const grown = ease((time - b.depth * GROW_PER_GENERATION) / GROW_TIME);
      const sway = (gust * 0.012 + Math.sin(time * 0.35 + b.phase) * 0.008) * wind * (b.depth + 1) * 0.55;
      const angle = b.heading + sway;
      const len = b.length * grown;
      b.endX = b.startX + Math.cos(angle) * len;
      b.endY = b.startY + Math.sin(angle) * len;
      // The next generation starts from the real end of this branch, not its full length.
      if (grown > 0) byDepth[b.depth].push(b);
    }

    ctx.lineCap = 'round';
    ctx.strokeStyle = TREE;
    for (let d = 0; d <= MAX_DEPTH; d++) {
      const list = byDepth[d];
      if (!list.length) continue;
      ctx.lineWidth = list[0].width;
      ctx.beginPath();
      for (const b of list) {
        ctx.moveTo(b.startX, b.startY);
        ctx.lineTo(b.endX, b.endY);
      }
      ctx.stroke();
    }

    // A faint warm rim on the finest twigs, where the last light still touches them.
    const rim = 0.55 * (1 - 0.7 * storm);
    ctx.strokeStyle = GLOW;
    ctx.globalAlpha = rim;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const b of byDepth[MAX_DEPTH]) {
      ctx.moveTo(b.startX, b.startY);
      ctx.lineTo(b.endX, b.endY);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // The ground: a low dark ridge in front of the horizon.
  function drawGround(ctx, size) {
    ctx.fillStyle = '#0a0412';
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    const base = size.height * 0.9;
    for (let x = 0; x <= size.width; x += 8) {
      const u = x / size.width;
      const y = base + Math.sin(u * 5.3 + 0.8) * size.height * 0.012 + Math.sin(u * 13) * size.height * 0.004;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    const storm = ease(time / STORM_TIME);
    drawSky(ctx, size, storm);
    drawClouds(ctx, size, time, storm);
    drawTree(ctx, size, time, storm);
    drawGround(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: END_TIME,
    setup: setup,
    draw: draw,
  });
})();
