// The Neon Scarf Folds Its Glowing Threads Through the Slow Dark: marching squares over a noise field,
// read as a silk scarf in slow air, in neon colours on near black. A field of layered noise is bent by a
// second, broader noise field, so that its folds swoop and double back like cloth lifted by a breath.
// The window is cut into small square cells, and in each cell the marching squares rule finds where a
// contour of the field crosses the cell's four corners and draws that short segment, placed by linear
// interpolation between the corner values. Joined across the cells, the segments become the threads of
// the cloth, one family for each of sixteen levels, so the scarf is drawn as sixteen fine lines that
// run along its folds. The levels take their colours in order, cyan, blue, violet, magenta and pink, and
// the lines add their light, so the folds glow where the threads crowd together.
(function () {
  'use strict';

  const DEFAULT_SEED = 7070;
  const CELL = 10; // cell size in CSS pixels
  const LEVELS = 16;
  const LOW = 0.27;
  const HIGH = 0.72;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(rng, 3);
  const bend = Gallery.createNoise(rng);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let values = null;
  let bg = null;
  let veil = null;
  let tints = [];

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
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cols = Math.ceil(w / CELL) + 2;
    rows = Math.ceil(h / CELL) + 2;
    values = new Float32Array(cols * rows);
    // Neon hues in order: cyan 178, blue 220, violet 268, magenta 308, pink 336.
    tints = [];
    for (let i = 0; i < LEVELS; i++) {
      const hue = 178 + (158 * i) / (LEVELS - 1);
      tints.push({
        core: 'hsla(' + hue.toFixed(0) + ', 100%, 62%, 0.62)',
        halo: 'hsla(' + hue.toFixed(0) + ', 100%, 55%, 0.055)',
      });
    }
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, '#0a0810');
      g.addColorStop(1, '#030206');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(1, 0, 3, 0.75)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function sample(time) {
    // The coordinates are bent by a broad second field that drifts, so the folds swoop and double back.
    for (let j = 0; j < rows; j++) {
      const y = j * CELL;
      for (let i = 0; i < cols; i++) {
        const x = i * CELL;
        const bx = bend(x * 0.0016 + time * 0.011, y * 0.0016 + 7) - 0.5;
        const by = bend(x * 0.0016 + 3, y * 0.0016 - time * 0.009) - 0.5;
        const sx = x * 0.0024 + 1.5 * bx + time * 0.012;
        const sy = y * 0.0024 + 1.5 * by;
        values[j * cols + i] = noise(sx, sy);
      }
    }
  }

  // Marching squares: for one level, add the segments of every cell to the current path.
  function contour(c, level) {
    for (let j = 0; j < rows - 1; j++) {
      const row = j * cols;
      const y0 = j * CELL;
      for (let i = 0; i < cols - 1; i++) {
        const a = values[row + i]; // top left
        const b = values[row + i + 1]; // top right
        const d = values[row + cols + i]; // bottom left
        const e = values[row + cols + i + 1]; // bottom right
        const code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (e > level ? 2 : 0) | (d > level ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const x0 = i * CELL;
        const tx = x0 + CELL * ((level - a) / (b - a));
        const bx = x0 + CELL * ((level - d) / (e - d));
        const ly = y0 + CELL * ((level - a) / (d - a));
        const ry = y0 + CELL * ((level - b) / (e - b));
        const y1 = y0 + CELL;
        const x1 = x0 + CELL;
        switch (code) {
          case 1:
          case 14:
            c.moveTo(x0, ly);
            c.lineTo(bx, y1);
            break;
          case 2:
          case 13:
            c.moveTo(bx, y1);
            c.lineTo(x1, ry);
            break;
          case 3:
          case 12:
            c.moveTo(x0, ly);
            c.lineTo(x1, ry);
            break;
          case 4:
          case 11:
            c.moveTo(tx, y0);
            c.lineTo(x1, ry);
            break;
          case 6:
          case 9:
            c.moveTo(tx, y0);
            c.lineTo(bx, y1);
            break;
          case 7:
          case 8:
            c.moveTo(x0, ly);
            c.lineTo(tx, y0);
            break;
          case 5:
            c.moveTo(x0, ly);
            c.lineTo(tx, y0);
            c.moveTo(bx, y1);
            c.lineTo(x1, ry);
            break;
          case 10:
            c.moveTo(tx, y0);
            c.lineTo(x1, ry);
            c.moveTo(x0, ly);
            c.lineTo(bx, y1);
            break;
          default:
            break;
        }
      }
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    sample(time);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < LEVELS; i++) {
      const level = LOW + ((HIGH - LOW) * i) / (LEVELS - 1);
      ctx.beginPath();
      contour(ctx, level);
      ctx.strokeStyle = tints[i].halo;
      ctx.lineWidth = 8 * unit;
      ctx.stroke();
      ctx.strokeStyle = tints[i].core;
      ctx.lineWidth = Math.max(1, 1.2 * unit);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
