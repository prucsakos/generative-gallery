// The Snow Sifts Down the Grey Pass Grain by Grain Until the Notch Fills with White: a sand drawing where grains
// fall and pile up, read as snow falling on a mountain pass, in monochrome with fine grain. This is a falling
// sand automaton: the window is a grid of tiny cells, each empty, rock or a grain of snow, and a grain obeys
// three rules in turn: fall straight down if the cell below is empty; otherwise slide down to the left or the
// right if that cell is empty; otherwise stay. Grain by grain these rules make piles with natural slopes. Here
// the rock is a mountain range cut by a notch, a pass, between two high shoulders; grains drift in from the top
// of the window on a slow, shifting wind and pile on the slopes, slide into the notch and slowly fill it, so the
// grey range is drawn over with white, one grain at a time. Every cell is its own grain of slightly different
// brightness, which is the fine grain of the picture.
(function () {
  'use strict';

  const DEFAULT_SEED = 2323;
  const BUDGET = 150000; // cells in the grid
  const STEPS = 2; // automaton steps per frame
  const SPAWN = 3; // grains released at the top each step
  const FULL = 0.2; // the share of all cells that is snow when the picture is finished
  const HOLD = 8;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let state = null; // 0 empty, 1 snow, 2 rock
  let tone = null; // brightness of the snow grain or the rock
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let bg = null;
  let snow = 0;
  let steps = 0;
  let clock = 0;
  let fullAt = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    const N = gw * gh;
    state = new Uint8Array(N);
    tone = new Uint8Array(N);
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    snow = 0;
    steps = 0;
    clock = 0;
    fullAt = null;

    // The mountain range: high shoulders, a notch in the middle, and rough crags.
    const p1 = rng.range(0, 6.28);
    const p2 = rng.range(0, 6.28);
    const p3 = rng.range(0, 6.28);
    const top = new Int32Array(gw);
    for (let x = 0; x < gw; x++) {
      const u = x / (gw - 1);
      const base = 0.3 + 0.5 * Math.pow(Math.abs(u * 2 - 1), 1.25);
      const crag = 0.035 * Math.sin(u * 9 + p1) + 0.02 * Math.sin(u * 23 + p2) + 0.01 * Math.sin(u * 61 + p3);
      top[x] = Math.round((base + crag) * gh * 0.9) + Math.floor(rng.next() * 2);
    }
    for (let x = 0; x < gw; x++) {
      for (let k = 0; k < top[x]; k++) {
        const y = gh - 1 - k;
        const i = y * gw + x;
        state[i] = 2;
        const rim = k > top[x] - 3 ? 30 : 0;
        tone[i] = Math.min(255, 26 + rng.next() * 26 + rim);
      }
    }

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0c0c0e');
      g.addColorStop(1, '#2a2a2d');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Distant ranges, faint.
      for (let band = 0; band < 2; band++) {
        c.fillStyle = band === 0 ? 'rgba(70, 70, 76, 0.55)' : 'rgba(44, 44, 49, 0.7)';
        c.beginPath();
        c.moveTo(0, h);
        const ph = rng.range(0, 6.28);
        for (let x = 0; x <= w; x += 8) {
          const u = x / w;
          const y = h * (0.42 + 0.09 * band) - h * (0.12 * Math.abs(Math.sin(u * 5 + ph + band)) + 0.04 * Math.sin(u * 17 + ph * 2));
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.closePath();
        c.fill();
      }
    });
  }

  function step() {
    steps++;
    const wind = Math.sin(steps * 0.0016) * 0.22;
    // Move grains, bottom row first, alternating the sweep direction so neither side is favoured.
    for (let y = gh - 2; y >= 0; y--) {
      const leftToRight = (y + steps) % 2 === 0;
      for (let k = 0; k < gw; k++) {
        const x = leftToRight ? k : gw - 1 - k;
        const i = y * gw + x;
        if (state[i] !== 1) continue;
        const below = i + gw;
        if (state[below] === 0) {
          // Falling, with a little sideways drift on the wind.
          let dest = below;
          if (rng.next() < Math.abs(wind)) {
            const nx = x + (wind > 0 ? 1 : -1);
            if (nx >= 0 && nx < gw && state[below + (wind > 0 ? 1 : -1)] === 0) dest = below + (wind > 0 ? 1 : -1);
          }
          state[dest] = 1; tone[dest] = tone[i]; state[i] = 0;
        } else if (rng.next() < 0.8) {
          const dir = rng.next() < 0.5 ? -1 : 1;
          const a = x + dir;
          const b = x - dir;
          if (a >= 0 && a < gw && state[below + dir] === 0 && state[i + dir] === 0) {
            state[below + dir] = 1; tone[below + dir] = tone[i]; state[i] = 0;
          } else if (b >= 0 && b < gw && state[below - dir] === 0 && state[i - dir] === 0) {
            state[below - dir] = 1; tone[below - dir] = tone[i]; state[i] = 0;
          }
        }
      }
    }
    // New grains enter along the top.
    for (let s = 0; s < SPAWN; s++) {
      const x = Math.floor(rng.next() * gw);
      if (state[x] === 0) {
        state[x] = 1;
        tone[x] = 170 + Math.floor(rng.next() * 86);
        snow++;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    for (let s = 0; s < STEPS; s++) step();
    if (fullAt === null && snow >= FULL * gw * gh) fullAt = time;

    const d = image.data;
    const N = gw * gh;
    for (let i = 0, o = 0; i < N; i++, o += 4) {
      const s = state[i];
      if (s === 0) { d[o + 3] = 0; continue; }
      const t = tone[i];
      d[o] = t; d[o + 1] = t; d[o + 2] = s === 1 ? Math.min(255, t + 6) : t + 4;
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    done: function () {
      return fullAt !== null && clock - fullAt > HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
