// The Storm Gathers Its Lilac Rings from Seven Quiet Centres Over the Pale Sea: wave interference from several
// moving sources, read as a storm gathering, in pastel colours on a pale background. Wave interference is
// what happens where rings of waves from several sources overlap: they add, so the surface rises where crests
// meet and falls where a crest meets a trough. Here seven sources start far out near the edges of the window
// and wake one after another; each sends out circular waves, and the sources drift in toward the middle while the
// waves grow stronger and their wavelength shortens. At first the sheet is almost blank cream; as the sources
// close in, the rings cross into a tightening lattice of powder blue, lilac, peach and rose that deepens, as a
// storm does, from a faint swell to a crowded, restless sea.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8080;
  const SOURCES = 7;
  const FIELD_CELLS = 60000;
  const BUILD = 120; // seconds the storm takes to gather
  const SPEED = 0.04; // wave speed, shorter sides a second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // The colour ramp from trough to crest: lavender, powder blue, cream, peach, rose.
  const STOPS = [
    [168, 168, 220],
    [190, 214, 238],
    [248, 244, 236],
    [246, 208, 190],
    [232, 164, 182],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    for (let c = 0; c < 3; c++) RAMP[i * 3 + c] = STOPS[k][c] + (STOPS[k + 1][c] - STOPS[k][c]) * f;
  }

  let w = 0;
  let h = 0;
  let short = 1;
  let fw = 0;
  let fh = 0;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let sources = [];
  const sx = new Float64Array(SOURCES);
  const sy = new Float64Array(SOURCES);
  const sa = new Float64Array(SOURCES);

  function smooth(x) {
    const u = Math.max(0, Math.min(1, x));
    return u * u * (3 - 2 * u);
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    const grid = Gallery.gridForBudget(FIELD_CELLS, size, 24);
    fw = grid.width;
    fh = grid.height;
    const pixels = Gallery.createPixelBuffer(fw, fh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    const off = rng.range(0, TAU);
    sources = [];
    for (let k = 0; k < SOURCES; k++) {
      sources.push({
        angle: off + (k / SOURCES) * TAU + rng.range(-0.25, 0.25),
        far: rng.range(0.62, 0.8),
        near: rng.range(0.08, 0.26),
        swing: rng.range(0.03, 0.08),
        rate: rng.range(0.02, 0.05),
        ph: rng.range(0, TAU),
        phase: rng.range(0, TAU),
        wake: k * 11,
      });
    }
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, short * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(250, 246, 238, 0)');
    g.addColorStop(1, 'rgba(250, 246, 238, 0.55)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function draw(ctx, size, dt, time) {
    const gather = smooth(time / BUILD);
    const wavelength = short * (0.3 - 0.13 * gather);
    const k = TAU / wavelength;
    const omega = TAU * (SPEED * short) / wavelength;
    const reach = Math.hypot(w, h) * 0.5;
    let total = 0;
    for (let s = 0; s < SOURCES; s++) {
      const o = sources[s];
      const r = reach * (o.far + (o.near - o.far) * gather);
      const wob = short * o.swing * Math.sin(time * o.rate * TAU + o.ph);
      sx[s] = w / 2 + Math.cos(o.angle + time * 0.01) * r + Math.cos(o.ph) * wob;
      sy[s] = h / 2 + Math.sin(o.angle + time * 0.01) * r * 0.8 + Math.sin(o.ph) * wob;
      sa[s] = smooth((time - o.wake) / 18);
      total += sa[s];
    }
    total = Math.max(total, 0.6);
    // Strength of the pattern: a faint swell at first, a crowded sea at the end.
    const strength = 0.22 + 0.78 * gather;

    const d = image.data;
    const cw = w / fw;
    const ch = h / fh;
    let i = 0;
    for (let y = 0; y < fh; y++) {
      const py = (y + 0.5) * ch;
      for (let x = 0; x < fw; x++) {
        const px = (x + 0.5) * cw;
        let sum = 0;
        for (let s = 0; s < SOURCES; s++) {
          if (sa[s] < 0.001) continue;
          const dx = px - sx[s];
          const dy = py - sy[s];
          sum += sa[s] * Math.cos(k * Math.sqrt(dx * dx + dy * dy) - omega * time - sources[s].phase);
        }
        let v = (sum / total) * strength * 1.5;
        v = v > 1 ? 1 : v < -1 ? -1 : v;
        const idx = ((v + 1) * 127.5) | 0;
        const o = i * 4;
        d[o] = RAMP[idx * 3];
        d[o + 1] = RAMP[idx * 3 + 1];
        d[o + 2] = RAMP[idx * 3 + 2];
        d[o + 3] = 255;
        i++;
      }
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
