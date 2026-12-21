// The Frost Cracks the Blue Pane into a Hundred Cold Panes and One Lamp Burns Behind Them: a Voronoi diagram that slowly shifts,
// read as frost on a window, in deep blues with one warm accent. A Voronoi diagram divides the window into regions, one
// around each of a set of seed points, so that every spot belongs to the seed nearest to it, and the walls between regions
// are the spots equally near two seeds. Here about a hundred and thirty seeds are scattered thickly near the frame and thinly
// in the middle, like frost that gathers at the cold edge of a pane, and each drifts slowly on a small looping path, so the
// cracks between the regions slide and change angle. Every region is a facet of deep blue, shaded from one side to the other
// like a tilted pane of ice and paler along its rim, and the walls are fine lines of pale ice blue. One region, near the
// middle, is lit amber from within, like a lamp seen through the glass, and the cracks around it are warm.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2323;
  const SITES = 130;
  const BUDGET = 190000;
  const BLOCK = 8; // cells per block for the candidate search
  const LINE = 1.5; // wall width, in pixels

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let gw = 0;
  let gh = 0;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let sites = [];
  const sx = new Float32Array(SITES);
  const sy = new Float32Array(SITES);
  let cand = null;
  let candCount = null;
  let bw = 0;
  let bh = 0;
  let tint = new Float32Array(SITES * 3);
  let lamp = 0;
  let dither = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    // A fixed fine noise, added to the colours so the slow gradients do not break into visible bands.
    dither = new Float32Array(gw * gh);
    for (let i = 0; i < dither.length; i++) dither[i] = (rng.next() + rng.next() - 1) * 3.2;
    bw = Math.ceil(gw / BLOCK);
    bh = Math.ceil(gh / BLOCK);
    cand = new Int16Array(bw * bh * SITES);
    candCount = new Uint16Array(bw * bh);

    // Seeds by dart throwing: the minimum gap is small near the frame and large in the middle.
    const pts = [];
    const area = w * h;
    const base = Math.sqrt(area / SITES);
    let tries = 0;
    let shrink = 1;
    while (pts.length < SITES) {
      const x = rng.next() * w;
      const y = rng.next() * h;
      const ex = Math.min(x, w - x) / (w * 0.5);
      const ey = Math.min(y, h - y) / (h * 0.5);
      const edge = Math.min(ex, ey); // 0 at the frame, 1 in the middle
      const gap = base * (0.55 + 0.75 * Math.sqrt(edge)) * shrink;
      let ok = true;
      for (let i = 0; i < pts.length; i++) {
        const dx = pts[i].x - x;
        const dy = pts[i].y - y;
        if (dx * dx + dy * dy < gap * gap) { ok = false; break; }
      }
      if (ok) pts.push({ x: x, y: y });
      if (++tries % 4000 === 0) shrink *= 0.93;
    }
    sites = [];
    for (let k = 0; k < SITES; k++) {
      let near = 1e9;
      for (let j = 0; j < SITES; j++) {
        if (j === k) continue;
        near = Math.min(near, Math.hypot(pts[k].x - pts[j].x, pts[k].y - pts[j].y));
      }
      const amp = near * rng.range(0.12, 0.26);
      const ang = rng.range(0, TAU);
      sites.push({
        bx: pts[k].x, by: pts[k].y,
        ax: amp * Math.cos(ang), ay: amp * Math.sin(ang),
        bxs: amp * rng.range(0.4, 0.9), bys: amp * rng.range(0.4, 0.9),
        fx: rng.range(0.012, 0.03), fy: rng.range(0.012, 0.03),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        // the direction in which the facet of this region is shaded, and how strongly
        sdx: Math.cos(rng.range(0, TAU)), sdy: Math.sin(rng.range(0, TAU)),
        tone: rng.next(),
        tilt: rng.range(0.35, 1),
        reach: near * 0.75,
      });
    }
    // The lamp: the region whose seed is nearest a point a little off the middle.
    const lx = w * rng.range(0.42, 0.6);
    const ly = h * rng.range(0.4, 0.56);
    let best = 1e12;
    for (let k = 0; k < SITES; k++) {
      const dd = (sites[k].bx - lx) * (sites[k].bx - lx) + (sites[k].by - ly) * (sites[k].by - ly);
      if (dd < best) { best = dd; lamp = k; }
    }
    for (let k = 0; k < SITES; k++) {
      const t = sites[k].tone;
      tint[k * 3] = 6 + 14 * t;
      tint[k * 3 + 1] = 18 + 30 * t;
      tint[k * 3 + 2] = 52 + 62 * t;
    }
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, short * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(2, 6, 20, 0)');
    g.addColorStop(1, 'rgba(2, 6, 20, 0.6)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function draw(ctx, size, dt, time) {
    for (let k = 0; k < SITES; k++) {
      const o = sites[k];
      sx[k] = o.bx + o.ax * Math.sin(time * o.fx * TAU + o.px) + o.bxs * Math.sin(time * o.fy * 0.6 * TAU + o.py);
      sy[k] = o.by + o.ay * Math.sin(time * o.fy * TAU + o.py) + o.bys * Math.sin(time * o.fx * 0.6 * TAU + o.px);
    }
    const cw = w / gw;
    const ch = h / gh;
    const hd = Math.hypot(cw, ch) * BLOCK * 0.5;
    for (let by = 0; by < bh; by++) {
      for (let bx = 0; bx < bw; bx++) {
        const cx = (bx * BLOCK + BLOCK / 2) * cw;
        const cy = (by * BLOCK + BLOCK / 2) * ch;
        let best = 1e9;
        const base = (by * bw + bx) * SITES;
        for (let k = 0; k < SITES; k++) {
          const dx = cx - sx[k];
          const dy = cy - sy[k];
          const m = dx * dx + dy * dy;
          if (m < best) best = m;
        }
        best = Math.sqrt(best);
        let n = 0;
        const limit = best + 2 * hd + short * 0.16; // reaches as far as the pale rim of a facet, so its distance to the wall is right
        for (let k = 0; k < SITES; k++) {
          const dx = cx - sx[k];
          const dy = cy - sy[k];
          if (Math.sqrt(dx * dx + dy * dy) <= limit) cand[base + n++] = k;
        }
        candCount[by * bw + bx] = n;
      }
    }

    const d = image.data;
    const breathe = 0.88 + 0.12 * Math.sin(time * 0.35);
    for (let y = 0; y < gh; y++) {
      const py = (y + 0.5) * ch;
      const brow = ((y / BLOCK) | 0) * bw;
      for (let x = 0; x < gw; x++) {
        const px = (x + 0.5) * cw;
        const b = brow + ((x / BLOCK) | 0);
        const base = b * SITES;
        const n = candCount[b];
        let m1 = 1e9;
        let m2 = 1e9;
        let k1 = 0;
        let k2 = 0;
        let u1x = 0;
        let u1y = 0;
        let u2x = 0;
        let u2y = 0;
        let ox = 0;
        let oy = 0;
        for (let i = 0; i < n; i++) {
          const k = cand[base + i];
          const dx = px - sx[k];
          const dy = py - sy[k];
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < m1) { m2 = m1; k2 = k1; u2x = u1x; u2y = u1y; m1 = dist; k1 = k; u1x = dx / dist; u1y = dy / dist; ox = dx; oy = dy; }
          else if (dist < m2) { m2 = dist; k2 = k; u2x = dx / dist; u2y = dy / dist; }
        }
        const s = sites[k1];
        const gl = Math.hypot(u1x - u2x, u1y - u2y);
        const gap = (m2 - m1) / (gl > 0.35 ? gl : 0.35); // true distance to the wall
        // The facet: shaded across the region in its own direction, paler toward the rim.
        const across = (ox * s.sdx + oy * s.sdy) / s.reach;
        const shade = 0.78 + 0.32 * s.tilt * across;
        let rim = 1 - gap / (short * 0.07);
        rim = rim < 0 ? 0 : rim;
        rim = rim * rim;
        let r = tint[k1 * 3] * shade + 26 * rim;
        let g = tint[k1 * 3 + 1] * shade + 52 * rim;
        let bl = tint[k1 * 3 + 2] * shade + 70 * rim;
        // The lamp: amber from the middle of its region, falling to deep rust at the rim.
        let wr = 206;
        let wg = 228;
        let wb = 246;
        if (k1 === lamp) {
          const glow = Math.max(0, 1 - m1 / (s.reach * 1.1));
          const q = glow * glow * breathe;
          r = 96 * shade + 190 * q + 60 * rim;
          g = 40 * shade + 110 * q + 28 * rim;
          bl = 26 * shade + 24 * q + 10 * rim;
        }
        if (k1 === lamp || k2 === lamp) { wr = 255; wg = 206; wb = 140; }
        let a = 1 - gap / (LINE * unit);
        a = a < 0 ? 0 : a > 1 ? 1 : a;
        a = a * a * (3 - 2 * a);
        // A wider, fainter glow beside the wall.
        let halo = 1 - gap / (LINE * unit * 6);
        halo = halo < 0 ? 0 : halo;
        halo = halo * halo * 0.28;
        const o = (y * gw + x) * 4;
        const dn = dither[y * gw + x];
        r += dn; g += dn; bl += dn;
        r += (wr - r) * halo; g += (wg - g) * halo; bl += (wb - bl) * halo;
        d[o] = r + (wr - r) * a * 0.9;
        d[o + 1] = g + (wg - g) * a * 0.9;
        d[o + 2] = bl + (wb - bl) * a * 0.9;
        d[o + 3] = 255;
      }
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
