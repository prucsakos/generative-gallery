// The Lamps of the City Trace One Silver Orbit Point by Point Through the Teal Dark: a strange attractor drawn point by point, read as a
// city seen from above at night, in charcoal with teal and pale silver. A strange attractor is the shape a simple rule settles into when
// it is applied again and again to a point: the point never repeats and never leaves, and the places it keeps returning to draw a
// delicate figure. The rule here is Clifford's, which moves a point (x, y) to (sin(a y) + c cos(a x), sin(b x) + d cos(b y)). Eight
// points start from different places and are followed one step at a time, each step marking the dark with a faint spark, so the figure
// is built up from thousands of tiny lights as a city is built from its lamps: thin teal where the orbit passes quickly and pale
// silver where it lingers. The four numbers drift very slowly, so the whole map of streets bends and reforms, and what is not
// refreshed fades back into charcoal.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1212;
  const CYCLE = 260;
  const TRACERS = 8;
  const PER_FRAME = 5200;
  const FADE_SECONDS = 9;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let tx = null;
  let ty = null;
  let dust = null;
  let dustCtx = null;
  let backdrop = null;
  let front = null;
  let debt = 0;
  let phase = [0, 0, 0, 0];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    tx = new Float32Array(TRACERS);
    ty = new Float32Array(TRACERS);
    for (let i = 0; i < TRACERS; i++) { tx[i] = rng.range(-1, 1); ty[i] = rng.range(-1, 1); }
    debt = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#1b2224');
      g.addColorStop(1, '#0a0d0e');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    dust = Gallery.layer(ctx, function () {});
    dustCtx = dust.getContext('2d');
    front = Gallery.layer(ctx, function (c) {
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(220, 235, 236,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    // The four numbers drift slowly, so the figure bends and reforms.
    const a = -1.4 + 0.18 * Math.sin(time * 0.021 + phase[0]);
    const b = 1.6 + 0.16 * Math.sin(time * 0.017 + phase[1]);
    const c = 1.0 + 0.12 * Math.sin(time * 0.013 + phase[2]);
    const dd = 0.7 + 0.12 * Math.sin(time * 0.019 + phase[3]);
    const rx = 1 + Math.abs(c) + 0.15;
    const ry = 1 + Math.abs(dd) + 0.15;
    const sx = (w * 0.5) / rx;
    const sy = (h * 0.5) / ry;
    // Old sparks fade back into the dark.
    debt += d / FADE_SECONDS;
    if (debt >= 0.06) {
      dustCtx.globalCompositeOperation = 'source-over';
      dustCtx.fillStyle = 'rgba(0, 0, 0,' + (1 - Math.exp(-debt)).toFixed(3) + ')';
      dustCtx.fillRect(0, 0, w, h);
      debt = 0;
    }
    dustCtx.globalCompositeOperation = 'lighter';
    const per = Math.round(PER_FRAME / TRACERS);
    const teal = new Path2D();
    const silver = new Path2D();
    const px = Math.max(1, unit);
    for (let i = 0; i < TRACERS; i++) {
      let x = tx[i];
      let y = ty[i];
      for (let m = 0; m < per; m++) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + dd * Math.cos(b * y);
        const speed = Math.abs(nx - x) + Math.abs(ny - y);
        x = nx;
        y = ny;
        const X = w / 2 + x * sx;
        const Y = h / 2 + y * sy;
        (speed < 0.5 ? silver : teal).rect(X, Y, px, px);
      }
      tx[i] = x;
      ty[i] = y;
    }
    dustCtx.fillStyle = 'rgba(60, 150, 152, 0.1)';
    dustCtx.fill(teal);
    dustCtx.fillStyle = 'rgba(226, 236, 238, 0.09)';
    dustCtx.fill(silver);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(dust, 0, 0, size.width, size.height);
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
