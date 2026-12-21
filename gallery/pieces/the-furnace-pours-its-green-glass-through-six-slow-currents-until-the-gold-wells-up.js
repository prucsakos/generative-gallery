// The Furnace Pours Its Green Glass Through Six Slow Currents Until the Gold Wells Up: wave interference from several
// moving sources, read as molten glass, in muted greens and gold. Wave interference is what happens where rings
// of waves from several sources overlap: they add, so the surface swells where crests meet and sinks where a
// crest meets a trough. Here six sources drift slowly across the window, each sending broad soft rings. The sum
// is read as the heat of a pool of glass: where the waves agree the glass is hottest and glows amber and pale gold,
// where they cancel it cools to bottle green and then to a deep, nearly black green. Faint contour lines mark each step
// of heat, as the strata in a cooling pour do, and a soft shine rides the swells, so the pool looks thick, slow and
// lit from within. As the sources drift, hot gold wells up, spreads, and sinks back into the green.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3131;
  const SOURCES = 6;
  const FIELD_CELLS = 70000;
  const WAVELENGTH = 0.3; // shorter sides
  const SPEED = 0.02; // shorter sides a second
  const STEPS = 7; // contour lines across the heat range

  // The heat ramp: near black green, bottle green, moss, amber, pale gold.
  const STOPS = [
    [12, 24, 18],
    [30, 66, 46],
    [88, 120, 70],
    [206, 150, 56],
    [250, 224, 150],
  ];
  const RAMP = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    const e = f * f * (3 - 2 * f);
    for (let c = 0; c < 3; c++) RAMP[i * 3 + c] = STOPS[k][c] + (STOPS[k + 1][c] - STOPS[k][c]) * e;
  }

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const LX = -0.45;
  const LY = -0.55;
  const LZ = 0.7;
  const LL = Math.hypot(LX, LY, LZ);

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
        cx: rng.range(0.05, 0.95), cy: rng.range(0.05, 0.95),
        ax: rng.range(0.12, 0.34), ay: rng.range(0.12, 0.3),
        fx: rng.range(0.008, 0.022), fy: rng.range(0.008, 0.022),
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
    const g = vc.createRadialGradient(w / 2, h / 2, short * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(4, 8, 5, 0)');
    g.addColorStop(1, 'rgba(4, 8, 5, 0.55)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function draw(ctx, size, dt, time) {
    const wavelength = WAVELENGTH * short;
    const k = TAU / wavelength;
    const omega = TAU * (SPEED * short) / wavelength;
    let total = 0;
    for (let s = 0; s < SOURCES; s++) {
      const o = sources[s];
      sx[s] = w * (o.cx + o.ax * Math.sin(time * o.fx * TAU + o.px));
      sy[s] = h * (o.cy + o.ay * Math.sin(time * o.fy * TAU + o.py));
      total += o.amp;
    }
    const cw = w / fw;
    const ch = h / fh;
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
        field[i++] = sum / total;
      }
    }
    const d = image.data;
    const slope = 1.3 / k;
    for (let y = 0; y < fh; y++) {
      const ya = Math.max(0, y - 1);
      const yb = Math.min(fh - 1, y + 1);
      for (let x = 0; x < fw; x++) {
        const xa = Math.max(0, x - 1);
        const xb = Math.min(fw - 1, x + 1);
        const f = field[y * fw + x];
        const dhx = (field[y * fw + xb] - field[y * fw + xa]) / ((xb - xa) * cw);
        const dhy = (field[yb * fw + x] - field[ya * fw + x]) / ((yb - ya) * ch);
        let nx = -dhx * slope;
        let ny = -dhy * slope;
        const nl = Math.sqrt(nx * nx + ny * ny + 1);
        nx /= nl; ny /= nl;
        const nz = 1 / nl;
        const diff = Math.max(0, (nx * LX + ny * LY + nz * LZ) / LL);
        const spec = Math.pow(diff, 14);
        // Heat from the sum of the waves, stretched so the whole ramp is used.
        let t = 0.5 + f * 1.25;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const idx = (t * 255) | 0;
        // Faint contour lines at each step of heat.
        const band = Math.abs((t * STEPS) % 1 - 0.5) * 2;
        const line = 1 - 0.2 * Math.max(0, (band - 0.85) / 0.15);
        const shade = (0.72 + 0.4 * diff) * line;
        const o = (y * fw + x) * 4;
        d[o] = RAMP[idx * 3] * shade + 60 * spec * t;
        d[o + 1] = RAMP[idx * 3 + 1] * shade + 52 * spec * t;
        d[o + 2] = RAMP[idx * 3 + 2] * shade + 24 * spec * t;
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
