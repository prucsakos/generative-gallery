// The Dusk Divides the Blue Forest and Keeps One Lantern Lit: a Voronoi diagram that slowly
// shifts, read as a forest at dusk seen from above. A Voronoi diagram gives every point of the
// plane to whichever of a set of seed points is nearest; the borders fall exactly halfway between
// neighbouring seeds. Here each seed is a tree and its cell is the ground that tree owns. The
// seeds drift very slowly along small loops of their own, so the borders slide and cells swell,
// shrink and trade corners. Cells are deep blues, each its own shade, lit a little toward the tree
// and darker toward the border, with a pale thread where two cells meet. One seed, the lantern,
// is warm amber, and its light spills into the cells around it and falls away.
//
// Every pixel of a coarse grid asks which seed is nearest and which is second nearest; the
// difference of those two distances is how close the pixel is to a border. The grid is then
// stretched softly over the window. The piece shifts without end, and fades and restarts after
// a long while.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 2604;
  const SITES = 120;
  const CELL = 4; // pixels of the window per grid cell
  const CYCLE_SECONDS = 260;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let buf = null;
  let bufCtx = null;
  let image = null;
  let sx, sy, ax, ay, fx, fy, px, py, cr, cg, cb;
  let cx = null; // current positions
  let cy = null;
  let veil = null;
  let dots = [];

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

    const rng = Gallery.createRandom(seed);
    sx = new Float32Array(SITES);
    sy = new Float32Array(SITES);
    ax = new Float32Array(SITES);
    ay = new Float32Array(SITES);
    fx = new Float32Array(SITES);
    fy = new Float32Array(SITES);
    px = new Float32Array(SITES);
    py = new Float32Array(SITES);
    cr = new Float32Array(SITES);
    cg = new Float32Array(SITES);
    cb = new Float32Array(SITES);
    cx = new Float32Array(SITES);
    cy = new Float32Array(SITES);
    // Seeds are spread with a minimum gap (a simple dart throw), so no cell is a sliver.
    const gap = Math.sqrt((w * h) / SITES) * 0.62;
    for (let i = 0; i < SITES; i++) {
      let bx = 0;
      let by = 0;
      for (let tries = 0; tries < 40; tries++) {
        bx = rng.range(-0.08, 1.08) * w;
        by = rng.range(-0.08, 1.08) * h;
        let ok = true;
        for (let j = 0; j < i; j++) {
          const dx = bx - sx[j];
          const dy = by - sy[j];
          if (dx * dx + dy * dy < gap * gap) {
            ok = false;
            break;
          }
        }
        if (ok) break;
      }
      sx[i] = bx;
      sy[i] = by;
      ax[i] = rng.range(0.25, 0.7) * gap * 0.6;
      ay[i] = rng.range(0.25, 0.7) * gap * 0.6;
      fx[i] = rng.range(0.025, 0.06);
      fy[i] = rng.range(0.025, 0.06);
      px[i] = rng.range(0, TAU);
      py[i] = rng.range(0, TAU);
      // Deep blues: navy, ink, steel and a little teal, each seed its own.
      const k = rng.next();
      const light = rng.range(0.7, 1.15);
      if (k < 0.4) { cr[i] = 14 * light; cg[i] = 30 * light; cb[i] = 74 * light; }
      else if (k < 0.7) { cr[i] = 20 * light; cg[i] = 44 * light; cb[i] = 96 * light; }
      else if (k < 0.9) { cr[i] = 12 * light; cg[i] = 50 * light; cb[i] = 82 * light; }
      else { cr[i] = 36 * light; cg[i] = 40 * light; cb[i] = 104 * light; }
    }
    // The lantern: the seed nearest the lower middle of the window, a little right of centre.
    let best = 0;
    let bd = 1e12;
    for (let i = 0; i < SITES; i++) {
      const dx = sx[i] - w * 0.58;
      const dy = sy[i] - h * 0.62;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    // Swap it into slot 0 so the loop can treat it specially.
    function swap(a, b) {
      for (const arr of [sx, sy, ax, ay, fx, fy, px, py, cr, cg, cb]) {
        const t = arr[a];
        arr[a] = arr[b];
        arr[b] = t;
      }
    }
    swap(0, best);
    ax[0] *= 0.5;
    ay[0] *= 0.5;

    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 3, 10, 0.72)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    for (let i = 0; i < SITES; i++) {
      cx[i] = sx[i] + ax[i] * Math.sin(time * fx[i] * TAU + px[i]);
      cy[i] = sy[i] + ay[i] * Math.sin(time * fy[i] * TAU + py[i]);
    }

    const data = image.data;
    const edgeW = 6 * unit; // how wide a border thread reads
    const reach = 150 * unit; // distance over which a cell darkens toward its border
    const glowR = Math.min(w, h) * 0.2;
    const lx = cx[0];
    const ly = cy[0];
    const breath = 0.9 + 0.1 * Math.sin(time * 0.6);
    let o = 0;
    for (let gy = 0; gy < gh; gy++) {
      const y = gy * CELL;
      const dusk = 0.8 + 0.3 * (1 - y / h); // a little paler toward the top
      for (let gx = 0; gx < gw; gx++) {
        const x = gx * CELL;
        let d1 = 1e12;
        let d2 = 1e12;
        let i1 = 0;
        for (let i = 0; i < SITES; i++) {
          const dx = x - cx[i];
          const dy = y - cy[i];
          const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; d1 = d; i1 = i; }
          else if (d < d2) d2 = d;
        }
        const a = Math.sqrt(d1);
        const b = Math.sqrt(d2);
        const shade = (1 - 0.55 * clamp(a / reach, 0, 1)) * dusk;
        let r = cr[i1] * shade;
        let g = cg[i1] * shade;
        let bl = cb[i1] * shade;
        if (i1 === 0) {
          r = 200 * breath * (1 - 0.35 * clamp(a / reach, 0, 1));
          g = 112 * breath * (1 - 0.35 * clamp(a / reach, 0, 1));
          bl = 44 * breath * (1 - 0.35 * clamp(a / reach, 0, 1));
        }
        // The lantern's light, spilling into the cells around it.
        const lx2 = x - lx;
        const ly2 = y - ly;
        const lw = Math.exp(-(lx2 * lx2 + ly2 * ly2) / (glowR * glowR)) * breath;
        r += 150 * lw;
        g += 70 * lw;
        bl += 14 * lw;
        // The thread where two cells meet.
        const e = 1 - clamp((b - a) / edgeW, 0, 1);
        const et = e * e * (3 - 2 * e);
        r += (70 + 130 * lw) * et * 0.55;
        g += (110 + 60 * lw) * et * 0.55;
        bl += (170 - 70 * lw) * et * 0.55;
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

    // A small pale point at each tree, and a brighter one at the lantern.
    ctx.fillStyle = 'rgba(150, 185, 240, 0.38)';
    ctx.beginPath();
    for (let i = 1; i < SITES; i++) {
      ctx.moveTo(cx[i] + 1.7 * unit, cy[i]);
      ctx.arc(cx[i], cy[i], 1.7 * unit, 0, TAU);
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 214, 150, 0.95)';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.4 * unit, 0, TAU);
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
