// The Ivory Wheels Turn Inside One Another and the Old Chart Learns a New Constellation: a spirograph of nested rotating circles, read as
// old star charts, in ivory lines on deep indigo. A spirograph is the curve traced by a point on a wheel that rides on another wheel;
// here three wheels ride one inside the next, each turning at its own whole-number rate, and a pen at the end of the last one draws
// the path. Because the rates are whole numbers the curve closes after exactly one turn of the first wheel, and its many loops are woven
// into a rosette like those engraved around the margins of antique charts. Two pens are used, one the mirror of the other, so the
// rosette is drawn twice, in strong and faint ivory. The wheels themselves are shown as faint circles and spokes, and behind them lie a
// chart's graduated rings, degree ticks, meridians, scattered stars and a few joined constellations.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const CYCLE = 200;
  const TRACE_SECONDS = 120; // time to draw one whole closed curve
  const IVORY = '240, 232, 208';
  const SETS = [[1, 6, -11], [1, -4, 9], [1, 7, -13], [2, -5, 11], [1, -5, 8]];
  const RADII = [0.52, 0.3, 0.18];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let S = 1;
  let backdrop = null;
  let trace = null;
  let tctx = null;
  let front = null;
  let ks = SETS[0];
  let off = [0, 0, 0];
  let lastT = 0;

  function point(k, t, scale, phase, mirror) {
    let x = 0;
    let y = 0;
    for (let i = 0; i < 3; i++) {
      const a = (mirror ? -1 : 1) * ks[i] * t + off[i] * (mirror ? -1 : 1) + phase;
      x += RADII[i] * Math.cos(a);
      y += RADII[i] * Math.sin(a);
    }
    return [cx + x * S, cy + y * S];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    S = Math.min(w, h) * 0.455;
    ks = SETS[(rng.next() * SETS.length) | 0];
    off = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    lastT = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#171d4d');
      g.addColorStop(1, '#070a1f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Scattered stars.
      const stars = [];
      const count = Math.round(Gallery.clamp((w * h) / 2600, 120, 520));
      for (let i = 0; i < count; i++) {
        const x = rng.next() * w;
        const y = rng.next() * h;
        const m = rng.next();
        stars.push([x, y, m]);
        const r = (0.5 + 1.5 * m * m) * unit;
        c.fillStyle = 'rgba(' + IVORY + ',' + (0.25 + 0.6 * m).toFixed(2) + ')';
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.fill();
        if (m > 0.93) {
          c.strokeStyle = 'rgba(' + IVORY + ',0.4)';
          c.lineWidth = 0.8;
          c.beginPath();
          c.moveTo(x - r * 4, y); c.lineTo(x + r * 4, y);
          c.moveTo(x, y - r * 4); c.lineTo(x, y + r * 4);
          c.stroke();
        }
      }
      // A few constellations: short chains of the brighter stars.
      c.strokeStyle = 'rgba(' + IVORY + ',0.2)';
      c.lineWidth = 0.8;
      const bright = stars.filter(function (s) { return s[2] > 0.7; });
      for (let q = 0; q < 7 && bright.length > 5; q++) {
        let cur = bright[(rng.next() * bright.length) | 0];
        c.beginPath();
        c.moveTo(cur[0], cur[1]);
        for (let step = 0; step < 4; step++) {
          let best = null;
          let bd = 1e9;
          for (let i = 0; i < bright.length; i++) {
            const o = bright[i];
            const d = Math.hypot(o[0] - cur[0], o[1] - cur[1]);
            if (d > 10 && d < bd && d < 190 * unit) { bd = d; best = o; }
          }
          if (!best) break;
          c.lineTo(best[0], best[1]);
          cur = best;
        }
        c.stroke();
      }
      // The graduated chart: rings, degree ticks and meridians.
      c.strokeStyle = 'rgba(' + IVORY + ',0.26)';
      for (const f of [1.0, 1.06, 0.78, 0.5, 0.26]) {
        c.lineWidth = f === 1.0 ? 1.4 : 0.8;
        c.beginPath();
        c.arc(cx, cy, S * f, 0, TAU);
        c.stroke();
      }
      c.lineWidth = 0.8;
      for (let d = 0; d < 360; d += 2) {
        const a = (d / 360) * TAU;
        const len = d % 10 === 0 ? 0.045 : 0.02;
        c.strokeStyle = 'rgba(' + IVORY + ',' + (d % 10 === 0 ? 0.45 : 0.25) + ')';
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * S * 1.06, cy + Math.sin(a) * S * 1.06);
        c.lineTo(cx + Math.cos(a) * S * (1.06 + len), cy + Math.sin(a) * S * (1.06 + len));
        c.stroke();
      }
      c.strokeStyle = 'rgba(' + IVORY + ',0.13)';
      for (let d = 0; d < 180; d += 15) {
        const a = (d / 180) * Math.PI;
        c.beginPath();
        c.moveTo(cx - Math.cos(a) * S * 1.06, cy - Math.sin(a) * S * 1.06);
        c.lineTo(cx + Math.cos(a) * S * 1.06, cy + Math.sin(a) * S * 1.06);
        c.stroke();
      }
    });
    trace = Gallery.layer(ctx, function () {});
    tctx = trace.getContext('2d');
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.5, cx, cy, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(4, 6, 18, 0)');
      v.addColorStop(1, 'rgba(4, 6, 18, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 250, 235,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 10,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function strokeSegment(t0, t1, mirror, alpha, width) {
    tctx.strokeStyle = 'rgba(' + IVORY + ',' + alpha + ')';
    tctx.lineWidth = width;
    const steps = Math.max(1, Math.ceil((t1 - t0) / 0.0016));
    tctx.beginPath();
    let p = point(ks, t0, 1, 0, mirror);
    tctx.moveTo(p[0], p[1]);
    for (let i = 1; i <= steps; i++) {
      p = point(ks, t0 + ((t1 - t0) * i) / steps, 1, 0, mirror);
      tctx.lineTo(p[0], p[1]);
    }
    tctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    const tNow = Math.min(TAU, (time / TRACE_SECONDS) * TAU);
    if (tNow > lastT) {
      strokeSegment(lastT, tNow, false, 0.78, Math.max(0.8, 1.05 * unit));
      strokeSegment(lastT, tNow, true, 0.3, Math.max(0.7, 0.8 * unit));
      lastT = tNow;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(trace, 0, 0, size.width, size.height);
    // The wheels: circles riding one inside another, with spokes, and the pen.
    ctx.lineWidth = 0.9;
    let px = cx;
    let py = cy;
    for (let i = 0; i < 3; i++) {
      const a = ks[i] * tNow + off[i];
      const nx = px + Math.cos(a) * RADII[i] * S;
      const ny = py + Math.sin(a) * RADII[i] * S;
      ctx.strokeStyle = 'rgba(' + IVORY + ',0.22)';
      ctx.beginPath();
      ctx.arc(px, py, RADII[i] * S, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(' + IVORY + ',0.5)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      px = nx;
      py = ny;
    }
    ctx.fillStyle = 'rgb(' + IVORY + ')';
    ctx.beginPath();
    ctx.arc(px, py, 2.6 * unit, 0, TAU);
    ctx.fill();
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
