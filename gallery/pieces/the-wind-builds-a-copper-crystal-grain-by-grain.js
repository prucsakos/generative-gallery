// The Wind Builds a Copper Crystal Grain by Grain: diffusion-limited aggregation,
// where wandering particles stick to a cluster and grow a branching crystal. A
// single seed sits at the centre. Particles wander in from outside on a steady
// wind, step by random step, and the first time one touches the cluster it sticks
// there. Branches catch more wanderers than the hollows between them, so the
// cluster grows into a spreading crystal, leaning into the wind like a dune. Each
// grain is coloured by when it stuck: burgundy at the heart, through plum, to
// brushed copper at the newest tips. When the crystal reaches the window's edge
// the sand is cleared and a new seed is set.
(function () {
  'use strict';

  const DEFAULT_SEED = 1881;
  const SAMPLE_BUDGET = 36000; // grid cells, shared across the window's shape
  const WALKERS = 600; // wanderers in the air at once
  const STEPS_PER_FRAME = 10; // random-walk steps each wanderer takes per frame
  const WIND = 0.16; // extra chance, per step, of moving downwind rather than upwind
  const SPAWN_MARGIN = 6; // cells outside the cluster where wanderers appear
  const KILL_MARGIN = 40; // cells beyond which a wanderer is given up and respawned
  const GROUND_CENTRE = '#3a0f2e'; // plum
  const GROUND_EDGE = '#240812'; // burgundy
  const PALETTE = ['#6a1230', '#8a2a5a', '#a8506e', '#c47c4c', '#e8a272'];
  const PALETTE_SPAN = 9000; // grains it takes to run through the whole palette

  // Add ?seed=<number> to the URL for a different crystal.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let cells = null; // 0 for empty, otherwise the order in which the grain stuck
  let count = 0;
  let maxR2 = 0;
  let walkers = [];
  let full = false; // true once the crystal has reached the edge; the loop then restarts the piece
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null; // colour of a grain, by how late it stuck

  function startCrystal() {
    cells.fill(0);
    full = false;
    count = 1;
    const cx = Math.floor(w * 0.5);
    const cy = Math.floor(h * 0.5);
    cells[cy * w + cx] = 1;
    maxR2 = 0;
    for (const walker of walkers) spawn(walker);
  }

  // Puts a wanderer on a ring just outside the cluster.
  function spawn(walker) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(Math.sqrt(maxR2) + SPAWN_MARGIN, Math.min(w, h) / 2 - 2);
    const angle = random.range(0, Math.PI * 2);
    walker.x = Math.max(1, Math.min(w - 2, Math.round(cx + Math.cos(angle) * radius)));
    walker.y = Math.max(1, Math.min(h - 2, Math.round(cy + Math.sin(angle) * radius)));
  }

  // True when any of the eight neighbours of (x, y) is part of the cluster.
  function touchesCluster(x, y) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx !== 0 || dy !== 0) && cells[(y + dy) * w + (x + dx)] !== 0) return true;
      }
    }
    return false;
  }

  function setup(ctx, size) {
    const aspect = size.width / size.height;
    w = Math.max(20, Math.round(Math.sqrt(SAMPLE_BUDGET * aspect)));
    h = Math.max(20, Math.round(SAMPLE_BUDGET / w));
    cells = new Int32Array(w * h);
    walkers = [];
    for (let i = 0; i < WALKERS; i++) walkers.push({ x: 0, y: 0 });

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    lut = [];
    for (let i = 0; i <= 255; i++) {
      lut.push(Gallery.paletteAt(PALETTE, i / 255).match(/\d+/g).map(Number));
    }
    startCrystal();
  }

  // One round of wandering: every wanderer takes several steps, sticking the
  // first time it touches the cluster.
  function wander() {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const killR2 = Math.pow(Math.sqrt(maxR2) + KILL_MARGIN, 2);
    let reachedEdge = false;

    for (const walker of walkers) {
      for (let s = 0; s < STEPS_PER_FRAME; s++) {
        // Left, right, up or down at random, with the wind favouring right.
        const r = random.next();
        if (r < 0.25 + WIND / 2) walker.x += 1;
        else if (r < 0.5) walker.x -= 1;
        else if (r < 0.75) walker.y += 1;
        else walker.y -= 1;

        const dx = walker.x - cx;
        const dy = walker.y - cy;
        if (walker.x < 2 || walker.x > w - 3 || walker.y < 2 || walker.y > h - 3 || dx * dx + dy * dy > killR2) {
          spawn(walker);
          continue;
        }
        if (cells[walker.y * w + walker.x] === 0 && touchesCluster(walker.x, walker.y)) {
          count++;
          cells[walker.y * w + walker.x] = count;
          const d2 = dx * dx + dy * dy;
          if (d2 > maxR2) maxR2 = d2;
          if (walker.x < 6 || walker.x > w - 7 || walker.y < 6 || walker.y > h - 7) reachedEdge = true;
          spawn(walker);
          break;
        }
      }
    }
    if (reachedEdge) full = true;
  }

  function draw(ctx, size, dt, time) {
    if (!full) wander();

    // The ground behind the crystal: plum at the centre, burgundy at the edges.
    const radius = Math.hypot(size.width, size.height) / 2;
    const ground = ctx.createRadialGradient(size.width / 2, size.height / 2, 0, size.width / 2, size.height / 2, radius);
    ground.addColorStop(0, GROUND_CENTRE);
    ground.addColorStop(1, GROUND_EDGE);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, size.width, size.height);

    // The crystal: each grain coloured by when it stuck.
    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const order = cells[i];
      if (order === 0) {
        data[i * 4 + 3] = 0;
        continue;
      }
      const c = lut[Math.min(255, Math.floor((order / PALETTE_SPAN) * 255))];
      data[i * 4] = c[0];
      data[i * 4 + 1] = c[1];
      data[i * 4 + 2] = c[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    setup: setup,
    draw: draw,
  });
})();
