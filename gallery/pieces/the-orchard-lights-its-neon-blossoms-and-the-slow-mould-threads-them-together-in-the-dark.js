// The Orchard Lights Its Neon Blossoms and the Slow Mould Threads Them Together in the Dark: a slime mold simulation where agents
// follow and reinforce fading trails, read as an orchard in bloom at night, in neon colours on near black. Slime mold is a living
// organism that, with no brain, finds efficient paths between sources of food: here that is imitated with thousands of small agents,
// each of which leaves a trail as it moves, smells the trail ahead of it to the left, front and right, and turns toward the strongest
// scent, so the paths that are used get stronger while the trail slowly spreads and fades. Out of that alone, bright veins form and
// join. The orchard is a staggered grid of trees, each giving off a steady scent of blossom, so the mould gathers round every tree
// in a glowing ring and then threads from tree to tree. Veins glow violet, magenta, cyan and lime on near black.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1313;
  const CYCLE = 280;
  const CELL = 3; // css pixels per simulated cell
  const AGENTS = 9000;
  const RAMP = Gallery.createRamp([[3, 2, 8], [40, 8, 110], [190, 20, 190], [255, 50, 170], [40, 200, 255], [170, 255, 120], [250, 255, 230]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let trail = null;
  let tmp = null;
  let ax = null;
  let ay = null;
  let aa = null;
  let trees = [];
  let small = null;
  let sctx = null;
  let img = null;
  let front = null;
  let acc = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cell = CELL * unit;
    gw = Math.ceil(w / cell);
    gh = Math.ceil(h / cell);
    trail = new Float32Array(gw * gh);
    tmp = new Float32Array(gw * gh);
    small = document.createElement('canvas');
    small.width = gw;
    small.height = gh;
    sctx = small.getContext('2d');
    img = sctx.createImageData(gw, gh);
    // A staggered orchard: trees in offset rows.
    trees = [];
    const rowsT = 4;
    const colsT = Math.max(4, Math.round(rowsT * (w / h) * 1.05));
    for (let j = 0; j < rowsT; j++) {
      for (let i = 0; i < colsT; i++) {
        const x = ((i + (j % 2 ? 0.9 : 0.4)) / colsT) * gw;
        const y = ((j + 0.5) / rowsT) * gh;
        trees.push([x + rng.range(-2, 2), y + rng.range(-2, 2), rng.range(0.7, 1)]);
      }
    }
    ax = new Float32Array(AGENTS);
    ay = new Float32Array(AGENTS);
    aa = new Float32Array(AGENTS);
    for (let i = 0; i < AGENTS; i++) {
      const tr = trees[(rng.next() * trees.length) | 0];
      const r = rng.range(4, 22);
      const a = rng.range(0, TAU);
      ax[i] = Gallery.clamp(tr[0] + Math.cos(a) * r, 1, gw - 2);
      ay[i] = Gallery.clamp(tr[1] + Math.sin(a) * r, 1, gh - 2);
      aa[i] = rng.range(0, TAU);
    }
    acc = 0;
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(2, 1, 5, 0)');
      v.addColorStop(1, 'rgba(2, 1, 5, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function sense(x, y) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= gw || iy >= gh) return 0;
    return trail[iy * gw + ix];
  }

  function step() {
    const SD = 6;
    const SA = 0.8;
    const TURN = 0.3;
    for (let i = 0; i < AGENTS; i++) {
      const a = aa[i];
      const x = ax[i];
      const y = ay[i];
      const f = sense(x + Math.cos(a) * SD, y + Math.sin(a) * SD);
      const l = sense(x + Math.cos(a - SA) * SD, y + Math.sin(a - SA) * SD);
      const r = sense(x + Math.cos(a + SA) * SD, y + Math.sin(a + SA) * SD);
      if (f > l && f > r) { /* keep going */ }
      else if (l > r) aa[i] -= TURN;
      else if (r > l) aa[i] += TURN;
      else aa[i] += (rng.next() < 0.5 ? -1 : 1) * TURN * 0.25;
      aa[i] += (rng.next() - 0.5) * 0.5;
      let nx = x + Math.cos(aa[i]) * 1.1;
      let ny = y + Math.sin(aa[i]) * 1.1;
      if (nx < 1 || nx >= gw - 1 || ny < 1 || ny >= gh - 1) {
        aa[i] = Math.atan2(gh / 2 - y, gw / 2 - x) + (rngJitter() - 0.5);
        nx = Gallery.clamp(nx, 1, gw - 2);
        ny = Gallery.clamp(ny, 1, gh - 2);
      }
      ax[i] = nx;
      ay[i] = ny;
      trail[(ny | 0) * gw + (nx | 0)] = Math.min(6, trail[(ny | 0) * gw + (nx | 0)] + 0.16);
    }
    // Each tree gives off a steady scent of blossom.
    for (let t = 0; t < trees.length; t++) {
      const tr = trees[t];
      const cx = tr[0] | 0;
      const cy = tr[1] | 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const X = cx + dx;
          const Y = cy + dy;
          if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue;
          trail[Y * gw + X] += 0.9 * tr[2] / (1 + dx * dx + dy * dy);
        }
      }
    }
    // Diffuse (a small blur) and fade.
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const k = y * gw + x;
        const xl = x > 0 ? k - 1 : k;
        const xr = x < gw - 1 ? k + 1 : k;
        tmp[k] = (trail[xl] + trail[k] * 2 + trail[xr]) * 0.25;
      }
    }
    for (let y = 0; y < gh; y++) {
      const yu = (y > 0 ? y - 1 : y) * gw;
      const yd = (y < gh - 1 ? y + 1 : y) * gw;
      for (let x = 0; x < gw; x++) {
        const k = y * gw + x;
        trail[k] = (tmp[yu + x] + tmp[k] * 2 + tmp[yd + x]) * 0.25 * 0.9;
      }
    }
  }

  function rngJitter() { return rng.next(); }

  function draw(ctx, size, dt, time) {
    acc += Math.min(dt, 0.05);
    let steps = 0;
    while (acc >= 1 / 60 && steps < 2) { step(); acc -= 1 / 60; steps++; }
    if (acc > 0.1) acc = 0;
    const data = img.data;
    const n = gw * gh;
    for (let k = 0, p = 0; k < n; k++, p += 4) {
      const v = trail[k];
      const ci = Math.min(255, (v * 90) | 0) * 3;
      data[p] = RAMP[ci];
      data[p + 1] = RAMP[ci + 1];
      data[p + 2] = RAMP[ci + 2];
      data[p + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const cell = CELL * unit;
    ctx.drawImage(small, 0, 0, gw * cell, gh * cell);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
