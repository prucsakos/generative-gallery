// The Reef Folds Its Ivory Walls Around a Hundred Indigo Polyps and the Tide Moves Each One: a Voronoi diagram that slowly
// shifts, read as a coral reef, in ivory lines on deep indigo. A Voronoi diagram divides the window into regions, one
// around each of a set of seed points, so that every spot belongs to the seed nearest to it, and the walls between
// regions are the spots equally near two seeds. Here a hundred and ten seeds drift slowly on small looping paths, so the
// walls slide and fold, and each seed also swells and shrinks a little, which bends the walls into the curved, branching
// seams of brain coral. Each region is deep indigo, paler and warmer near its seed like the mouth of a polyp, and the
// walls between them are drawn in fine ivory lines with a soft glow.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1212;
  const SITES = 110;
  const BUDGET = 190000;
  const BLOCK = 8; // cells per block for the candidate search
  const LINE = 3.2; // wall width, in pixels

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
  const sw = new Float32Array(SITES);
  let cand = null; // candidate site indices per block
  let candCount = null;
  let bw = 0;
  let bh = 0;
  let tint = new Float32Array(SITES * 3);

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
    bw = Math.ceil(gw / BLOCK);
    bh = Math.ceil(gh / BLOCK);
    cand = new Int16Array(bw * bh * SITES);
    candCount = new Uint16Array(bw * bh);
    // Jittered grid of seeds so the cells are fairly even.
    sites = [];
    const cols = Math.round(Math.sqrt(SITES * (w / h)));
    const rows = Math.ceil(SITES / cols);
    for (let k = 0; k < SITES; k++) {
      const c = k % cols;
      const r = Math.floor(k / cols);
      sites.push({
        bx: (c + 0.5 + rng.range(-0.4, 0.4)) / cols * w,
        by: (r + 0.5 + rng.range(-0.4, 0.4)) / rows * h,
        ax: rng.range(0.02, 0.07) * short, ay: rng.range(0.02, 0.07) * short,
        fx: rng.range(0.012, 0.03), fy: rng.range(0.012, 0.03),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        w0: rng.range(0.0, 0.035) * short, wa: rng.range(0.01, 0.03) * short,
        wf: rng.range(0.02, 0.05), wp: rng.range(0, TAU),
        hue: rng.next(),
      });
      tint[k * 3] = 0;
    }
    for (let k = 0; k < SITES; k++) {
      // Indigo with a little variation toward blue and toward violet.
      const t = sites[k].hue;
      tint[k * 3] = 22 + 16 * t;
      tint[k * 3 + 1] = 20 + 12 * (1 - t);
      tint[k * 3 + 2] = 78 + 30 * (1 - t);
    }
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, short * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(5, 4, 20, 0)');
    g.addColorStop(1, 'rgba(5, 4, 20, 0.6)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function draw(ctx, size, dt, time) {
    for (let k = 0; k < SITES; k++) {
      const o = sites[k];
      sx[k] = o.bx + o.ax * Math.sin(time * o.fx * TAU + o.px);
      sy[k] = o.by + o.ay * Math.sin(time * o.fy * TAU + o.py);
      sw[k] = o.w0 + o.wa * Math.sin(time * o.wf * TAU + o.wp);
    }
    const cw = w / gw;
    const ch = h / gh;
    const hd = Math.hypot(cw, ch) * BLOCK * 0.5;
    // For each block, the sites that could be nearest anywhere inside it.
    for (let by = 0; by < bh; by++) {
      for (let bx = 0; bx < bw; bx++) {
        const cx = (bx * BLOCK + BLOCK / 2) * cw;
        const cy = (by * BLOCK + BLOCK / 2) * ch;
        let best = 1e9;
        const base = (by * bw + bx) * SITES;
        for (let k = 0; k < SITES; k++) {
          const dx = cx - sx[k];
          const dy = cy - sy[k];
          const m = Math.sqrt(dx * dx + dy * dy) - sw[k];
          if (m < best) best = m;
        }
        let n = 0;
        const limit = best + 2 * hd + LINE * 2;
        for (let k = 0; k < SITES; k++) {
          const dx = cx - sx[k];
          const dy = cy - sy[k];
          const m = Math.sqrt(dx * dx + dy * dy) - sw[k];
          if (m <= limit) cand[base + n++] = k;
        }
        candCount[by * bw + bx] = n;
      }
    }

    const d = image.data;
    const ivory = [244, 236, 214];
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
        let d1 = 0;
        let u1x = 0;
        let u1y = 0;
        let u2x = 0;
        let u2y = 0;
        for (let i = 0; i < n; i++) {
          const k = cand[base + i];
          const dx = px - sx[k];
          const dy = py - sy[k];
          const dist = Math.sqrt(dx * dx + dy * dy);
          const m = dist - sw[k];
          if (m < m1) { m2 = m1; u2x = u1x; u2y = u1y; m1 = m; k1 = k; d1 = dist; u1x = dx / dist; u1y = dy / dist; }
          else if (m < m2) { m2 = m; u2x = dx / dist; u2y = dy / dist; }
        }
        // Region colour: indigo, lighter and warmer toward the seed like a polyp mouth.
        const glow = Math.max(0, 1 - d1 / (short * 0.09));
        const g2 = glow * glow;
        let r = tint[k1 * 3] * (0.55 + 0.7 * g2) + 40 * g2;
        let g = tint[k1 * 3 + 1] * (0.55 + 0.7 * g2) + 34 * g2;
        let bl = tint[k1 * 3 + 2] * (0.6 + 0.55 * g2) + 20 * g2;
        // Ivory wall where the two nearest seeds are almost equally near.
        // Turn the gap into a true distance from the wall, so walls keep an even width where they flare.
        const gl = Math.hypot(u1x - u2x, u1y - u2y);
        const gap = (m2 - m1) / (gl > 0.35 ? gl : 0.35);
        let a = 1 - gap / (LINE * unit);
        a = a < 0 ? 0 : a > 1 ? 1 : a;
        a = a * a * (3 - 2 * a);
        // A wider, fainter glow beside the wall.
        let halo = 1 - gap / (LINE * unit * 5);
        halo = halo < 0 ? 0 : halo;
        r += 30 * halo * halo; g += 28 * halo * halo; bl += 40 * halo * halo;
        const o = (y * gw + x) * 4;
        d[o] = r + (ivory[0] - r) * a * 0.92;
        d[o + 1] = g + (ivory[1] - g) * a * 0.92;
        d[o + 2] = bl + (ivory[2] - bl) * a * 0.92;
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

    // The mouth of each polyp: a small ivory point.
    ctx.fillStyle = 'rgba(244, 236, 214, 0.75)';
    ctx.beginPath();
    for (let k = 0; k < SITES; k++) {
      ctx.moveTo(sx[k] + 1.6 * unit, sy[k]);
      ctx.arc(sx[k], sy[k], 1.6 * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
