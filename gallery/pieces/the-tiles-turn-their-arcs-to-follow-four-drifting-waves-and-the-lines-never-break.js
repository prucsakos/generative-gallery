// The Tiles Turn Their Arcs to Follow Four Drifting Waves and the Lines Never Break: Truchet tiles steered by wave interference. Neither
// technique does this alone. A Truchet tile is a square with two quarter-circle arcs in one of two orientations, and whichever way the tiles
// are turned, their arcs always join edge to edge into unbroken curves; normally the orientations are random. Wave interference is the sum of
// ripples from several sources. Here four sources drift slowly, and each tile is turned by the sign of their combined wave at its centre. The
// curves therefore trace the crests and troughs of the interference, as flowing contours made only of arcs, and as the sources move the tiles
// flip one by one, each turning over smoothly, so the lines slide and re-knit without ever breaking.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const CYCLE = 300;
  const TILE = 38; // px at unit 1
  const SOURCES = 4;
  const WAVELENGTH = 210; // px at unit 1
  const SPEED = 0.5;
  const TURN_RATE = 2.4; // how quickly a tile turns over, per second
  const BINS = 16; // colour steps for batching settled tiles
  const RAMP = [[40, 70, 120], [70, 150, 190], [150, 210, 200], [240, 215, 150], [255, 245, 225]];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const ramp = Gallery.createRamp(RAMP);

  let w = 0;
  let h = 0;
  let unit = 1;
  let s = 38;
  let cols = 0;
  let rows = 0;
  let turn = null;
  let src = [];
  let back = null;
  let front = null;
  let started = false;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    s = TILE * unit;
    cols = Math.ceil(w / s) + 1;
    rows = Math.ceil(h / s) + 1;
    turn = new Float32Array(cols * rows);
    started = false;
    src = [];
    for (let i = 0; i < SOURCES; i++) {
      src.push({
        ax: rng.range(0.02, 0.05), bx: rng.range(0.02, 0.05), px: rng.range(0, TAU), py: rng.range(0, TAU),
        rx: rng.range(0.25, 0.45), ry: rng.range(0.25, 0.45), phase: rng.range(0, TAU),
      });
    }
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a1020');
      g.addColorStop(1, '#101a2e');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 6, 0)', 'rgba(0, 0, 6, 0.5)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '230, 235, 255', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function draw(ctx, size, dt, time) {
    const px = [];
    const py = [];
    for (let q = 0; q < SOURCES; q++) {
      px.push(w * (0.5 + src[q].rx * Math.sin(src[q].ax * time * TAU + src[q].px)));
      py.push(h * (0.5 + src[q].ry * Math.sin(src[q].bx * time * TAU + src[q].py)));
    }
    const k = TAU / (WAVELENGTH * unit);
    const step = Math.min(1, Math.min(dt, 0.05) * TURN_RATE);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, 2.6 * unit);
    const r = s / 2;
    const paths = [];
    for (let j = 0; j < rows; j++) {
      const y0 = j * s;
      const cy = y0 + r;
      for (let i = 0; i < cols; i++) {
        const x0 = i * s;
        const cx = x0 + r;
        let sum = 0;
        for (let q = 0; q < SOURCES; q++) {
          const dx = cx - px[q];
          const dy = cy - py[q];
          sum += Math.sin(k * Math.sqrt(dx * dx + dy * dy) - SPEED * time + src[q].phase);
        }
        const idx = j * cols + i;
        const target = sum > 0 ? 1 : 0;
        if (!started) turn[idx] = target; else turn[idx] += (target - turn[idx]) * step;
        const b = turn[idx];
        const c = Math.min(255, Math.max(0, Math.round((0.5 + 0.125 * sum) * 255)));
        // Tiles that are not turning are batched into one path per colour and orientation; turning tiles are drawn alone.
        if (b < 0.005 || b > 0.995) {
          const bin = Math.min(BINS - 1, (c * BINS / 256) | 0) * 2 + (b > 0.5 ? 1 : 0);
          const p = paths[bin] || (paths[bin] = new Path2D());
          if (b < 0.5) {
            p.moveTo(x0 + r, y0); p.arc(x0, y0, r, 0, Math.PI * 0.5);
            p.moveTo(x0 + s - r, y0 + s); p.arc(x0 + s, y0 + s, r, Math.PI, Math.PI * 1.5);
          } else {
            p.moveTo(x0 + s, y0 + r); p.arc(x0 + s, y0, r, Math.PI * 0.5, Math.PI);
            p.moveTo(x0, y0 + s - r); p.arc(x0, y0 + s, r, Math.PI * 1.5, TAU);
          }
          continue;
        }
        const col = ramp[c * 3] + ',' + ramp[c * 3 + 1] + ',' + ramp[c * 3 + 2];
        // Orientation 0: arcs about the top-left and bottom-right corners. Orientation 1: top-right and bottom-left.
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.95 * (1 - b)) + ')';
        ctx.beginPath();
        ctx.moveTo(x0 + r, y0); ctx.arc(x0, y0, r, 0, Math.PI * 0.5);
        ctx.moveTo(x0 + s - r, y0 + s); ctx.arc(x0 + s, y0 + s, r, Math.PI, Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(' + col + ',' + (0.95 * b) + ')';
        ctx.beginPath();
        ctx.moveTo(x0 + s, y0 + r); ctx.arc(x0 + s, y0, r, Math.PI * 0.5, Math.PI);
        ctx.moveTo(x0, y0 + s - r); ctx.arc(x0, y0 + s, r, Math.PI * 1.5, TAU);
        ctx.stroke();
      }
    }
    for (let bin = 0; bin < paths.length; bin++) {
      if (!paths[bin]) continue;
      const ci = Math.min(255, Math.round(((bin >> 1) + 0.5) * 256 / BINS));
      ctx.strokeStyle = 'rgba(' + ramp[ci * 3] + ',' + ramp[ci * 3 + 1] + ',' + ramp[ci * 3 + 2] + ',0.95)';
      ctx.stroke(paths[bin]);
    }
    started = true;
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
