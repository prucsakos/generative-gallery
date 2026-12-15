// Five Neon Orbits Drift Out of Step Across the Old Star Chart: Lissajous curves with drifting
// phases, read as an old star chart. A Lissajous curve is the path of a point whose x and y
// swing at two different whole-number rates, x = sin(a t + p), y = sin(b t + q). The ratio a:b
// fixes the figure's knots; the phases p and q set how it leans. Here five such curves, with
// the ratios 1:2, 2:3, 3:4, 3:5 and 1:1, in neon cyan, magenta, lime, violet and amber, each have their phases drifting at their own slow
// rate, so the figures never settle: each slowly turns through its family of shapes, from a
// slanted ribbon through a knot to an open loop and back. Each curve also leaves six fainter
// copies from earlier moments, so the drift is visible as a swept, glowing ribbon. Beads of
// light ride the curves like stars on a chart. The sheet beneath is printed in the manner of an
// old star chart: a graticule, a dashed ecliptic, tick-marked borders, and small Greek and
// numbered star labels, in faint teal on near black.
//
// The chart is painted once per size and copied each frame. The curves are redrawn each frame,
// about 25 thousand segments in all. The piece fades and restarts every 240 seconds.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 2207;
  const POINTS = 520; // samples per curve
  const GHOSTS = 6; // earlier copies behind each curve
  const GHOST_LAG = 3.4; // seconds between one copy and the next
  const BEADS = 64; // stars per curve
  const CYCLE_SECONDS = 240;

  // x rate, y rate, drift of x phase, drift of y phase (radians per second), colour.
  const CURVES = [
    { a: 1, b: 2, dx: 0.04, dy: 0.0, rgb: [64, 236, 255] },
    { a: 2, b: 3, dx: -0.03, dy: 0.036, rgb: [255, 70, 202] },
    { a: 3, b: 4, dx: 0.026, dy: -0.034, rgb: [166, 255, 84] },
    { a: 3, b: 5, dx: -0.02, dy: 0.028, rgb: [160, 116, 255] },
    { a: 1, b: 1, dx: 0.034, dy: -0.02, rgb: [255, 176, 52] },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const starts = CURVES.map(function () {
    return [random.range(0, TAU), random.range(0, TAU)];
  });

  let w = 0;
  let h = 0;
  let chart = null;
  let veil = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  const GREEK = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω'];

  function paintChart(c) {
    const rng = Gallery.createRandom(seed + 31);
    const cx = w / 2;
    const cy = h / 2;
    c.fillStyle = '#03040a';
    c.fillRect(0, 0, w, h);
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.55);
    g.addColorStop(0, 'rgba(18, 34, 52, 0.55)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    // Dim stars.
    for (let i = 0; i < 260; i++) {
      const r = rng.next();
      c.fillStyle = 'rgba(190, 220, 240, ' + (0.1 + 0.4 * rng.next()) + ')';
      const s = r < 0.04 ? 1.8 : r < 0.2 ? 1.2 : 0.8;
      c.fillRect(rng.next() * w, rng.next() * h, s, s);
    }

    // Graticule: a fine grid, with circles about the centre.
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(80, 170, 190, 0.09)';
    c.beginPath();
    const step = Math.min(w, h) / 10;
    for (let x = cx % step; x < w; x += step) {
      c.moveTo(x, 0);
      c.lineTo(x, h);
    }
    for (let y = cy % step; y < h; y += step) {
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.stroke();
    c.strokeStyle = 'rgba(80, 170, 190, 0.2)';
    for (let k = 1; k <= 4; k++) {
      c.beginPath();
      c.ellipse(cx, cy, w * 0.11 * k, h * 0.11 * k, 0, 0, TAU);
      c.stroke();
    }
    // Axes, and a dashed ecliptic tilted across the sheet.
    c.beginPath();
    c.moveTo(cx, 0);
    c.lineTo(cx, h);
    c.moveTo(0, cy);
    c.lineTo(w, cy);
    c.stroke();
    c.setLineDash([9, 7]);
    c.strokeStyle = 'rgba(255, 190, 90, 0.3)';
    c.beginPath();
    c.ellipse(cx, cy, w * 0.47, h * 0.2, -0.22, 0, TAU);
    c.stroke();
    c.setLineDash([]);

    // Star labels.
    c.font = '11px "Cormorant Garamond", Georgia, serif';
    c.fillStyle = 'rgba(150, 220, 235, 0.42)';
    for (let i = 0; i < 46; i++) {
      const x = w * (0.06 + 0.88 * rng.next());
      const y = h * (0.08 + 0.84 * rng.next());
      c.fillText(GREEK[i % GREEK.length] + (i >= GREEK.length ? ' ' + (1 + ((i / GREEK.length) | 0)) : ''), x, y);
      c.fillRect(x - 4, y - 3, 1.5, 1.5);
    }

    // The border: a double line with ticks, longer every tenth.
    const m = 24;
    c.strokeStyle = 'rgba(120, 220, 235, 0.5)';
    c.strokeRect(m, m, w - 2 * m, h - 2 * m);
    c.strokeStyle = 'rgba(120, 220, 235, 0.22)';
    c.strokeRect(m - 6, m - 6, w - 2 * m + 12, h - 2 * m + 12);
    c.strokeStyle = 'rgba(120, 220, 235, 0.5)';
    c.beginPath();
    let n = 0;
    for (let x = m; x <= w - m + 0.5; x += 15, n++) {
      const t = n % 10 === 0 ? 11 : n % 5 === 0 ? 7 : 4;
      c.moveTo(x, m);
      c.lineTo(x, m + t);
      c.moveTo(x, h - m);
      c.lineTo(x, h - m - t);
    }
    n = 0;
    for (let y = m; y <= h - m + 0.5; y += 15, n++) {
      const t = n % 10 === 0 ? 11 : n % 5 === 0 ? 7 : 4;
      c.moveTo(m, y);
      c.lineTo(m + t, y);
      c.moveTo(w - m, y);
      c.lineTo(w - m - t, y);
    }
    c.stroke();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    chart = layer(ctx, paintChart);
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 4, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Adds one Lissajous curve, at drift time `time`, to `path`.
  function addCurve(path, k, time, ax, ay, cx, cy) {
    const cv = CURVES[k];
    const px = starts[k][0] + cv.dx * time;
    const py = starts[k][1] + cv.dy * time;
    for (let i = 0; i <= POINTS; i++) {
      const t = (i / POINTS) * TAU;
      const x = cx + ax * Math.sin(cv.a * t + px);
      const y = cy + ay * Math.sin(cv.b * t + py);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(chart, 0, 0, size.width, size.height);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const ax = size.width * 0.39;
    const ay = size.height * 0.34;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    for (let k = 0; k < CURVES.length; k++) {
      const rgb = CURVES[k].rgb;
      const col = rgb[0] + ', ' + rgb[1] + ', ' + rgb[2];
      // Earlier copies, faintest first.
      for (let g = GHOSTS; g >= 1; g--) {
        const path = new Path2D();
        addCurve(path, k, time - g * GHOST_LAG, ax, ay, cx, cy);
        ctx.strokeStyle = 'rgba(' + col + ', ' + 0.2 * (1 - g / (GHOSTS + 1)) + ')';
        ctx.lineWidth = 0.9;
        ctx.stroke(path);
      }
      // The curve itself: a wide soft line, then a fine bright one.
      const now = new Path2D();
      addCurve(now, k, time, ax, ay, cx, cy);
      ctx.strokeStyle = 'rgba(' + col + ', 0.12)';
      ctx.lineWidth = 5;
      ctx.stroke(now);
      ctx.strokeStyle = 'rgba(' + col + ', 0.7)';
      ctx.lineWidth = 1.1;
      ctx.stroke(now);

      // Stars strung along the curve, each pulsing on its own beat.
      const cv = CURVES[k];
      const px = starts[k][0] + cv.dx * time;
      const py = starts[k][1] + cv.dy * time;
      for (let i = 0; i < BEADS; i++) {
        const t = (i / BEADS) * TAU;
        const x = cx + ax * Math.sin(cv.a * t + px);
        const y = cy + ay * Math.sin(cv.b * t + py);
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.7 + i * 1.7 + k);
        ctx.fillStyle = 'rgba(' + col + ', ' + (0.35 + 0.55 * pulse) + ')';
        ctx.beginPath();
        ctx.arc(x, y, 1.1 + 1.3 * pulse, 0, TAU);
        ctx.fill();
        if (i % 8 === 0) {
          // Every eighth is a brighter star, with a faint cross.
          ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.25 + 0.3 * pulse) + ')';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(x - 6, y);
          ctx.lineTo(x + 6, y);
          ctx.moveTo(x, y - 6);
          ctx.lineTo(x, y + 6);
          ctx.stroke();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
