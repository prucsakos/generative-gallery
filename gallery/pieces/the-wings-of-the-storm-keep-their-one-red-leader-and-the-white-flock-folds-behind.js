// The Wings of the Storm Keep Their One Red Leader and the White Flock Folds Behind: a strange attractor drawn point by point, read as
// migrating birds, in off white and one vivid red on near black. A strange attractor is the shape a chaotic system settles into: the
// Lorenz system, which began as a crude model of air rising in a storm, never repeats and never leaves its two-winged figure, so
// that any point placed near it is drawn onto the wings and circles first one and then the other without end. Here twenty-five
// hundred points are each moved along the Lorenz equations a little every frame, and each is drawn as one white dot on a field that
// fades to black over about a second and a half, so the figure is traced out by a flock of points, and the wings seem full of
// birds. The figure is turned slowly to and fro, so it is seen from a changing angle. One point, with its long trail and a short
// line of followers set behind it on the same path, is drawn in red: the leader of the flock and the birds that follow it.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9090;
  const FLOCK = 2500;
  const SUBSTEPS = 4;
  const STEP = 0.0026; // time in the Lorenz system for each substep
  const FADE_SECONDS = 1.5;
  const CYCLE = 260;
  const TRAIL = 320; // frames of the red leader's path that are drawn
  const FOLLOWERS = 8;
  const LAG = 34; // frames between one red bird and the next
  const SIGMA = 10;
  const RHO = 28;
  const BETA = 8 / 3;
  const BG = [5, 5, 8];
  const WHITE = [244, 240, 230];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let density = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let X = null;
  let Y = null;
  let Z = null;
  let lead = [0, 0, 0];
  let history = null; // the leader's recent positions, as x, y, z triples in a ring
  let head = 0;
  let phase = 0;
  let sx = 1;
  let sy = 1;
  let cx = 0;
  let cy = 0;
  let table = null;

  function derive(x, y, z, out) {
    out[0] = SIGMA * (y - x);
    out[1] = x * (RHO - z) - y;
    out[2] = x * y - BETA * z;
  }
  const k1 = [0, 0, 0];
  const k2 = [0, 0, 0];
  function advance(p, dt) {
    derive(p[0], p[1], p[2], k1);
    derive(p[0] + k1[0] * dt / 2, p[1] + k1[1] * dt / 2, p[2] + k1[2] * dt / 2, k2);
    p[0] += k2[0] * dt;
    p[1] += k2[1] * dt;
    p[2] += k2[2] * dt;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const grid = Gallery.gridForBudget(420000, size, 24);
    gw = grid.width;
    gh = grid.height;
    density = new Float32Array(gw * gh);
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    phase = rng.range(0, TAU);
    // Run one point for a while so it is on the figure, then set the flock along that path at random moments.
    const p = [rng.range(-5, 5), rng.range(-5, 5), rng.range(20, 30)];
    for (let i = 0; i < 4000; i++) advance(p, 0.005);
    X = new Float32Array(FLOCK);
    Y = new Float32Array(FLOCK);
    Z = new Float32Array(FLOCK);
    for (let i = 0; i < FLOCK; i++) {
      const steps = Math.floor(rng.range(0, 3000));
      for (let s = 0; s < steps; s++) advance(p, 0.004);
      X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2];
    }
    lead = [p[0], p[1], p[2]];
    const ringLen = TRAIL + LAG * FOLLOWERS + 4;
    history = new Float32Array(ringLen * 3);
    for (let i = 0; i < ringLen; i++) {
      advance(lead, STEP * SUBSTEPS);
      history[i * 3] = lead[0]; history[i * 3 + 1] = lead[1]; history[i * 3 + 2] = lead[2];
    }
    head = ringLen - 1;
    // The figure is about 44 wide and 50 tall; stretch it to fill the window.
    sy = (h * 0.88) / 50;
    sx = Math.min(sy * 2.1, (w * 0.9) / 44);
    cx = w / 2;
    cy = h * 0.5 + 25 * sy;
    table = new Uint8ClampedArray(1024 * 3);
    for (let i = 0; i < 1024; i++) {
      const tone = 1 - Math.exp(-(i / 1023) * 6);
      table[i * 3] = BG[0] + (WHITE[0] - BG[0]) * tone;
      table[i * 3 + 1] = BG[1] + (WHITE[1] - BG[1]) * tone;
      table[i * 3 + 2] = BG[2] + (WHITE[2] - BG[2]) * tone;
    }
  }

  // Where a point of the figure lands on the window, for the angle of view.
  function project(x, y, z, c, s, out) {
    const xr = x * c + y * s;
    out[0] = cx + xr * sx;
    out[1] = cy - z * sy;
    out[2] = -x * s + y * c; // depth
  }

  const pt = [0, 0, 0];

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    const theta = 0.55 * Math.sin(time * 0.045 + phase);
    const c = Math.cos(theta);
    const s = Math.sin(theta);

    // The field fades, by the same share each frame.
    const keep = Math.exp(-d / FADE_SECONDS);
    for (let i = 0; i < density.length; i++) density[i] *= keep;

    const p = [0, 0, 0];
    for (let i = 0; i < FLOCK; i++) {
      p[0] = X[i]; p[1] = Y[i]; p[2] = Z[i];
      for (let k = 0; k < SUBSTEPS; k++) advance(p, STEP);
      X[i] = p[0]; Y[i] = p[1]; Z[i] = p[2];
      project(p[0], p[1], p[2], c, s, pt);
      const gx = Math.floor((pt[0] / w) * gw);
      const gy = Math.floor((pt[1] / h) * gh);
      if (gx >= 0 && gx < gw && gy >= 0 && gy < gh) density[gy * gw + gx] += 1;
    }
    // The leader moves on, and its path is kept.
    for (let k = 0; k < SUBSTEPS; k++) advance(lead, STEP);
    head = (head + 1) % (history.length / 3);
    history[head * 3] = lead[0]; history[head * 3 + 1] = lead[1]; history[head * 3 + 2] = lead[2];

    const img = image.data;
    const n = gw * gh;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      let v = density[i] * 38;
      v = v > 1023 ? 1023 : v;
      const t = (v | 0) * 3;
      img[o] = table[t];
      img[o + 1] = table[t + 1];
      img[o + 2] = table[t + 2];
      img[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);

    // The red leader's trail, and the followers on the same path.
    const ring = history.length / 3;
    function at(back, out) {
      const k = (head - back + ring * 4) % ring;
      project(history[k * 3], history[k * 3 + 1], history[k * 3 + 2], c, s, out);
    }
    const a = [0, 0, 0];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const chunks = 16;
    for (let q = 0; q < chunks; q++) {
      ctx.beginPath();
      const from = Math.floor((q / chunks) * TRAIL);
      const to = Math.floor(((q + 1) / chunks) * TRAIL);
      at(to, a);
      ctx.moveTo(a[0], a[1]);
      for (let b = to - 1; b >= from; b--) { at(b, a); ctx.lineTo(a[0], a[1]); }
      const f = 1 - q / chunks;
      ctx.strokeStyle = 'rgba(255, 30, 46,' + (0.06 + 0.8 * f * f).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, (0.8 + 1.8 * f) * unit);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j <= FOLLOWERS; j++) {
      at(j * LAG, a);
      const r = (j === 0 ? 5.5 : 3.2) * unit;
      const g = ctx.createRadialGradient(a[0], a[1], 0, a[0], a[1], r * 4);
      g.addColorStop(0, 'rgba(255, 40, 56,' + (j === 0 ? 0.9 : 0.6) + ')');
      g.addColorStop(1, 'rgba(255, 20, 40, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(a[0] - r * 4, a[1] - r * 4, r * 8, r * 8);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let j = 0; j <= FOLLOWERS; j++) {
      at(j * LAG, a);
      ctx.fillStyle = j === 0 ? '#ffb4ba' : '#ff4a5a';
      ctx.beginPath();
      ctx.arc(a[0], a[1], (j === 0 ? 2.6 : 1.7) * unit, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
