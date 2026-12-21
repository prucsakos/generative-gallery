// The Loom Shifts Its Amber and Rose Threads Cell by Cell Until the Cloth Goes Dark: a Voronoi diagram that slowly shifts, read as a loom
// weaving cloth, in amber and rose fading into black. A Voronoi diagram divides a surface among a set of points: every place belongs to the
// nearest point, so each point owns a cell, and the cells meet along straight edges halfway between two points. Here the points start on a
// loose grid, like the crossings of a warp and a weft, and each wanders slowly, while whole rows slide sideways in turn, as if a shuttle
// were passing through them, so the cells change shape and trade edges. Each cell is then woven: filled with fine parallel threads,
// vertical in one cell and horizontal in the next, as the warp and weft take turns lying over each other in plain cloth. The threads run from
// deep rose through rose to amber and pale amber, each cell a little lighter or darker than its neighbours, and the cloth is lit from below
// and falls away into black above and at the sides.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3636;
  const CYCLE = 260;
  const RAMP = Gallery.createRamp([[96, 22, 62], [196, 70, 112], [238, 120, 122], [255, 170, 76], [255, 216, 156]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let sites = 0;
  let bx = null;
  let by = null;
  let ph = null;
  let shade = null;
  let fade = null;
  let backdrop = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cell = 74 * unit;
    cols = Math.max(6, Math.round(w / cell)) + 1;
    rows = Math.max(5, Math.round(h / cell)) + 1;
    sites = cols * rows;
    bx = new Float32Array(sites);
    by = new Float32Array(sites);
    ph = new Float32Array(sites * 4);
    shade = new Float32Array(sites);
    const cw = w / (cols - 1);
    const ch = h / (rows - 1);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        bx[k] = i * cw + rng.range(-0.14, 0.14) * cw;
        by[k] = j * ch + rng.range(-0.14, 0.14) * ch;
        ph[k * 4] = rng.range(0, TAU);
        ph[k * 4 + 1] = rng.range(0, TAU);
        ph[k * 4 + 2] = rng.range(0.06, 0.15);
        ph[k * 4 + 3] = rng.range(0.06, 0.15);
        shade[k] = rng.range(0.62, 1);
      }
    }
    backdrop = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#060304';
      c.fillRect(0, 0, w, h);
    });
    fade = Gallery.layer(ctx, function (c) {
      // Lit from below: black closes in from the top, and from the corners and sides.
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(6, 3, 4, 0.97)');
      g.addColorStop(0.5, 'rgba(6, 3, 4, 0.5)');
      g.addColorStop(1, 'rgba(6, 3, 4, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h * 0.85, Math.min(w, h) * 0.3, w / 2, h * 0.6, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(6, 3, 4, 0)');
      v.addColorStop(1, 'rgba(6, 3, 4, 0.85)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function clip(poly, sx, sy, ox, oy) {
    const nx = ox - sx;
    const ny = oy - sy;
    const c = (ox * ox + oy * oy - sx * sx - sy * sy) / 2;
    const out = [];
    const n = poly.length / 2;
    for (let i = 0; i < n; i++) {
      const ax = poly[i * 2];
      const ay = poly[i * 2 + 1];
      const bxp = poly[((i + 1) % n) * 2];
      const byp = poly[((i + 1) % n) * 2 + 1];
      const da = nx * ax + ny * ay - c;
      const db = nx * bxp + ny * byp - c;
      if (da <= 0) out.push(ax, ay);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        out.push(ax + (bxp - ax) * t, ay + (byp - ay) * t);
      }
    }
    return out;
  }

  function draw(ctx, size, dt, time) {
    const sx = new Float32Array(sites);
    const sy = new Float32Array(sites);
    const cw = w / (cols - 1);
    const ch = h / (rows - 1);
    for (let j = 0; j < rows; j++) {
      // A row slides sideways in a slow wave, like a shuttle passing through it.
      const slide = cw * 0.3 * Math.sin(time * 0.16 + j * 0.9);
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        sx[k] = bx[k] + slide + cw * 0.22 * Math.sin(time * ph[k * 4 + 2] + ph[k * 4]);
        sy[k] = by[k] + ch * 0.22 * Math.sin(time * ph[k * 4 + 3] + ph[k * 4 + 1]);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';

    const idx = new Array(sites);
    const gap = Math.max(1.2, 3.1 * unit); // distance between threads
    const pad = 30;
    for (let k = 0; k < sites; k++) {
      const x0 = sx[k];
      const y0 = sy[k];
      for (let m = 0; m < sites; m++) idx[m] = m;
      idx.sort(function (a, b) {
        return (sx[a] - x0) * (sx[a] - x0) + (sy[a] - y0) * (sy[a] - y0) - ((sx[b] - x0) * (sx[b] - x0) + (sy[b] - y0) * (sy[b] - y0));
      });
      let poly = [-pad, -pad, w + pad, -pad, w + pad, h + pad, -pad, h + pad];
      let reach = Infinity;
      for (let q = 1; q < sites; q++) {
        const m = idx[q];
        if (Math.hypot(sx[m] - x0, sy[m] - y0) / 2 > reach) break;
        poly = clip(poly, x0, y0, sx[m], sy[m]);
        if (poly.length < 6) break;
        reach = 0;
        for (let a = 0; a < poly.length; a += 2) reach = Math.max(reach, Math.hypot(poly[a] - x0, poly[a + 1] - y0));
      }
      if (poly.length < 6) continue;
      const n = poly.length / 2;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const path = new Path2D();
      path.moveTo(poly[0], poly[1]);
      for (let a = 0; a < n; a++) {
        const px = poly[a * 2];
        const py = poly[a * 2 + 1];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        if (a > 0) path.lineTo(px, py);
      }
      path.closePath();

      // Colour by place: rose to the left and high, amber low and to the right; each cell a little lighter or darker.
      const t = Gallery.clamp(0.55 * (x0 / w) + 0.45 * (y0 / h), 0, 1);
      const sheen = shade[k] * (0.88 + 0.12 * Math.sin(time * 0.3 + ph[k * 4]));
      const ci = Math.round(t * 255) * 3;
      const r = Math.round(RAMP[ci] * sheen);
      const g = Math.round(RAMP[ci + 1] * sheen);
      const b = Math.round(RAMP[ci + 2] * sheen);

      // The cell's body is dark, so the threads show against it.
      ctx.fillStyle = 'rgb(' + Math.round(r * 0.22) + ',' + Math.round(g * 0.18) + ',' + Math.round(b * 0.2) + ')';
      ctx.fill(path);

      // Threads: vertical in one cell, horizontal in the next, in a checker.
      const warp = ((k % cols) + Math.floor(k / cols)) % 2 === 0;
      const hatch = new Path2D();
      if (warp) {
        for (let x = Math.ceil(minX / gap) * gap; x < maxX; x += gap) { hatch.moveTo(x, minY); hatch.lineTo(x, maxY); }
      } else {
        for (let y = Math.ceil(minY / gap) * gap; y < maxY; y += gap) { hatch.moveTo(minX, y); hatch.lineTo(maxX, y); }
      }
      ctx.save();
      ctx.clip(path);
      ctx.lineWidth = gap * 0.58;
      ctx.strokeStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.stroke(hatch);
      ctx.restore();
      // The dark gap where one cell meets the next.
      ctx.lineWidth = Math.max(1.2, 1.7 * unit);
      ctx.strokeStyle = 'rgba(8, 3, 4, 0.8)';
      ctx.stroke(path);
    }
    ctx.drawImage(fade, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
