// The Aurora Hangs Its Grey Curtains From One Cold Thread and the Night Keeps Their Folds: a reaction diffusion simulation, read as
// the northern lights, in monochrome with fine grain. Reaction diffusion here is the Gray-Scott model: two chemicals share a grid,
// one feeds on the other, and both spread out at different speeds. From that alone, spots, stripes and labyrinths grow by
// themselves. In this piece the second chemical spreads faster along the up-and-down direction than across, so its stripes
// stand upright and fold into long hanging curtains, the way an aurora hangs from a line in the sky. A few seeds are laid along a
// slowly wavering arc across the upper window, and the curtains grow downward from it. A soft envelope fades them toward the
// horizon, and they shimmer: their brightness drifts in slow waves across the window. Everything is drawn in greys on near
// black, under a fixed fine grain, with a low dark horizon at the foot.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3939;
  const BUDGET = 70000;
  const STEPS = 3;
  const DU = 0.2097;
  const DV = 0.105;
  const AX = 0.55; // how strongly the chemicals spread across the window
  const AY = 1.6; // and up and down, so the stripes stand upright
  const F = 0.046;
  const K = 0.0625;
  const CYCLE = 220;

  const RAMP = Gallery.createRamp([[3, 3, 4], [34, 36, 38], [120, 124, 128], [226, 229, 232], [255, 255, 255]]);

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
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let grain = null;
  let phase = [0, 0, 0];
  let env = null;
  let xm = null;
  let xp = null;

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
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) { xm[x] = Math.max(0, x - 1); xp[x] = Math.min(gw - 1, x + 1); }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    // Seeds along a wavering arc across the upper window.
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const y = gh * (0.2 + 0.12 * Math.sin(t * 5 + phase[0]) + 0.05 * Math.sin(t * 13 + phase[1]) + 0.1 * (t - 0.5) * (t - 0.5));
      dropSeed(gw * (0.04 + 0.92 * t) + rng.range(-2, 2), y + rng.range(-2, 2), 2);
    }
    // The envelope: the curtains fade toward the horizon and the corners.
    env = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      const fy = y / gh;
      const down = Gallery.smoothstep(0.88, 0.5, fy); // faint toward the horizon
      const up = Gallery.smoothstep(0.0, 0.12, fy);
      for (let x = 0; x < gw; x++) {
        const fx = x / gw;
        const side = 0.55 + 0.45 * Math.sin(fx * Math.PI);
        env[y * gw + x] = down * (0.35 + 0.65 * up) * side;
      }
    }
    grain = Gallery.layer(ctx, function (c) {
      const n = Math.round(Gallery.clamp((w * h) / 16, 8000, 70000));
      for (let i = 0; i < n; i++) {
        c.fillStyle = rng.next() < 0.55 ? 'rgba(255, 255, 255,' + rng.range(0.03, 0.12) + ')' : 'rgba(0, 0, 0,' + rng.range(0.1, 0.25) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
      // The low dark horizon.
      c.fillStyle = '#040405';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (0.93 - 0.025 * Math.sin(x / w * 6 + phase[2]) - 0.012 * Math.sin(x / w * 23 + phase[0])));
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vg.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = vg;
      c.fillRect(0, 0, w, h);
    });
  }

  function step() {
    for (let y = 0; y < gh; y++) {
      const up = Math.max(0, y - 1) * gw;
      const mid = y * gw;
      const dn = Math.min(gh - 1, y + 1) * gw;
      for (let x = 0; x < gw; x++) {
        const i = mid + x;
        const a = u[i];
        const b = v[i];
        const lu = AX * (u[mid + xm[x]] + u[mid + xp[x]] - 2 * a) + AY * (u[up + x] + u[dn + x] - 2 * a);
        const lv = AX * (v[mid + xm[x]] + v[mid + xp[x]] - 2 * b) + AY * (v[up + x] + v[dn + x] - 2 * b);
        const r = a * b * b;
        u2[i] = a + DU * lu - r + F * (1 - a);
        v2[i] = b + DV * lv + r - (F + K) * b;
      }
    }
    let t = u; u = u2; u2 = t;
    t = v; v = v2; v2 = t;
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS; s++) step();
    const d = image.data;
    for (let y = 0, o = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++, o += 4) {
        const i = y * gw + x;
        // A slow shimmer drifting across the window.
        const shim = 0.8 + 0.2 * Math.sin(x * 0.045 + time * 0.6 + phase[1]) * Math.sin(y * 0.02 - time * 0.3 + phase[2]);
        let c = v[i] * 2.6 * env[i] * shim;
        c = c > 1 ? 1 : c < 0 ? 0 : c;
        const idx = (c * 255) | 0;
        d[o] = RAMP[idx * 3];
        d[o + 1] = RAMP[idx * 3 + 1];
        d[o + 2] = RAMP[idx * 3 + 2];
        d[o + 3] = 255;
      }
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(grain, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
