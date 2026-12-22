// The Glass Pulls One Gold Knot Through Its Green Dark and the Phases Drift Apart: Lissajous curves with drifting phases, read as molten glass,
// in muted greens and gold. A Lissajous curve is the path of a point that swings along x and along y at two different steady rates, so that
// x = sin(a t + p) and y = sin(b t); with whole-number a and b it closes into a knot, and the phase p changes how that knot is turned and
// opened. Here seventy knots are drawn at once, each with a phase a little further along than the one before, so together they form
// a ribbon, like a rope of glass drawn out and twisted. The phases also drift slowly with time, at slightly different speeds in the two families
// of curves, so the ribbon turns over, opens and closes, and the two families slide through each other. The curves are added together as light:
// where many cross they burn gold, and where few do they stay a deep, muted green. The lines are kept fine so the glass shows through them.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6767;
  const CYCLE = 260;
  const SAMPLES = 240;
  const RAMP_A = Gallery.createRamp([[24, 58, 44], [58, 104, 72], [118, 150, 96], [196, 170, 92], [236, 200, 120]]);
  const RAMP_B = Gallery.createRamp([[30, 70, 60], [84, 124, 92], [150, 168, 110], [214, 182, 100]]);
  const FAMILIES = [
    { a: 3, b: 2, count: 44, step: 0.03, drift: 0.045, ramp: RAMP_A, buckets: 8, width: 1.3, line: 0.62, amp: 0.46 },
    { a: 5, b: 4, count: 26, step: 0.034, drift: -0.032, ramp: RAMP_B, buckets: 6, width: 1, line: 0.46, amp: 0.4 },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let front = null;
  let sines = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const rng = Gallery.createRandom(seed);
    // The y swing never changes in phase, so the table of sin(b t) is made once per family.
    sines = FAMILIES.map(function (f) {
      const ys = new Float32Array(SAMPLES + 1);
      for (let k = 0; k <= SAMPLES; k++) ys[k] = Math.sin(f.b * (k / SAMPLES) * TAU);
      return ys;
    });
    FAMILIES[0].offset = rng.range(0, TAU);
    FAMILIES[1].offset = rng.range(0, TAU);
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0d1912');
      g.addColorStop(1, '#070e0a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.45);
      glow.addColorStop(0, 'rgba(120, 140, 70, 0.14)');
      glow.addColorStop(1, 'rgba(120, 140, 70, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 6, 4, 0)');
      v.addColorStop(1, 'rgba(2, 6, 4, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(240, 230, 180,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const cx = w / 2;
    const cy = h / 2;
    for (let fi = 0; fi < FAMILIES.length; fi++) {
      const f = FAMILIES[fi];
      const ys = sines[fi];
      const paths = [];
      for (let b = 0; b < f.buckets; b++) paths.push(new Path2D());
      const ax = w * f.amp * (1 + 0.03 * Math.sin(time * 0.11 + fi));
      const ay = h * (f.amp - 0.02) * (1 + 0.03 * Math.sin(time * 0.09 + 2 + fi));
      for (let k = 0; k < f.count; k++) {
        const phase = f.offset + k * f.step + f.drift * time + 0.5 * Math.sin(time * 0.07 + fi * 2 + k * 0.01);
        const path = paths[Math.min(f.buckets - 1, Math.floor((k / f.count) * f.buckets))];
        for (let s = 0; s <= SAMPLES; s++) {
          const u = (s / SAMPLES) * TAU;
          const x = cx + Math.sin(f.a * u + phase) * ax;
          const y = cy + ys[s] * ay;
          if (s === 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
      }
      for (let b = 0; b < f.buckets; b++) {
        const i = Math.round(((b + 0.5) / f.buckets) * 255) * 3;
        const rgb = f.ramp[i] + ',' + f.ramp[i + 1] + ',' + f.ramp[i + 2];
        ctx.strokeStyle = 'rgba(' + rgb + ',' + f.line + ')';
        ctx.lineWidth = Math.max(0.8, f.width * unit);
        ctx.stroke(paths[b]);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
