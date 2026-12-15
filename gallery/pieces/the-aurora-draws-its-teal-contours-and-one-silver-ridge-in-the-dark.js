// The Aurora Draws Its Teal Contours and One Silver Ridge in the Dark: marching squares over a noise
// field, read as northern lights, in charcoal with teal and pale silver. A field of layered noise is
// stretched tall and drifts slowly sideways and upward. The window is cut into small square cells, and in
// each cell the marching squares rule finds where a contour of the field crosses the cell's four
// corners, and draws that short segment, placed by linear interpolation between the corner values. Joined
// across the cells, the segments make smooth closed and open curves, one set for each of eleven levels.
// The low levels are deep teal, the middle ones bright teal, and the top level is pale silver, so the
// curtain has a bright ridge. Light is strongest high in the window and fades to charcoal toward the
// ground, over a few stars.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3636;
  const CELL = 9; // cell size in CSS pixels
  const LEVELS = 11;
  const LOW = 0.3;
  const HIGH = 0.6;
  const STARS = 120;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(rng, 3);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let values = null;
  let bg = null;
  let veil = null;
  let stars = [];
  let strokes = [];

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

  // Colour of level i: deep teal, bright teal, then pale silver for the top one.
  function levelColor(i) {
    const t = i / (LEVELS - 1);
    if (i === LEVELS - 1) return [214, 228, 232];
    const k = t / ((LEVELS - 2) / (LEVELS - 1));
    return [Math.round(16 + 40 * k), Math.round(96 + 100 * k), Math.round(108 + 82 * k)];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cols = Math.ceil(w / CELL) + 2;
    rows = Math.ceil(h / CELL) + 2;
    values = new Float32Array(cols * rows);

    stars = [];
    for (let i = 0; i < STARS; i++) stars.push({ x: rng.next() * w, y: rng.next() * h * 0.8, r: rng.range(0.4, 1.3) * unit, a: rng.range(0.2, 0.7) });
    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0c0e');
      g.addColorStop(0.7, '#14181b');
      g.addColorStop(1, '#0b0d0f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgb(220, 232, 236)';
      for (const s of stars) {
        c.globalAlpha = s.a;
        c.beginPath();
        c.arc(s.x, s.y, s.r, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(2, 3, 4, 0.72)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const ground = c.createLinearGradient(0, h * 0.78, 0, h);
      ground.addColorStop(0, 'rgba(6, 8, 9, 0)');
      ground.addColorStop(1, 'rgba(6, 8, 9, 0.9)');
      c.fillStyle = ground;
      c.fillRect(0, h * 0.78, w, h * 0.22);
    });

    // Strokes: a vertical gradient per level, bright high in the window and fading toward the ground.
    strokes = [];
    for (let i = 0; i < LEVELS; i++) {
      const col = levelColor(i);
      const base = i === LEVELS - 1 ? 1 : 0.9;
      const make = function (mul) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        const rgb = col[0] + ',' + col[1] + ',' + col[2];
        g.addColorStop(0, 'rgba(' + rgb + ',' + (base * mul * 0.35).toFixed(3) + ')');
        g.addColorStop(0.3, 'rgba(' + rgb + ',' + (base * mul).toFixed(3) + ')');
        g.addColorStop(0.62, 'rgba(' + rgb + ',' + (base * mul * 0.7).toFixed(3) + ')');
        g.addColorStop(0.9, 'rgba(' + rgb + ',0)');
        return g;
      };
      strokes.push({ core: make(1), halo: make(0.16) });
    }
  }

  function sample(time) {
    // The field is stretched tall, drifts sideways and upward, and leans a little with height so the
    // curtain hangs in broad folds.
    for (let j = 0; j < rows; j++) {
      const y = j * CELL;
      const yy = y / h;
      for (let i = 0; i < cols; i++) {
        const x = i * CELL;
        const sx = x * 0.0032 + time * 0.012 + Math.sin(yy * 3.1 + time * 0.05) * 0.18;
        const sy = y * 0.0009 - time * 0.01;
        values[j * cols + i] = noise(sx, sy) + 0.1 * (0.45 - yy);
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
        // Crossing points on the four edges, placed by linear interpolation.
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
      ctx.strokeStyle = strokes[i].halo;
      ctx.lineWidth = 10 * unit;
      ctx.stroke();
      ctx.strokeStyle = strokes[i].core;
      ctx.lineWidth = Math.max(1, (i === LEVELS - 1 ? 1.8 : 1.1) * unit);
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
