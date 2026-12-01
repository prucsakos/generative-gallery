// Pale Curtains of Light Grow Down from the Sky: diffusion-limited aggregation, where
// wandering particles stick and grow a branching crystal, read as the northern
// lights, in pastel on a pale ground. The whole top edge of the window is the seed.
// Particles wander up from below, step by random step, and the first time one
// touches the cluster it sticks. The branches that reach furthest catch the most,
// so the cluster hangs down from the sky in ragged, branching curtains. Each grain
// is coloured by how far down it hangs, through soft green, blue, violet and rose.
// When the curtains have hung a long way the sky is cleared and a new one begins.
(function () {
  'use strict';

  const DEFAULT_SEED = 6226;
  const SAMPLE_BUDGET = 32000; // grid cells, shared across the window's shape
  const WALKERS = 500; // wanderers in the air at once
  const STEPS_PER_FRAME = 8; // random-walk steps each wanderer takes per frame
  const UPWARD = 0.1; // extra chance, per step, of moving up rather than down
  const SPAWN_MARGIN = 5; // cells below the cluster where wanderers appear
  const KILL_MARGIN = 26; // cells below the cluster beyond which a wanderer is given up
  const RESET_DEPTH = 0.78; // the sky is cleared once a curtain reaches this share of the height
  const PALE_TOP = '#f7f5f0';
  const PALE_BOTTOM = '#ece9e2';
  const PALETTE = ['#9fd6bd', '#a9cfe8', '#bfb2e6', '#eaa9cc'];
  const MARK_LIGHTEN = 0.18; // how much the oldest grains are lightened, so curtains fade toward the sky

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let cells = null; // 0 for empty, otherwise the order in which the grain stuck
  let count = 0;
  let deepest = 0; // the lowest row any grain has reached
  let walkers = [];
  let full = false; // true once the curtains have hung far enough; the loop then restarts the piece
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let rowColours = null; // the colour of a grain in each row

  function startSky() {
    cells.fill(0);
    full = false;
    for (let x = 0; x < w; x++) cells[x] = 1; // the whole top row is the seed
    count = 1;
    deepest = 0;
    for (const walker of walkers) spawn(walker);
  }

  // Puts a wanderer on a band just below the cluster.
  function spawn(walker) {
    walker.x = Math.floor(random.range(0, w));
    walker.y = Math.min(h - 2, deepest + SPAWN_MARGIN + Math.floor(random.range(0, 6)));
  }

  // True when any of the eight neighbours of (x, y) belongs to the cluster. The
  // window wraps sideways, so the curtains run across its edges.
  function touchesCluster(x, y) {
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const xx = (x + dx + w) % w;
        if (cells[yy * w + xx] !== 0) return true;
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

    // A colour for each row: green near the sky, then blue, violet and rose below.
    rowColours = [];
    for (let row = 0; row < h; row++) {
      const c = Gallery.paletteAt(PALETTE, Math.min(1, row / (h * RESET_DEPTH))).match(/\d+/g).map(Number);
      const lighten = MARK_LIGHTEN * (1 - Math.min(1, row / (h * 0.3)));
      rowColours.push([
        c[0] + (255 - c[0]) * lighten,
        c[1] + (255 - c[1]) * lighten,
        c[2] + (255 - c[2]) * lighten,
      ]);
    }
    startSky();
  }

  // One round of wandering: every wanderer takes several steps, sticking the first
  // time it touches the cluster.
  function wander() {
    let tooDeep = false;
    for (const walker of walkers) {
      for (let s = 0; s < STEPS_PER_FRAME; s++) {
        const r = random.next();
        if (r < 0.25) walker.x = (walker.x + 1) % w;
        else if (r < 0.5) walker.x = (walker.x - 1 + w) % w;
        else if (r < 0.75 + UPWARD / 2) walker.y -= 1;
        else walker.y += 1;

        if (walker.y < 1 || walker.y > h - 2 || walker.y > deepest + KILL_MARGIN) {
          spawn(walker);
          continue;
        }
        if (cells[walker.y * w + walker.x] === 0 && touchesCluster(walker.x, walker.y)) {
          count++;
          cells[walker.y * w + walker.x] = count;
          if (walker.y > deepest) deepest = walker.y;
          if (walker.y > h * RESET_DEPTH) tooDeep = true;
          spawn(walker);
          break;
        }
      }
    }
    if (tooDeep) full = true;
  }

  function draw(ctx, size, dt, time) {
    if (!full) wander();
    Gallery.fillLinearSky(ctx, size, PALE_TOP, PALE_BOTTOM);

    // The curtains: each grain coloured by the row it hangs in.
    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      if (cells[i] === 0) {
        data[i * 4 + 3] = 0;
        continue;
      }
      const c = rowColours[Math.floor(i / w)];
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
