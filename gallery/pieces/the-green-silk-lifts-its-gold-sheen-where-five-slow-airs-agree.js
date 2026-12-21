// The Green Silk Lifts Its Gold Sheen Where Five Slow Airs Agree: wave interference from several moving sources,
// read as a silk scarf in slow air, in muted greens and gold. Wave interference is what happens where rings of
// waves from several sources overlap: they add, so the surface rises where crests meet and sinks where a crest
// meets a trough. Here five sources drift slowly on wide loops, some of them out beyond the edges of the window,
// and each sends out very long, soft circular waves. The sum is read as the height of a cloth, and the cloth is lit
// like satin: a muted green body, darker in the folds and paler on the faces turned toward the light, with a
// narrow gold sheen along the ridges that catch the lamp. As the sources move, the folds drift, merge and
// part, as a scarf does in slow air, with no hard line anywhere in the picture.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9393;
  const SOURCES = 5;
  const FIELD_CELLS = 72000;
  const WAVELENGTH = 0.2; // shorter sides
  const SPEED = 0.016; // shorter sides a second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // The light, and the half way vector for the sheen.
  const LX = -0.5;
  const LY = -0.6;
  const LZ = 0.62;
  const LL = Math.hypot(LX, LY, LZ);
  const lx = LX / LL;
  const ly = LY / LL;
  const lz = LZ / LL;
  const HL = Math.hypot(lx, ly, lz + 1);
  const hx = lx / HL;
  const hy = ly / HL;
  const hz = (lz + 1) / HL;

  let w = 0;
  let h = 0;
  let short = 1;
  let fw = 0;
  let fh = 0;
  let field = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let sources = [];
  const sx = new Float64Array(SOURCES);
  const sy = new Float64Array(SOURCES);

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    const grid = Gallery.gridForBudget(FIELD_CELLS, size, 24);
    fw = grid.width;
    fh = grid.height;
    field = new Float32Array(fw * fh);
    const pixels = Gallery.createPixelBuffer(fw, fh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    sources = [];
    for (let k = 0; k < SOURCES; k++) {
      sources.push({
        cx: rng.range(-0.1, 1.1), cy: rng.range(-0.1, 1.1),
        ax: rng.range(0.15, 0.4), ay: rng.range(0.15, 0.35),
        fx: rng.range(0.01, 0.024), fy: rng.range(0.01, 0.024),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        phase: rng.range(0, TAU),
        amp: rng.range(0.7, 1.0),
      });
    }
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, short * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(6, 10, 6, 0)');
    g.addColorStop(1, 'rgba(6, 10, 6, 0.5)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function draw(ctx, size, dt, time) {
    const wavelength = WAVELENGTH * short;
    const k = TAU / wavelength;
    const omega = TAU * (SPEED * short) / wavelength;
    for (let s = 0; s < SOURCES; s++) {
      const o = sources[s];
      sx[s] = w * (o.cx + o.ax * Math.sin(time * o.fx * TAU + o.px));
      sy[s] = h * (o.cy + o.ay * Math.sin(time * o.fy * TAU + o.py));
    }
    const cw = w / fw;
    const ch = h / fh;
    // The height of the cloth: the sum of the waves.
    let i = 0;
    for (let y = 0; y < fh; y++) {
      const py = (y + 0.5) * ch;
      for (let x = 0; x < fw; x++) {
        const px = (x + 0.5) * cw;
        let sum = 0;
        for (let s = 0; s < SOURCES; s++) {
          const dx = px - sx[s];
          const dy = py - sy[s];
          sum += sources[s].amp * Math.cos(k * Math.sqrt(dx * dx + dy * dy) - omega * time - sources[s].phase);
        }
        field[i++] = sum / SOURCES;
      }
    }
    // Lit like satin.
    const d = image.data;
    const slopeScale = (1.1 / k);
    for (let y = 0; y < fh; y++) {
      const ya = Math.max(0, y - 1);
      const yb = Math.min(fh - 1, y + 1);
      for (let x = 0; x < fw; x++) {
        const xa = Math.max(0, x - 1);
        const xb = Math.min(fw - 1, x + 1);
        const dhx = (field[y * fw + xb] - field[y * fw + xa]) / ((xb - xa) * cw);
        const dhy = (field[yb * fw + x] - field[ya * fw + x]) / ((yb - ya) * ch);
        let nx = -dhx * slopeScale;
        let ny = -dhy * slopeScale;
        const nl = Math.sqrt(nx * nx + ny * ny + 1);
        nx /= nl; ny /= nl;
        const nz = 1 / nl;
        const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
        const spec = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 36);
        const body = Math.pow(diff, 1.2);
        const o = (y * fw + x) * 4;
        d[o] = 22 + 112 * body + 150 * spec;
        d[o + 1] = 34 + 136 * body + 112 * spec;
        d[o + 2] = 28 + 96 * body + 44 * spec;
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
