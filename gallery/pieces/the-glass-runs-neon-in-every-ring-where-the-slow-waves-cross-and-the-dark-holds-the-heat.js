// The Glass Runs Neon in Every Ring Where the Slow Waves Cross and the Dark Holds the Heat: wave interference from several moving
// sources, read as molten glass, in neon colours on near black. Wave interference is what happens when ripples from more than one source
// share the same surface: where two crests meet they add up into a taller crest, and where a crest meets a trough they cancel, so the
// surface settles into a pattern of rings, spokes and nodes that none of the sources made alone. Here five sources drift slowly along
// looping paths and each sends out circular waves, and every pixel is the sum of what reaches it. The sum is drawn as contour lines, like
// the flowing edges of poured glass: thin neon lines of magenta, violet, electric blue, cyan, lime and orange glow at each level of the
// sum, over a deep, dim colour that fills the space between, so the figure is lit along its edges and dark in its depths.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8484;
  const CYCLE = 280;
  const SOURCES = 5;
  const CELL = 3; // css pixels per simulated pixel
  const RAMP = Gallery.createRamp([[6, 3, 16], [74, 10, 170], [255, 36, 190], [30, 140, 255], [34, 238, 255], [150, 255, 70], [255, 126, 40], [255, 36, 190], [74, 10, 170], [6, 3, 16]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let small = null;
  let sctx = null;
  let img = null;
  let src = [];
  let front = null;
  let k = 0.1;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cell = CELL * unit;
    gw = Math.ceil(w / cell);
    gh = Math.ceil(h / cell);
    small = document.createElement('canvas');
    small.width = gw;
    small.height = gh;
    sctx = small.getContext('2d');
    img = sctx.createImageData(gw, gh);
    k = TAU / (52 * unit);
    src = [];
    for (let i = 0; i < SOURCES; i++) {
      src.push({
        ax: rng.range(0.18, 0.4), ay: rng.range(0.15, 0.36),
        fx: rng.range(0.018, 0.04), fy: rng.range(0.018, 0.04),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        cx: rng.range(0.3, 0.7), cy: rng.range(0.35, 0.65),
        a: rng.range(0.8, 1.1), w: rng.range(0.9, 1.4),
      });
    }
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(3, 2, 6, 0)');
      v.addColorStop(1, 'rgba(3, 2, 6, 0.75)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const n = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < n; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    const cell = CELL * unit;
    const sx = new Float32Array(SOURCES);
    const sy = new Float32Array(SOURCES);
    for (let i = 0; i < SOURCES; i++) {
      const s = src[i];
      sx[i] = (s.cx + s.ax * Math.sin(time * s.fx * TAU + s.px)) * w / cell;
      sy[i] = (s.cy + s.ay * Math.sin(time * s.fy * TAU + s.py)) * h / cell;
    }
    const kk = k * cell;
    const wt = time * 1.15;
    const data = img.data;
    const falloff = 1 / (260 * unit / cell);
    let p = 0;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let sum = 0;
        for (let i = 0; i < SOURCES; i++) {
          const dx = x - sx[i];
          const dy = y - sy[i];
          const d = Math.sqrt(dx * dx + dy * dy);
          sum += src[i].a * Math.cos(kk * d - wt * src[i].w) / (1 + d * falloff);
        }
        // Contour lines at each level of the sum, over a dim fill.
        const u = sum * 1.1;
        const e = 1 - Math.abs(Math.sin(u * Math.PI));
        const line = e * e * e * e * e * e;
        let f = u * 0.16 + time * 0.012;
        f -= Math.floor(f);
        const ci = ((f * 255) | 0) * 3;
        const lv = 0.1 + 1.0 * line;
        data[p] = Math.min(255, RAMP[ci] * lv);
        data[p + 1] = Math.min(255, RAMP[ci + 1] * lv);
        data[p + 2] = Math.min(255, RAMP[ci + 2] * lv);
        data[p + 3] = 255;
        p += 4;
      }
    }
    sctx.putImageData(img, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, gw * cell, gh * cell);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
