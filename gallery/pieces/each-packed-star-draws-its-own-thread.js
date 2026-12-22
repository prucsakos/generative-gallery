// Each Packed Star Draws Its Own Thread: two techniques from the gallery, joined.
// From "A Chart of Packed Stars Keeps Its Gold Rings", circle packing: circles placed from large to
// small so that none overlap and little room is left, over a deep green ground. From "Unread Threads
// Wait Along the Dark Shelves", Lissajous curves with drifting phases: a point swinging on two axes at
// different rates. Here each packed circle is a small dark pane holding its own Lissajous thread, with
// its own frequencies and phase, drawn in gold. The whole curve glows faintly, and a bright head runs
// along it trailing a brighter tail, so each star seems to be drawing its thread as you watch. Thin gold
// lines join stars that touch, like the lines of a chart, and the phases drift so no thread quite repeats.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4040;
  const THREAD_COLOURS = [[236, 204, 110], [212, 170, 78], [176, 178, 100], [206, 222, 164]];
  const MAX_FREQUENCY = 5;
  const SAMPLES = 52; // points per thread
  const THREAD_FRACTION = 0.8; // each thread fills this share of its circle
  const PHASE_DRIFT = 0.2; // radians per second each thread's phase moves
  const TAIL = 1.3; // length of the bright tail, in radians along the curve

  // Add ?seed=<number> to the URL for a different field of threads.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let stars = [];
  let field = null;
  let w = 0;
  let h = 0;
  let unit = 1;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const rng = Gallery.createRandom(seed);
    const packed = Gallery.packCirclesDescending(rng, size, {
      attempts: 4200,
      biggest: 0.075,
      smallest: 0.016,
      power: 2,
      gap: 5 * unit,
    });
    stars = packed.map(function (c) {
      return {
        x: c.x, y: c.y, r: c.r,
        fx: 1 + Math.floor(rng.range(0, MAX_FREQUENCY)),
        fy: 1 + Math.floor(rng.range(0, MAX_FREQUENCY)),
        phase: rng.range(0, TAU),
        drift: PHASE_DRIFT * rng.range(0.5, 1.5) * (rng.next() < 0.5 ? 1 : -1),
        col: THREAD_COLOURS[(rng.next() * THREAD_COLOURS.length) | 0],
        speed: rng.range(0.5, 1.1),
        head: rng.range(0, TAU),
      };
    });

    // The ground, the dark panes and the chart lines never move, so they are painted once.
    field = Gallery.layer(ctx, function (c) {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#223a2c');
      bg.addColorStop(1, '#0f1d15');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      // Lines joining stars that touch.
      c.strokeStyle = 'rgba(214, 180, 90, 0.2)';
      c.lineWidth = Math.max(0.8, unit);
      c.beginPath();
      for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
          const a = stars[i];
          const b = stars[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < a.r + b.r + 9 * unit) {
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
          }
        }
      }
      c.stroke();
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const g = c.createRadialGradient(s.x - s.r * 0.2, s.y - s.r * 0.25, s.r * 0.1, s.x, s.y, s.r);
        g.addColorStop(0, '#1b3426');
        g.addColorStop(1, '#0d1b13');
        c.fillStyle = g;
        c.beginPath();
        c.arc(s.x, s.y, s.r, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(214, 180, 90, 0.42)';
        c.lineWidth = Math.max(0.8, 1.1 * unit);
        c.stroke();
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(3, 8, 5, 0)');
      v.addColorStop(1, 'rgba(3, 8, 5, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const specks = Math.round(Gallery.clamp((w * h) / 90, 3000, 14000));
      for (let i = 0; i < specks; i++) {
        c.fillStyle = 'rgba(210, 230, 190,' + rng.range(0.015, 0.05).toFixed(3) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function point(s, u, phase, rx) {
    return [s.x + Math.sin(s.fx * u + phase) * rx, s.y + Math.sin(s.fy * u) * rx];
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(field, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // One path per colour for the whole curve and one for the bright tails, so few strokes are made.
    const curves = THREAD_COLOURS.map(function () { return new Path2D(); });
    const tails = THREAD_COLOURS.map(function () { return new Path2D(); });
    const heads = new Path2D();
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const ci = THREAD_COLOURS.indexOf(s.col);
      const phase = s.phase + s.drift * time;
      const rx = s.r * THREAD_FRACTION;
      const cp = curves[ci];
      for (let k = 0; k <= SAMPLES; k++) {
        const p = point(s, (k / SAMPLES) * TAU, phase, rx);
        if (k === 0) cp.moveTo(p[0], p[1]); else cp.lineTo(p[0], p[1]);
      }
      // The bright tail trails a head running along the curve.
      const uh = s.head + time * s.speed;
      const tp = tails[ci];
      const steps = 14;
      for (let k = 0; k <= steps; k++) {
        const p = point(s, uh - TAIL + (TAIL * k) / steps, phase, rx);
        if (k === 0) tp.moveTo(p[0], p[1]); else tp.lineTo(p[0], p[1]);
      }
      const hp = point(s, uh, phase, rx);
      heads.moveTo(hp[0] + 1.6 * unit, hp[1]);
      heads.arc(hp[0], hp[1], Math.max(1.2, 1.7 * unit), 0, TAU);
    }
    for (let ci = 0; ci < THREAD_COLOURS.length; ci++) {
      const c = THREAD_COLOURS[ci];
      const rgb = c[0] + ',' + c[1] + ',' + c[2];
      ctx.strokeStyle = 'rgba(' + rgb + ',0.55)';
      ctx.lineWidth = Math.max(0.8, 1 * unit);
      ctx.stroke(curves[ci]);
      ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
      ctx.lineWidth = Math.max(1, 1.8 * unit);
      ctx.stroke(tails[ci]);
      ctx.strokeStyle = 'rgba(' + rgb + ',0.2)';
      ctx.lineWidth = Math.max(2.4, 4.4 * unit);
      ctx.stroke(tails[ci]);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255, 244, 214, 0.95)';
    ctx.fill(heads);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
