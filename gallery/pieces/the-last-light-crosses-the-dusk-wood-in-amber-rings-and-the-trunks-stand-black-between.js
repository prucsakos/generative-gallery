// The Last Light Crosses the Dusk Wood in Amber Rings and the Trunks Stand Black Between: wave interference from several moving sources, read as a
// forest at dusk, in amber and rose fading into black. Each source sends out rings, like a stone dropped in water; where two rings meet, crest on
// crest, they add up and shine, and where crest meets trough they cancel and go dark. Seven sources drift slowly sideways along a line near the
// horizon, and the rings are stretched tall, so the bright and dark meeting lines are not circles but long upright bars of light, like the last
// sun slanting between trunks. The colour follows the height of the combined wave, from black through plum and rose to amber, and the light is
// strongest near the horizon and fades into black above and below. In front stand the trunks themselves, black and tapering, each with a thin rim
// of rose on the side the light comes from.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7272;
  const CYCLE = 300;
  const SOURCES = 7;
  const WAVELENGTH = 62; // px at unit 1
  const SQUASH = 0.3; // how much vertical distance counts, so the rings stand tall
  const SPEED = 0.7; // radians per second the waves travel
  const BUDGET = 52000; // samples in the wave field
  const RAMP = [[3, 1, 4], [30, 8, 28], [92, 20, 50], [190, 54, 82], [240, 110, 98], [252, 176, 96], [255, 226, 160]];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const ramp = Gallery.createRamp(RAMP);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let buffer = null;
  let pixels = null;
  let front = null;
  let shade = null;
  let src = [];
  let sx = null;
  let sy = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    const grid = Gallery.gridForBudget(BUDGET, size, 40);
    cols = grid.width;
    rows = grid.height;
    buffer = Gallery.createPixelBuffer(cols, rows);
    pixels = new Uint32Array(buffer.image.data.buffer);
    src = [];
    for (let i = 0; i < SOURCES; i++) {
      src.push({
        home: (i + 0.5) / SOURCES, drift: rng.range(0.03, 0.08), px: rng.range(0, TAU), reach: rng.range(0.05, 0.11),
        dy: rng.range(-0.08, 0.08), phase: rng.range(0, TAU),
      });
    }
    sx = new Float32Array(SOURCES);
    sy = new Float32Array(SOURCES);
    // The light's strength down the window: strongest near the horizon, fading above and below.
    shade = new Float32Array(rows);
    for (let j = 0; j < rows; j++) {
      const v = (j + 0.5) / rows;
      const d = (v - 0.58) / 0.36;
      shade[j] = Math.exp(-d * d);
    }
    front = Gallery.layer(ctx, function (c) {
      // The trunks: tapering black bars, with a thin rose rim on the left, where the light comes from.
      const trunks = Math.max(6, Math.round(w / 190));
      for (let k = 0; k < trunks; k++) {
        const cx = ((k + 0.5) / trunks) * w + rng.range(-0.4, 0.4) * (w / trunks);
        const base = rng.range(22, 48) * unit * (0.6 + (k % 3) * 0.35);
        const lean = rng.range(-0.02, 0.02) * h;
        const top = base * 0.55;
        c.fillStyle = 'rgba(2, 1, 3, 0.94)';
        c.beginPath();
        c.moveTo(cx - base + lean * 0.2, h + 4);
        c.lineTo(cx - top + lean, -4);
        c.lineTo(cx + top + lean, -4);
        c.lineTo(cx + base + lean * 0.2, h + 4);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(240, 110, 110, ' + rng.range(0.1, 0.26).toFixed(3) + ')';
        c.lineWidth = Math.max(1, 1.2 * unit);
        c.beginPath();
        c.moveTo(cx - base + lean * 0.2, h + 4);
        c.lineTo(cx - top + lean, -4);
        c.stroke();
      }
      Gallery.fillRadialFade(c, w / 2, h * 0.58, Math.min(w, h) * 0.4, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '255, 220, 200', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function draw(ctx, size, dt, time) {
    for (let i = 0; i < SOURCES; i++) {
      const s = src[i];
      sx[i] = w * (s.home + s.reach * Math.sin(s.drift * time * TAU + s.px));
      sy[i] = h * (0.58 + s.dy);
    }
    const k = TAU / (WAVELENGTH * unit);
    const reach = 420 * unit;
    const cw = w / cols;
    const ch = h / rows;
    let idx = 0;
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * ch;
      const sh = shade[j];
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * cw;
        let sum = 0;
        let norm = 0;
        for (let q = 0; q < SOURCES; q++) {
          const dx = x - sx[q];
          const dy = (y - sy[q]) * SQUASH;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const amp = 1 / (1 + dist / reach);
          sum += amp * Math.sin(k * dist - SPEED * time + src[q].phase);
          norm += amp;
        }
        const m = 0.5 + 0.5 * (sum / norm);
        const e = Math.pow(Math.min(1, Math.max(0, (m - 0.2) / 0.5)), 1.15) * (0.14 + 0.86 * sh);
        const c = (e * 255) | 0;
        pixels[idx++] = (255 << 24) | (ramp[c * 3 + 2] << 16) | (ramp[c * 3 + 1] << 8) | ramp[c * 3];
      }
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
