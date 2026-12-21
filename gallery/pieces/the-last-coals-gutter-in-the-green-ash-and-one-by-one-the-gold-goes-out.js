// The Last Coals Gutter in the Green Ash and One by One the Gold Goes Out: a reaction diffusion simulation, read as embers in a
// dying fire, in muted greens and gold. Reaction diffusion (here the Gray-Scott model) is two chemicals spreading across a
// grid, one of which feeds on the other: where a little of the second is dropped, it eats the first and spreads, and with
// these settings it forms round spots that grow and split. The spots are the embers. They start thick near the bottom of the
// window, where the heat is, and spread upward, and their colour runs from pale gold at the core through gold and olive to
// moss green and green-black ash at the edge. The kill rate of the second chemical is higher toward the top, so the spots
// cannot live there and the fire has a flat, ragged top. Slowly it rises everywhere, so the
// embers shrink and go out one after another, from the top down, until only a few last ones glow low in the ash. A few
// sparks drift up and out, and each ember flickers a little on its own.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const BUDGET = 70000;
  const STEPS = 3; // simulation steps per frame
  const DU = 0.2097;
  const DV = 0.105;
  const F = 0.0367;
  const K_START = 0.0640;
  const K_END = 0.0676; // the kill rate rises to this, and the spots can no longer live
  const DIE_START = 38; // seconds before the kill rate starts to rise
  const DIE_SECONDS = 120; // seconds over which it rises
  const SPARKS = 36;

  // Colour from the concentration: green-black ash, moss, olive, gold, pale gold.
  const STOPS = [
    [4, 8, 6],
    [26, 46, 32],
    [78, 112, 56],
    [206, 160, 54],
    [255, 232, 168],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    const e = f * f * (3 - 2 * f);
    for (let c = 0; c < 3; c++) RAMP[i * 3 + c] = STOPS[k][c] + (STOPS[k + 1][c] - STOPS[k][c]) * e;
  }

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let u = null;
  let v = null;
  let u2 = null;
  let v2 = null;
  let rowTop = null; // extra kill rate for each row: higher at the top, so the top dies first
  let flick = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let sparks = [];
  let xm = null;
  let xp = null;
  let kNow = K_START;
  let alive = 1;
  let quiet = 0;
  let clock = 0;
  let frame = 0;

  function dropSeed(cx, cy, r) {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        const gx = Math.floor(cx) + x;
        const gy = Math.floor(cy) + y;
        if (gx < 0 || gx >= gw || gy < 0 || gy >= gh) continue;
        v[gy * gw + gx] = 0.5;
        u[gy * gw + gx] = 0.25;
      }
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    u = new Float32Array(gw * gh).fill(1);
    v = new Float32Array(gw * gh);
    u2 = new Float32Array(gw * gh);
    v2 = new Float32Array(gw * gh);
    flick = new Float32Array(gw * gh);
    for (let i = 0; i < flick.length; i++) flick[i] = rng.next() * TAU;
    rowTop = new Float32Array(gh);
    for (let y = 0; y < gh; y++) rowTop[y] = 0.0034 * Math.pow(1 - y / gh, 1.6);
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) { xm[x] = Math.max(0, x - 1); xp[x] = Math.min(gw - 1, x + 1); }
    kNow = K_START;
    alive = 1;
    quiet = 0;
    clock = 0;
    frame = 0;
    // Seeds: thick near the bed of the fire at the bottom, thinning upward.
    for (let i = 0; i < 70; i++) {
      const y = gh * (1 - Math.pow(rng.next(), 1.7) * 0.8);
      dropSeed(rng.range(0.04, 0.96) * gw, y, 3 + Math.floor(rng.next() * 2));
    }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    sparks = [];
    for (let k = 0; k < SPARKS; k++) sparks.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(10, 30), s: rng.range(0.6, 1.5), ph: rng.range(0, TAU) });
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h * 0.62, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(2, 5, 3, 0)');
    g.addColorStop(1, 'rgba(2, 5, 3, 0.62)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function step() {
    for (let y = 0; y < gh; y++) {
      const up = Math.max(0, y - 1) * gw;
      const mid = y * gw;
      const dn = Math.min(gh - 1, y + 1) * gw;
      const K = kNow + rowTop[y];
      for (let x = 0; x < gw; x++) {
        const i = mid + x;
        const a = u[i];
        const b = v[i];
        const lu = u[up + x] + u[dn + x] + u[mid + xm[x]] + u[mid + xp[x]] - 4 * a;
        const lv = v[up + x] + v[dn + x] + v[mid + xm[x]] + v[mid + xp[x]] - 4 * b;
        const r = a * b * b;
        u2[i] = a + DU * lu - r + F * (1 - a);
        v2[i] = b + DV * lv + r - (F + K) * b;
      }
    }
    let t = u; u = u2; u2 = t;
    t = v; v = v2; v2 = t;
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    let m = (time - DIE_START) / DIE_SECONDS;
    m = m < 0 ? 0 : m > 1 ? 1 : m;
    kNow = K_START + (K_END - K_START) * m * m * (3 - 2 * m);
    for (let s = 0; s < STEPS; s++) step();

    // Count the cells that still glow, now and then, to know when the fire is out.
    if ((frame++ & 15) === 0) {
      let c = 0;
      for (let i = 0; i < v.length; i += 3) if (v[i] > 0.15) c++;
      alive = c;
      if (time > DIE_START + 20 && alive < 25) quiet += 16 * dt; else quiet = 0;
    }

    const d = image.data;
    const n = gw * gh;
    const tt = time * 1.6;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const c0 = v[i];
      // The glow of each ember flickers a little; the faint edge does not.
      let c = c0 * 2.25 * (1 + 0.1 * Math.sin(tt + flick[i]) * (c0 > 0.12 ? 1 : 0));
      c = c > 1 ? 1 : c < 0 ? 0 : c;
      const idx = (c * 255) | 0;
      d[o] = RAMP[idx * 3];
      d[o + 1] = RAMP[idx * 3 + 1];
      d[o + 2] = RAMP[idx * 3 + 2];
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);

    // Sparks drift up and out, fading as they climb, and fewer of them as the fire dies.
    const stepT = Math.min(dt, 0.05);
    const life = 1 - m * 0.85;
    ctx.fillStyle = 'rgba(240, 200, 110, 1)';
    for (let k = 0; k < sparks.length; k++) {
      const sp = sparks[k];
      sp.y -= sp.v * stepT * unit;
      sp.x += Math.sin(time * 0.6 + sp.ph) * 7 * stepT * unit;
      if (sp.y < -4) { sp.y = h * rng.range(0.7, 1.02); sp.x = rng.range(0, w); }
      const a = Math.max(0, Math.min(1, sp.y / h)) * 0.7 * life * (k / sparks.length < life ? 1 : 0);
      if (a <= 0.02) continue;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.s * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
    done: function () { return quiet > 6; },
  });
})();
