// Gold Frost Grows Fern by Fern on the Green Pass: diffusion-limited aggregation, where wandering particles
// stick and grow a branching crystal, read as snow falling on a mountain pass, in muted greens and gold.
// A ridge of dark mountain, with a dip for the pass, runs across the foot of the window. Flecks of snow
// start at the top and drift down, wandering from side to side in small random steps, and the first
// time one touches the mountain, or a grain of the crystal already grown on it, it sticks there.
// The tips of a crystal catch more flecks than the hollows between them, so frost ferns rise from the
// ridge, branching and rebranching, thickest in the pass where the snow gathers. Each grain is
// coloured by when it stuck: deep moss green at the root, through sage, to gold at the newest tips. When the
// frost has climbed high the piece fades and the snow starts again on bare stone.
(function () {
  'use strict';

  const DEFAULT_SEED = 7218;
  const SAMPLE_BUDGET = 52000; // grid cells, shared across the window's shape
  const WALKERS = 1200; // flecks of snow in the air at once
  const STEPS_PER_FRAME = 14; // random-walk steps each fleck takes per frame
  const DOWN = 0.18; // extra chance, per step, of moving down rather than up, so the snow falls
  const PALETTE = ['#2c4a37', '#4a7a50', '#86a45c', '#c4b25a', '#f2dc94'];
  const PALETTE_SPAN = 14000; // grains it takes to run through the whole palette
  const FULL_AT = 0.16; // the piece is complete when the frost reaches this share of the height from the top
  const SKY_TOP = '#16241b';
  const SKY_BOTTOM = '#3d5a45';
  const FLAKES = 260; // decorative snow drifting across the sky
  const STONE_TOP = '#14231a';
  const STONE_BOTTOM = '#0a120d';

  // Add ?seed=<number> to the URL for a different pass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const ridgeNoise = Gallery.createLayeredNoise(random, 3);

  let w = 0;
  let h = 0;
  let cells = null; // 0 empty, -1 stone, otherwise the order in which the grain stuck
  let ridge = null; // for each column, the row where the stone begins
  let count = 0;
  let top = 0; // the highest row the frost has reached
  let walkers = [];
  let flakes = [];
  let full = false;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;

  // Puts a fleck of snow at the top of the window.
  function spawn(walker) {
    walker.x = 3 + Math.floor(random.next() * (w - 6));
    walker.y = Math.max(1, top - 12 - Math.floor(random.next() * 14)); // launched just above the frost
  }

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(SAMPLE_BUDGET, size, 30);
    w = grid.width;
    h = grid.height;
    cells = new Int32Array(w * h);
    ridge = new Int32Array(w);
    // The ridge of mountain with a dip for the pass.
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const pass = Math.exp(-Math.pow((u - 0.56) / 0.12, 2)) * 0.12;
      ridge[x] = Math.round(h * (0.78 + pass - 0.16 * (ridgeNoise(x * 0.012, 3) - 0.5)));
      for (let y = ridge[x]; y < h; y++) cells[y * w + x] = -1;
    }
    count = 0;
    top = h;
    full = false;
    walkers = [];
    for (let i = 0; i < WALKERS; i++) {
      const walker = { x: 0, y: 0 };
      spawn(walker);
      walkers.push(walker);
    }
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    flakes = [];
    for (let i = 0; i < FLAKES; i++) {
      flakes.push({ x: random.next(), y: random.next(), s: 0.4 + random.next() * 0.9, p: random.next() * 6.28 });
    }
    lut = Gallery.paletteTable(PALETTE, 256);
  }

  // True when any of the eight neighbours of (x, y) is stone or crystal.
  function touches(x, y) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx !== 0 || dy !== 0) && cells[(y + dy) * w + (x + dx)] !== 0) return true;
      }
    }
    return false;
  }

  // One round of wandering: every fleck takes several steps, sticking the first time it touches stone or frost.
  function wander() {
    for (const walker of walkers) {
      for (let s = 0; s < STEPS_PER_FRAME; s++) {
        const r = random.next();
        if (r < 0.25 + DOWN / 2) walker.y += 1;
        else if (r < 0.5) walker.y -= 1;
        else if (r < 0.75) walker.x += 1;
        else walker.x -= 1;

        if (walker.x < 2 || walker.x > w - 3 || walker.y < 1 || walker.y > h - 3 || walker.y < top - 40) {
          spawn(walker);
          continue;
        }
        if (cells[walker.y * w + walker.x] === 0 && touches(walker.x, walker.y)) {
          count++;
          cells[walker.y * w + walker.x] = count;
          if (walker.y < top) top = walker.y;
          if (top < h * FULL_AT) full = true;
          spawn(walker);
          break;
        }
      }
    }
  }

  function draw(ctx, size, dt, time) {
    if (!full) wander();

    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);

    // The mountain and the frost, as one grid: stone in dark green, each frost grain coloured by when it stuck.
    const data = image.data;
    for (let y = 0; y < h; y++) {
      const depth = Math.max(0, Math.min(1, (y - h * 0.7) / (h * 0.3)));
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const o = i * 4;
        const v = cells[i];
        if (v === 0) {
          data[o + 3] = 0;
        } else if (v === -1) {
          // Stone, darker with depth.
          data[o] = 34 - 20 * depth;
          data[o + 1] = 52 - 30 * depth;
          data[o + 2] = 40 - 24 * depth;
          data[o + 3] = 255;
        } else {
          const c = lut[Math.min(255, Math.floor((v / PALETTE_SPAN) * 255))];
          data[o] = c[0];
          data[o + 1] = c[1];
          data[o + 2] = c[2];
          data[o + 3] = 255;
        }
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);

    // Snow drifting down across the whole sky, only for the look of it.
    ctx.fillStyle = 'rgba(244, 232, 178, 0.75)';
    ctx.beginPath();
    for (const f of flakes) {
      const fy = (f.y + time * 0.012 * f.s) % 1;
      const fx = f.x + Math.sin(time * 0.4 + f.p) * 0.01;
      const px = fx * size.width;
      const py = fy * size.height * 0.9;
      const r = 0.7 + f.s * 0.9;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Gallery.TAU);
    }
    ctx.fill();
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
