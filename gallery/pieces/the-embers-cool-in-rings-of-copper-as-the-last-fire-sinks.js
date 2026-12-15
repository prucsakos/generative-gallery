// The Embers Cool in Rings of Copper as the Last Fire Sinks: wave interference from several moving
// sources, read as embers in a dying fire. Six sources drift on slow, looping paths. Each sends out
// circular waves, and at every point of the window the waves are added: where crests meet crests the
// sum is high and where crest meets trough it cancels, so the sources draw a shifting lattice of
// rings and hyperbolae. The sum is read as heat. Its peaks glow as brushed copper, its middle is
// burgundy, its troughs are plum on near black, and a fine horizontal grain, like brushed metal,
// runs through the copper. Over the length of a cycle the fire sinks: the waves lose strength, the
// copper goes out ring by ring and only the burgundy glow is left.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 6161;
  const SOURCES = 6;
  const GRID_LONG = 360; // cells along the longer side of the field
  const SPEED = 0.5; // wave phase speed, radians per second times 1/ (wavelength unit)
  const SINK_SECONDS = 200; // the fire has sunk by this time

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let field = null;
  let fctx = null;
  let image = null;
  let pixels = null;
  let sources = [];
  let grain = null;
  let veil = null;
  let lut = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  // Heat 0..1 to colour: near black, plum, burgundy, copper, bright copper.
  const STOPS = [
    [0.0, [6, 3, 8]],
    [0.22, [34, 10, 40]],
    [0.42, [92, 16, 52]],
    [0.62, [150, 32, 44]],
    [0.8, [196, 98, 52]],
    [0.93, [232, 150, 88]],
    [1.0, [255, 212, 156]],
  ];
  function buildLut() {
    const out = new Uint32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const t = i / 1023;
      let k = 0;
      while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
      const a = STOPS[k];
      const b = STOPS[k + 1];
      const f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
      const r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * f);
      const g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * f);
      const bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * f);
      out[i] = 0xff000000 | (bl << 16) | (g << 8) | r;
    }
    return out;
  }

  function layer(ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    return { canvas: canvas, ctx: c };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const long = Math.max(w, h);
    gw = Math.round((w / long) * GRID_LONG);
    gh = Math.round((h / long) * GRID_LONG);
    field = document.createElement('canvas');
    field.width = gw;
    field.height = gh;
    fctx = field.getContext('2d');
    image = fctx.createImageData(gw, gh);
    pixels = new Uint32Array(image.data.buffer);
    lut = buildLut();

    // Each source orbits a home point on a slow ellipse, in cells.
    sources = [];
    for (let i = 0; i < SOURCES; i++) {
      sources.push({
        hx: gw * rng.range(0.15, 0.85),
        hy: gh * rng.range(0.15, 0.85),
        ax: gw * rng.range(0.08, 0.22),
        ay: gh * rng.range(0.08, 0.22),
        fx: rng.range(0.012, 0.03),
        fy: rng.range(0.012, 0.03),
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        k: rng.range(0.16, 0.27), // wave number, radians per cell
        w: rng.range(0.8, 1.5), // angular speed
        ph: rng.range(0, TAU),
      });
    }

    // A fine horizontal grain: one brightness factor per row, like brushed metal.
    grain = new Float32Array(gh);
    let g = 0;
    for (let y = 0; y < gh; y++) {
      g = g * 0.55 + rng.range(-1, 1) * 0.45;
      grain[y] = 1 + g * 0.1;
    }

    const v = layer(ctx);
    const grad = v.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(3, 1, 4, 0.7)');
    v.ctx.fillStyle = grad;
    v.ctx.fillRect(0, 0, w, h);
    veil = v.canvas;
  }

  function draw(ctx, size, dt, time) {
    // The fire sinks: strength falls, with a slow uneven flicker.
    const sink = clamp(1 - time / SINK_SECONDS, 0, 1);
    const strength = 0.3 + 0.7 * sink * sink;
    const flicker = 1 + 0.05 * Math.sin(time * 1.7) * Math.sin(time * 0.63);

    const n = sources.length;
    const sx = new Float32Array(n);
    const sy = new Float32Array(n);
    const sp = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = sources[i];
      sx[i] = s.hx + s.ax * Math.sin(time * s.fx * TAU + s.px);
      sy[i] = s.hy + s.ay * Math.sin(time * s.fy * TAU * 1.3 + s.py);
      sp[i] = time * s.w * SPEED * 2 + s.ph;
    }

    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      const gr = grain[y];
      for (let x = 0; x < gw; x++) {
        let sum = 0;
        for (let i = 0; i < n; i++) {
          const dx = x - sx[i];
          const dy = y - sy[i];
          const d = Math.sqrt(dx * dx + dy * dy);
          // Waves thin out with distance, so each source has a reach.
          sum += Math.cos(sources[i].k * d - sp[i]) / (1 + d * 0.012);
        }
        // sum is about -n..n; map to 0..1, then sharpen the crests so they read as embers.
        let a = 0.5 + sum / (n * 0.9);
        a = clamp(a, 0, 1);
        a = a * a * a * (1.9 - 0.9 * a); // sharpened, smooth: only the crests glow copper
        let heat = a * strength * flicker;
        // The grain shows in the bright part only.
        heat *= 1 + (gr - 1) * clamp((heat - 0.45) * 3, 0, 1);
        pixels[row + x] = lut[clamp((heat * 1023) | 0, 0, 1023)];
      }
    }
    fctx.putImageData(image, 0, 0);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(field, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
