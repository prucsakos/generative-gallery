// The Geese Cross the Contoured Dark and One Red Line Leads Them South: marching squares over a drifting noise field,
// read as migrating birds, in off white and one vivid red on near black. Marching squares is a way to draw the
// contour lines of a field of numbers: the window is cut into small square cells, each corner is checked as
// above or below a chosen level, and the pattern of the four corners says which way a line crosses the cell. Joined
// across all cells the lines become closed rings and long ridges, like the lines of a weather map. Here the field is
// layered noise that drifts slowly south, so the contours stream past like air currents. Eight levels are drawn in fine
// off white, and one level is drawn in vivid red, the only red in the picture. Two skeins of small chevron
// geese fly south along the streaming air, one red leader at the head of the larger skein.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7272;
  const CELL = 9; // cell size in pixels at the base size
  const LEVELS = [-0.32, -0.2, -0.08, 0.04, 0.16, 0.28, 0.4];
  const RED_LEVEL = 0.1;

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
  let veil = null;
  let flock = [];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cs = CELL * unit;
    cols = Math.ceil(w / cs) + 1;
    rows = Math.ceil(h / cs) + 1;
    field = new Float32Array(cols * rows);
    flock = [];
    // Two V skeins: the larger one led by the red goose.
    const skeins = [
      { x: w * 0.62, y: h * 0.02, n: 15, lead: true, ang: 1.15 },
      { x: w * 0.9, y: h * -0.18, n: 9, lead: false, ang: 1.0 },
    ];
    for (let s = 0; s < skeins.length; s++) {
      const k = skeins[s];
      for (let i = 0; i < k.n; i++) {
        const side = i === 0 ? 0 : (i % 2 ? 1 : -1);
        const rank = Math.ceil(i / 2);
        flock.push({ skein: s, side: side, rank: rank, red: k.lead && i === 0, ph: rng.range(0, TAU), jx: rng.range(-4, 4), jy: rng.range(-4, 4) });
      }
    }
    flock.skeins = skeins;
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(4, 4, 6, 0)');
    g.addColorStop(1, 'rgba(4, 4, 6, 0.65)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function sampleField(x, y, t) {
    const u = x / (Math.min(w, h));
    const v = y / (Math.min(w, h));
    return (
      vnoise(u * 1.5 + 3.1, v * 1.5 - t * 0.012) * 0.55 +
      vnoise(u * 3.2 + 9.7, v * 3.2 - t * 0.02) * 0.3 +
      vnoise(u * 6.5 + 1.3, v * 6.5 - t * 0.032) * 0.15
    );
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
        // crossing points on top, right, bottom, left edges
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

  function goose(ctx, x, y, ang, size, flap) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const px = -s;
    const py = c;
    const sweep = size * (0.7 + 0.25 * flap);
    ctx.moveTo(x - c * size * 0.1 + px * sweep * 1.0, y - s * size * 0.1 + py * sweep * 1.0 - c * 0 );
    ctx.lineTo(x + c * size * 0.55, y + s * size * 0.55);
    ctx.lineTo(x - c * size * 0.1 - px * sweep, y - s * size * 0.1 - py * sweep);
  }

  function draw(ctx, size, dt, time) {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) field[j * cols + i] = sampleField(i * cs, j * cs, time);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const fine = new Path2D();
    for (let k = 0; k < LEVELS.length; k++) contour(fine, LEVELS[k]);
    ctx.strokeStyle = 'rgba(236, 230, 216, 0.5)';
    ctx.lineWidth = Math.max(0.8, 1.0 * unit);
    ctx.stroke(fine);

    const red = new Path2D();
    contour(red, RED_LEVEL);
    ctx.strokeStyle = 'rgba(240, 24, 44, 0.22)';
    ctx.lineWidth = 6 * unit;
    ctx.stroke(red);
    ctx.strokeStyle = 'rgba(244, 28, 48, 0.98)';
    ctx.lineWidth = Math.max(1.4, 2 * unit);
    ctx.stroke(red);

    // The geese: V skeins that cross the window heading south along the drift, slightly bowed by the air.
    const span = h * 1.5;
    const white = new Path2D();
    const redP = new Path2D();
    const sz = 14 * unit;
    for (let i = 0; i < flock.length; i++) {
      const g = flock[i];
      const k = flock.skeins[g.skein];
      const run = (time * (g.skein ? 11 : 14) * unit) % (span + 200 * unit);
      const bx = k.x - Math.cos(k.ang) * 0 + Math.cos(k.ang) * run * 0.0;
      const dirx = Math.cos(k.ang) * 0.35;
      const diry = Math.sin(k.ang);
      const hx = bx + dirx * run - 80 * unit;
      const hy = k.y + diry * run * 0.75 - 40 * unit;
      const lag = g.rank * 22 * unit;
      const spread = g.side * g.rank * 17 * unit;
      const x = hx - dirx * lag * 0.9 + spread + g.jx * unit + Math.sin(time * 0.4 + g.ph) * 2 * unit;
      const y = hy - diry * lag + Math.abs(spread) * 0.15 + g.jy * unit;
      const flap = Math.sin(time * 2.2 + g.ph);
      goose(g.red ? redP : white, x, y, Math.atan2(diry, dirx), sz, flap);
    }
    ctx.lineWidth = Math.max(1.4, 1.9 * unit);
    ctx.strokeStyle = 'rgba(240, 234, 220, 0.95)';
    ctx.stroke(white);
    ctx.lineWidth = Math.max(1.8, 2.6 * unit);
    ctx.strokeStyle = 'rgba(255, 40, 56, 1)';
    ctx.stroke(redP);

    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
