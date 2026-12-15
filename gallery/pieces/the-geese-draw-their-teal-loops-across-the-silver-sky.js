// The Geese Draw Their Teal Loops Across the Silver Sky: a spirograph of nested rotating circles,
// read as migrating birds. A spirograph pen sits at the end of a chain of circles: the first
// circle turns about a centre, the second turns about a point on the first, the third about a
// point on the second. Here three such pens, a large one in the middle and a smaller one on each
// side, draw closed lace rosettes of teal and pale silver across a charcoal sky while the turning
// circles that drive them are faintly drawn, so the machine can be seen at work. Over them, V
// formations of small silver birds beat their wings and drift slowly across. When the rosettes
// are closed the lace holds for a moment, then the sky fades and the pens begin again.
//
// The pens are pure functions of `time`; each frame lays down only the new stretch of line.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 1811;
  const DRAW_SECONDS = 84; // seconds for each pen to close its curve
  const HOLD_SECONDS = 16; // seconds the finished lace is held before the fade
  const TEAL = [52, 188, 178];
  const SILVER = [216, 226, 232];
  const DEEP = [30, 128, 130];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let pens = [];
  let flocks = [];
  let ground = null;
  let veil = null;
  let lace = null;
  let laceCtx = null;
  let sDrawn = 0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function rgba(c, a) {
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);
    const short = Math.min(w, h);
    const wide = w >= h;

    // Three pens: a big one in the middle, two smaller to either side of it.
    const sideShift = (wide ? w : h) * 0.3;
    const mk = function (cx, cy, total, m, parts, col, alpha, phase) {
      return {
        cx: cx,
        cy: cy,
        r: parts.map(function (p) { return p * total; }),
        m: m,
        ph: phase,
        col: col,
        alpha: alpha,
        sx: null,
        sy: null,
      };
    };
    pens = [
      mk(w / 2, h / 2, short * 0.47, [1, -9, 23], [0.52, 0.34, 0.14], TEAL, 0.5, [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)]),
      mk(wide ? w / 2 - sideShift : w / 2, wide ? h / 2 : h / 2 - sideShift, short * 0.27, [1, 7, -17], [0.55, 0.3, 0.15], SILVER, 0.42, [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)]),
      mk(wide ? w / 2 + sideShift : w / 2, wide ? h / 2 : h / 2 + sideShift, short * 0.27, [1, -5, 13], [0.5, 0.33, 0.17], SILVER, 0.42, [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)]),
    ];
    if (thumb) pens = pens.slice(0, 1);

    // Flocks: V formations of small birds, at different heights, sizes and speeds.
    const spec = [
      { s: 1.0, speed: 24, y: 0.2, n: 13 },
      { s: 0.7, speed: 16, y: 0.8, n: 17 },
      { s: 0.5, speed: 11, y: 0.5, n: 21 },
    ];
    flocks = spec.slice(0, thumb ? 1 : 3).map(function (f, k) {
      const birds = [];
      for (let i = 0; i < f.n; i++) {
        const rank = Math.ceil(i / 2);
        const side = i === 0 ? 0 : i % 2 ? 1 : -1;
        birds.push({
          dx: -rank * 30 * f.s + rng.range(-3, 3),
          dy: side * rank * 20 * f.s + rng.range(-3, 3),
          p: rng.range(0, TAU),
          f: rng.range(4.2, 5.6),
        });
      }
      return {
        s: f.s,
        speed: f.speed,
        y0: f.y * h,
        x0: rng.range(0.1, 0.9) * w,
        bob: rng.range(0.02, 0.04) * h,
        bf: rng.range(0.04, 0.08),
        bp: rng.range(0, TAU),
        climb: -rng.range(0.04, 0.1),
        birds: birds,
        k: k,
      };
    });

    ground = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#191d20');
      g.addColorStop(1, '#0b0d0f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.55);
      glow.addColorStop(0, 'rgba(40, 124, 124, 0.2)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 3, 4, 0.62)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    lace = document.createElement('canvas');
    lace.width = ctx.canvas.width;
    lace.height = ctx.canvas.height;
    laceCtx = lace.getContext('2d');
    laceCtx.setTransform(ctx.getTransform());

    // Start with a stretch already drawn, so the first frame is not an empty sky.
    sDrawn = 0;
    extendLace(TAU * 0.12);
  }

  // The pen's place at curve parameter s, and the places of the two circle centres on the way.
  function penAt(p, s, out) {
    const a1 = p.m[0] * s + p.ph[0];
    const a2 = p.m[1] * s + p.ph[1];
    const a3 = p.m[2] * s + p.ph[2];
    out.x1 = p.cx + Math.cos(a1) * p.r[0];
    out.y1 = p.cy + Math.sin(a1) * p.r[0];
    out.x2 = out.x1 + Math.cos(a2) * p.r[1];
    out.y2 = out.y1 + Math.sin(a2) * p.r[1];
    out.x = out.x2 + Math.cos(a3) * p.r[2];
    out.y = out.y2 + Math.sin(a3) * p.r[2];
  }

  const tmp = {};

  // Lays the lace down for every parameter from `sDrawn` up to `s`, in steps small enough to be smooth.
  function extendLace(s) {
    if (s <= sDrawn) return;
    laceCtx.globalCompositeOperation = 'lighter';
    laceCtx.lineCap = 'round';
    laceCtx.lineJoin = 'round';
    laceCtx.lineWidth = 1.05 * unit;
    const step = 0.0007;
    for (const p of pens) {
      laceCtx.strokeStyle = rgba(p.col, p.alpha);
      laceCtx.beginPath();
      penAt(p, sDrawn, tmp);
      laceCtx.moveTo(tmp.x, tmp.y);
      for (let t = sDrawn + step; t < s + step; t += step) {
        penAt(p, Math.min(t, s), tmp);
        laceCtx.lineTo(tmp.x, tmp.y);
      }
      laceCtx.stroke();
    }
    sDrawn = s;
  }

  // The machine itself, faintly: each pen's three circles and the arms that join them.
  function drawMachine(ctx, s) {
    ctx.lineWidth = 1;
    for (const p of pens) {
      penAt(p, s, tmp);
      ctx.strokeStyle = rgba(SILVER, 0.07);
      ctx.beginPath();
      ctx.arc(p.cx, p.cy, p.r[0], 0, TAU);
      ctx.moveTo(tmp.x1 + p.r[1], tmp.y1);
      ctx.arc(tmp.x1, tmp.y1, p.r[1], 0, TAU);
      ctx.moveTo(tmp.x2 + p.r[2], tmp.y2);
      ctx.arc(tmp.x2, tmp.y2, p.r[2], 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba(SILVER, 0.16);
      ctx.beginPath();
      ctx.moveTo(p.cx, p.cy);
      ctx.lineTo(tmp.x1, tmp.y1);
      ctx.lineTo(tmp.x2, tmp.y2);
      ctx.lineTo(tmp.x, tmp.y);
      ctx.stroke();
      // The pen: a bright point with a soft glow.
      const g = ctx.createRadialGradient(tmp.x, tmp.y, 0, tmp.x, tmp.y, 16 * unit);
      g.addColorStop(0, rgba(SILVER, 0.5));
      g.addColorStop(1, rgba(SILVER, 0));
      ctx.fillStyle = g;
      ctx.fillRect(tmp.x - 16 * unit, tmp.y - 16 * unit, 32 * unit, 32 * unit);
      ctx.fillStyle = rgba(SILVER, 0.95);
      ctx.beginPath();
      ctx.arc(tmp.x, tmp.y, 1.8 * unit, 0, TAU);
      ctx.fill();
    }
  }

  function drawFlocks(ctx, time) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const span = w + 260;
    for (const f of flocks) {
      const fx = ((f.x0 + f.speed * unit * time) % span) - 130;
      const fy = f.y0 + f.bob * Math.sin(f.bf * time + f.bp);
      const ca = Math.cos(f.climb);
      const sa = Math.sin(f.climb);
      ctx.lineWidth = (1.1 + 0.7 * f.s) * unit;
      ctx.strokeStyle = rgba(SILVER, 0.55 + 0.35 * f.s);
      const len = (6 + 5 * f.s) * unit;
      ctx.beginPath();
      for (const b of f.birds) {
        const x = fx + (b.dx * ca - b.dy * sa) * unit;
        const y = fy + (b.dx * sa + b.dy * ca) * unit;
        const flap = 0.45 + 0.32 * Math.sin(time * b.f + b.p);
        // Heading is to the right and a little up; the wings sweep back from the body.
        const back = Math.PI + f.climb;
        ctx.moveTo(x + Math.cos(back - flap) * len, y + Math.sin(back - flap) * len);
        ctx.lineTo(x, y);
        ctx.lineTo(x + Math.cos(back + flap) * len, y + Math.sin(back + flap) * len);
      }
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    const s = clamp((time / DRAW_SECONDS) * TAU + TAU * 0.12, 0, TAU);
    extendLace(s);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(lace, 0, 0, size.width, size.height);
    if (s < TAU) drawMachine(ctx, s);
    ctx.globalCompositeOperation = 'source-over';
    drawFlocks(ctx, time);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: DRAW_SECONDS + HOLD_SECONDS, // the lace closes, is held, then the sky fades and the pens begin again
  });
})();
