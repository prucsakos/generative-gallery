// Each Seed of the Sunflower Claims Its Own Cell of Gold: phyllotaxis and a Voronoi diagram together.
// Phyllotaxis is the way a sunflower sets its seeds: seed number k sits at a distance proportional to
// the square root of k from the middle, turned by k times the golden angle, about 137.5 degrees, from
// the one before, so the seeds pack evenly and fall into curving arms. A Voronoi diagram gives every
// point of the plane to whichever seed is nearest. Put the two together and each seed owns a cell,
// and the cells of a sunflower head are the little seed pods of the real flower: six-sided in the
// middle of a pack, crowded into spiralling files that run clockwise and counter-clockwise at once.
// Neither technique alone makes this picture. Cells are coloured by the arm their seed belongs to,
// the seed number taken modulo 21, a Fibonacci number, which is what brings the spiral arms out as
// bands of light and dark; and by how far the seed is from the middle, from umber to gold to straw.
//
// The head grows by adding seeds, from a few big cells to about eleven hundred small ones, and the
// whole of it turns very slowly while the golden angle breathes by a hair, so the arms ripple.
//
// Every pixel of a coarse grid asks which seed is nearest and which is second nearest, using a bucket
// grid of the seeds; the difference of the two distances is how close the pixel is to a border.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const GOLDEN = 137.50776405 * (Math.PI / 180);
  const DEFAULT_SEED = 1618;
  const TOTAL = 1100; // seeds in the full head
  const START = 36;
  const GROW_SECONDS = 90;
  const ARMS = 21; // a Fibonacci number: the colour repeats every ARMS seeds
  const CELL = 4; // pixels of the window per grid cell
  const CYCLE_SECONDS = 210;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let buf = null;
  let bufCtx = null;
  let image = null;
  let veil = null;
  let spin0 = 0;
  let X, Y, NEXT, HEAD;
  // Palette stops from the middle of the head to its rim: umber, burnt orange, gold, straw.
  const STOPS = [
    [64, 30, 14],
    [150, 70, 26],
    [226, 164, 58],
    [244, 216, 148],
  ];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function ramp(t, out) {
    const s = clamp(t, 0, 1) * (STOPS.length - 1);
    const i = Math.min(STOPS.length - 2, Math.floor(s));
    const f = s - i;
    const a = STOPS[i];
    const b = STOPS[i + 1];
    out[0] = a[0] + (b[0] - a[0]) * f;
    out[1] = a[1] + (b[1] - a[1]) * f;
    out[2] = a[2] + (b[2] - a[2]) * f;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    gw = Math.ceil(w / CELL);
    gh = Math.ceil(h / CELL);
    buf = document.createElement('canvas');
    buf.width = gw;
    buf.height = gh;
    bufCtx = buf.getContext('2d');
    image = bufCtx.createImageData(gw, gh);
    spin0 = Gallery.createRandom(seed).range(0, TAU);
    X = new Float32Array(TOTAL + 1);
    Y = new Float32Array(TOTAL + 1);
    NEXT = new Int32Array(TOTAL + 1);
    HEAD = new Int32Array(1);
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 3, 1, 0.72)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const grown = time / GROW_SECONDS;
    const eased = grown >= 1 ? 1 : grown * grown * (3 - 2 * grown);
    const n = Math.round(START + (TOTAL - START) * eased);
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.hypot(w, h) * 0.5; // the head spans the window's corners at every count
    const angle = GOLDEN + 0.00012 * Math.sin(time * 0.07); // the breathing of the golden angle
    const spin = spin0 + time * 0.008;

    // Seeds: number k at distance R * sqrt(k / n), turned by k golden angles.
    for (let k = 1; k <= n; k++) {
      const r = R * Math.sqrt(k / n);
      const a = k * angle + spin;
      X[k] = cx + Math.cos(a) * r;
      Y[k] = cy + Math.sin(a) * r;
    }

    // A bucket grid of the seeds, so a pixel only looks at the seeds near it.
    const gs = Math.max(12, Math.sqrt((Math.PI * R * R) / n));
    const cols = Math.ceil(w / gs) + 5;
    const rows = Math.ceil(h / gs) + 5;
    if (HEAD.length < cols * rows) HEAD = new Int32Array(cols * rows);
    HEAD.fill(0, 0, cols * rows);
    for (let k = 1; k <= n; k++) {
      const bx = Math.floor(X[k] / gs) + 2;
      const by = Math.floor(Y[k] / gs) + 2;
      if (bx < 0 || by < 0 || bx >= cols || by >= rows) continue;
      NEXT[k] = HEAD[by * cols + bx];
      HEAD[by * cols + bx] = k;
    }
    const safe2 = 2 * gs * (2 * gs);

    const data = image.data;
    const edgeW = 4.2 * unit;
    const dome = gs * 0.85;
    const tint = [0, 0, 0];
    // Colours per seed are looked up as needed; ramp() is cheap.
    let o = 0;
    for (let gy = 0; gy < gh; gy++) {
      const y = gy * CELL;
      const byc = Math.floor(y / gs) + 2;
      for (let gx = 0; gx < gw; gx++) {
        const x = gx * CELL;
        const bxc = Math.floor(x / gs) + 2;
        let d1 = 1e12;
        let d2 = 1e12;
        let k1 = 1;
        for (let by = byc - 2; by <= byc + 2; by++) {
          if (by < 0 || by >= rows) continue;
          for (let bx = bxc - 2; bx <= bxc + 2; bx++) {
            if (bx < 0 || bx >= cols) continue;
            for (let k = HEAD[by * cols + bx]; k !== 0; k = NEXT[k]) {
              const dx = x - X[k];
              const dy = y - Y[k];
              const d = dx * dx + dy * dy;
              if (d < d1) { d2 = d1; d1 = d; k1 = k; }
              else if (d < d2) d2 = d;
            }
          }
        }
        if (d2 > safe2) {
          // Too few seeds close by to be sure: look at every seed.
          d1 = 1e12;
          d2 = 1e12;
          for (let k = 1; k <= n; k++) {
            const dx = x - X[k];
            const dy = y - Y[k];
            const d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; k1 = k; }
            else if (d < d2) d2 = d;
          }
        }
        const a = Math.sqrt(d1);
        const b = Math.sqrt(d2);
        ramp(Math.sqrt(k1 / n), tint);
        // The arm: seed number modulo a Fibonacci number brings the spiral files out as bands.
        const arm = (k1 % ARMS) / (ARMS - 1);
        const light = (0.62 + 0.5 * arm) * (1 - 0.42 * clamp(a / dome, 0, 1));
        const e = 1 - clamp((b - a) / edgeW, 0, 1);
        const et = e * e * (3 - 2 * e);
        const keep = 1 - 0.88 * et; // the border is a dark thread between cells
        const r = tint[0] * light * keep;
        const g = tint[1] * light * keep;
        const bl = tint[2] * light * keep;
        data[o] = r > 255 ? 255 : r;
        data[o + 1] = g > 255 ? 255 : g;
        data[o + 2] = bl > 255 ? 255 : bl;
        data[o + 3] = 255;
        o += 4;
      }
    }
    bufCtx.putImageData(image, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(buf, 0, 0, gw * CELL, gh * CELL);

    // A small bright point at each seed.
    ctx.fillStyle = 'rgba(255, 238, 190, 0.55)';
    ctx.beginPath();
    const dot = clamp(gs * 0.045, 0.8, 2.2) * unit;
    for (let k = 1; k <= n; k++) {
      if (X[k] < -4 || X[k] > w + 4 || Y[k] < -4 || Y[k] > h + 4) continue;
      ctx.moveTo(X[k] + dot, Y[k]);
      ctx.arc(X[k], Y[k], dot, 0, TAU);
    }
    ctx.fill();

    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
