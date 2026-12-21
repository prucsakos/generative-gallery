// The Neon Trunks Stand in the Dark Wood and the Last Light Runs Between Them in Lines: marching squares over a noise field,
// read as a forest at dusk, in neon colours on near black. Marching squares is a way to draw the contour lines of a
// field of numbers: the window is cut into small square cells, each corner is checked as above or below a chosen level,
// and the pattern of the four corners says which way a line crosses the cell. Joined across all cells the lines become
// rings and long ridges, like the lines of a map. Here the noise is stretched tall near the ground, so its contours run
// up the window in long trunks and boughs, and it rounds out toward the top, so they close into crowns. Nine levels are
// drawn, each in its own neon colour, and the field drifts and sways slowly so the whole wood
// leans and breathes. A faint warm light lies along the foot of the window, where the sun went down.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9393;
  const CELL = 8; // cell size in pixels at the base size
  const LEVELS = [-0.36, -0.27, -0.18, -0.09, 0.0, 0.09, 0.18, 0.27, 0.36];
  const NEON = [
    [255, 46, 136], // magenta
    [0, 238, 255], // cyan
    [182, 255, 59], // lime
    [157, 77, 255], // violet
    [255, 176, 0], // amber
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const LAT = 256;
  const lat = new Float32Array(LAT * LAT);
  for (let i = 0; i < lat.length; i++) lat[i] = rng.next() * 2 - 1;

  function vnoise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x0 = xi & 255;
    const x1 = (xi + 1) & 255;
    const y0 = (yi & 255) * LAT;
    const y1 = ((yi + 1) & 255) * LAT;
    const a = lat[y0 + x0] + (lat[y0 + x1] - lat[y0 + x0]) * sx;
    const b = lat[y1 + x0] + (lat[y1 + x1] - lat[y1 + x0]) * sx;
    return a + (b - a) * sy;
  }

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let cs = 1;
  let field = null;
  let ground = null;
  let veil = null;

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
    cs = CELL * unit;
    cols = Math.ceil(w / cs) + 1;
    rows = Math.ceil(h / cs) + 1;
    field = new Float32Array(cols * rows);
    ground = layer(ctx, function (c) {
      c.fillStyle = '#050508';
      c.fillRect(0, 0, w, h);
      // Where the sun went down: a faint warm light low in the window.
      const g = c.createLinearGradient(0, h * 0.55, 0, h);
      g.addColorStop(0, 'rgba(120, 30, 90, 0)');
      g.addColorStop(1, 'rgba(150, 40, 80, 0.2)');
      c.fillStyle = g;
      c.fillRect(0, h * 0.55, w, h * 0.45);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(3, 3, 5, 0)');
      g.addColorStop(1, 'rgba(3, 3, 5, 0.6)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function sampleField(x, y, t) {
    const s = Math.min(w, h);
    const u = x / s;
    const v = y / s;
    const ny = y / h; // 0 at the top, 1 at the ground
    // Trunks: noise stretched tall, and swaying a little with height.
    const sway = Math.sin(t * 0.07 + v * 2.2) * 0.05;
    const trunk = vnoise((u + sway) * 7 + 3.1 - t * 0.012, v * 0.9 + 1.7) * 0.6 + vnoise((u + sway) * 15 + 8.4 + t * 0.016, v * 1.6 + 5.2) * 0.25;
    // Crowns: rounder noise, strongest toward the top.
    const crown = vnoise(u * 3.4 + 6.1 + t * 0.01, v * 3.4 + 0.5 - t * 0.008) * 0.65 + vnoise(u * 7.5 + 2.2 - t * 0.014, v * 7.5 + 9.1) * 0.2;
    let c = ny < 0.55 ? 1 - ny / 0.55 : 0;
    c = c * c * (3 - 2 * c);
    return trunk * (1 - c) + crown * c;
  }

  // Adds the contour of one level to a path, by marching squares.
  function contour(path, level) {
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = field[j * cols + i];
        const b = field[j * cols + i + 1];
        const c = field[(j + 1) * cols + i + 1];
        const d = field[(j + 1) * cols + i];
        const code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const x = i * cs;
        const y = j * cs;
        const tx = x + cs * ((level - a) / (b - a));
        const rx = y + cs * ((level - b) / (c - b));
        const bx = x + cs * ((level - d) / (c - d));
        const lx = y + cs * ((level - a) / (d - a));
        switch (code) {
          case 1: case 14: path.moveTo(x, lx); path.lineTo(bx, y + cs); break;
          case 2: case 13: path.moveTo(bx, y + cs); path.lineTo(x + cs, rx); break;
          case 3: case 12: path.moveTo(x, lx); path.lineTo(x + cs, rx); break;
          case 4: case 11: path.moveTo(tx, y); path.lineTo(x + cs, rx); break;
          case 6: case 9: path.moveTo(tx, y); path.lineTo(bx, y + cs); break;
          case 7: case 8: path.moveTo(x, lx); path.lineTo(tx, y); break;
          case 5: path.moveTo(x, lx); path.lineTo(tx, y); path.moveTo(bx, y + cs); path.lineTo(x + cs, rx); break;
          case 10: path.moveTo(tx, y); path.lineTo(x + cs, rx); path.moveTo(x, lx); path.lineTo(bx, y + cs); break;
        }
      }
    }
  }

  function draw(ctx, size, dt, time) {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) field[j * cols + i] = sampleField(i * cs, j * cs, time);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let k = 0; k < LEVELS.length; k++) {
      const path = new Path2D();
      contour(path, LEVELS[k]);
      const c = NEON[k % NEON.length];
      ctx.strokeStyle = 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', 0.9)';
      ctx.lineWidth = Math.max(1.2, 1.8 * unit);
      ctx.stroke(path);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
