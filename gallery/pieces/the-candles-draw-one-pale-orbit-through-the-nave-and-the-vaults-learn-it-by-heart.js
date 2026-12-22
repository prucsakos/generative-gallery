// The Candles Draw One Pale Orbit Through the Nave and the Vaults Learn It by Heart: a strange attractor drawn point by point, read as a
// cathedral lit by candles, in pastel colours on a pale background. A strange attractor is the shape a simple rule settles into when it
// is applied again and again to a point: the point never repeats and never leaves, and the places it keeps returning to draw a
// delicate figure. The rule here is Clifford's, which moves a point (x, y) to (sin(a y) + c cos(a x), sin(b x) + d cos(b y)). Seven
// points are followed one step at a time, and each step lays a little pigment in the cell it lands in, so the figure rises out of the
// pale ground like a stain of watercolour: butter where it is thin, then peach, rose, lilac and powder blue where the orbit passes
// most. The figure hangs in the nave of a cathedral; behind it stand the faint ribs of pointed arches, and along the
// foot a row of candles gives off a slow, warm flicker.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1818;
  const CYCLE = 280;
  const TRACERS = 7;
  const PER_FRAME = 56000;
  const CELL = 2; // css pixels per histogram cell
  // Pastel pigment from thin to dense.
  const RAMP = Gallery.createRamp([[252, 240, 206], [250, 214, 180], [240, 186, 196], [206, 178, 226], [160, 196, 226], [120, 150, 200]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let hist = null;
  let tx = null;
  let ty = null;
  let small = null;
  let sctx = null;
  let img = null;
  let backdrop = null;
  let front = null;
  let phase = [0, 0, 0, 0];
  let candles = [];

  function arch(c, x, base, wd, ht) {
    // A pointed arch: two arcs meeting at the apex.
    const r = wd;
    c.beginPath();
    c.moveTo(x - wd / 2, base);
    c.lineTo(x - wd / 2, base - ht);
    c.arc(x - wd / 2 + r, base - ht, r, Math.PI, Math.PI + Math.acos((r - wd / 2) / r), false);
    c.stroke();
    c.beginPath();
    c.moveTo(x + wd / 2, base);
    c.lineTo(x + wd / 2, base - ht);
    c.arc(x + wd / 2 - r, base - ht, r, 0, -Math.acos((r - wd / 2) / r), true);
    c.stroke();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cell = CELL * unit;
    gw = Math.ceil(w / cell);
    gh = Math.ceil(h / cell);
    hist = new Float32Array(gw * gh);
    small = document.createElement('canvas');
    small.width = gw;
    small.height = gh;
    sctx = small.getContext('2d');
    img = sctx.createImageData(gw, gh);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    tx = new Float32Array(TRACERS);
    ty = new Float32Array(TRACERS);
    for (let i = 0; i < TRACERS; i++) { tx[i] = rng.range(-1, 1); ty[i] = rng.range(-1, 1); }
    candles = [];
    const nC = 9;
    for (let i = 0; i < nC; i++) candles.push({ x: ((i + 0.5) / nC) * w, ph: rng.range(0, TAU), s: rng.range(0.8, 1.15) });
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f6f0e6');
      g.addColorStop(1, '#efe6da');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Ribs of pointed arches, faint and receding.
      c.lineWidth = Math.max(1, 1.2 * unit);
      const base = h * 1.02;
      for (let row = 0; row < 3; row++) {
        const wd = w / (3 + row * 1.4);
        const ht = h * (0.62 - row * 0.1);
        c.strokeStyle = 'rgba(186, 170, 190,' + (0.3 - row * 0.07).toFixed(2) + ')';
        for (let x = wd / 2 - (row % 2) * wd / 2; x < w + wd; x += wd) arch(c, x, base, wd * 0.96, ht);
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(120, 100, 120, 0)');
      v.addColorStop(1, 'rgba(120, 100, 120, 0.22)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.04, 0.12) + ')' : 'rgba(90, 70, 80,' + rng.range(0.03, 0.08) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    // The four numbers drift slowly, so the figure bends and reforms.
    const a = -1.7 + 0.06 * Math.sin(time * 0.019 + phase[0]);
    const b = 1.3 + 0.06 * Math.sin(time * 0.023 + phase[1]);
    const c = -0.1 + 0.05 * Math.sin(time * 0.017 + phase[2]);
    const d = -1.2 + 0.06 * Math.sin(time * 0.021 + phase[3]);
    const sx = gw / (2 * (1 + Math.abs(c) + 0.06)) * 0.9;
    const sy = gh / (2 * (1 + Math.abs(d) + 0.06)) * 0.94;
    const cx = gw / 2;
    const cy = gh / 2;
    const per = Math.round(PER_FRAME / TRACERS);
    for (let i = 0; i < TRACERS; i++) {
      let x = tx[i];
      let y = ty[i];
      for (let m = 0; m < per; m++) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + d * Math.cos(b * y);
        x = nx;
        y = ny;
        const X = (cx + x * sx) | 0;
        const Y = (cy + y * sy) | 0;
        if (X >= 0 && X < gw && Y >= 0 && Y < gh) hist[Y * gw + X] += 1;
      }
      tx[i] = x;
      ty[i] = y;
    }
    const data = img.data;
    const n = gw * gh;
    const gain = 0.007;
    for (let k = 0, p = 0; k < n; k++, p += 4) {
      const v = hist[k];
      hist[k] = v * 0.9995;
      const tt = Math.min(1, Math.log(1 + v * gain) / 3.9);
      const ci = ((tt * 255) | 0) * 3;
      data[p] = RAMP[ci];
      data[p + 1] = RAMP[ci + 1];
      data[p + 2] = RAMP[ci + 2];
      data[p + 3] = Math.min(255, (tt * 2.4 * 255) | 0);
    }
    sctx.putImageData(img, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, gw * CELL * unit, gh * CELL * unit);
    // The candles along the foot of the nave.
    for (let i = 0; i < candles.length; i++) {
      const cd = candles[i];
      const fl = 0.85 + 0.15 * Math.sin(time * 2.6 + cd.ph) * Math.sin(time * 1.1 + cd.ph * 2);
      const x = cd.x;
      const y = h * 0.955;
      const r = 46 * unit * cd.s * fl;
      const g = ctx.createRadialGradient(x, y - 10 * unit, 0, x, y - 10 * unit, r);
      g.addColorStop(0, 'rgba(255, 206, 110, 0.8)');
      g.addColorStop(1, 'rgba(255, 206, 110, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - 10 * unit - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(236, 224, 208, 0.95)';
      ctx.fillRect(x - 2.5 * unit, y, 5 * unit, 22 * unit);
      ctx.fillStyle = 'rgb(255, 188, 84)';
      ctx.beginPath();
      ctx.ellipse(x, y - 5 * unit, 2.4 * unit * fl, 6.5 * unit * fl, 0, 0, TAU);
      ctx.fill();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
