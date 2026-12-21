// The Wells Draw Their White Dust into One Red Eye and the Storm Closes Over the Pass: a particle system pulled by moving
// gravity wells, read as a storm gathering, in off white and one vivid red on near black. A gravity well is a point that
// pulls every particle toward it, harder the nearer they come. Here four wells wander across the window and four
// thousand fine particles of off-white dust fall toward them, curving as they go because each pull also carries a small
// sideways swirl, so the dust streams into long arcs and spirals that leave faint trails. One of the wells is the red
// eye of the storm: the dust it captures burns vivid red. Over the course of the piece the wells drift inward toward
// each other, the pulls strengthen and the streams crowd together, as clouds do when a front closes in.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4747;
  const COUNT = 4200;
  const WELLS = 4;
  const SOFT = 0.1; // softening radius, in shorter sides
  const SWIRL = 0.55; // sideways share of each pull
  const DAMP = 0.42;
  const MAX_SPEED = 0.34; // shorter sides per second
  const CYCLE = 200;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let trails = null;
  let tctx = null;
  let debt = 0;
  let veil = null;
  let px = null;
  let py = null;
  let vx = null;
  let vy = null;
  let wells = [];
  const wx = new Float64Array(WELLS);
  const wy = new Float64Array(WELLS);

  function scatter(i, edge) {
    if (edge) {
      const side = rng.next();
      if (side < 0.25) { px[i] = rng.next() * w; py[i] = -2; }
      else if (side < 0.5) { px[i] = rng.next() * w; py[i] = h + 2; }
      else if (side < 0.75) { px[i] = -2; py[i] = rng.next() * h; }
      else { px[i] = w + 2; py[i] = rng.next() * h; }
    } else {
      px[i] = rng.next() * w;
      py[i] = rng.next() * h;
    }
    vx[i] = (rng.next() - 0.5) * 0.04;
    vy[i] = (rng.next() - 0.5) * 0.04;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    px = new Float32Array(COUNT);
    py = new Float32Array(COUNT);
    vx = new Float32Array(COUNT); // velocities in shorter sides per second
    vy = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) scatter(i, false);
    wells = [];
    for (let k = 0; k < WELLS; k++) {
      wells.push({
        ax: rng.range(0.22, 0.4), ay: rng.range(0.18, 0.34),
        fx: rng.range(0.012, 0.024), fy: rng.range(0.012, 0.024),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        mass: k === 0 ? 1.25 : rng.range(0.75, 1.0),
        red: k === 0,
      });
    }
    const dpr = ctx.canvas.width / w;
    trails = document.createElement('canvas');
    trails.width = ctx.canvas.width;
    trails.height = ctx.canvas.height;
    tctx = trails.getContext('2d');
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    debt = 0;
    veil = document.createElement('canvas');
    veil.width = ctx.canvas.width;
    veil.height = ctx.canvas.height;
    const vc = veil.getContext('2d');
    vc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = vc.createRadialGradient(w / 2, h / 2, short * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(3, 3, 5, 0)');
    g.addColorStop(1, 'rgba(3, 3, 5, 0.65)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
  }

  function draw(ctx, size, dt, time) {
    const k = Math.min(1, time / (CYCLE - 40));
    const gather = k * k * (3 - 2 * k); // 0 at the start, 1 when the storm has closed in
    const spread = 1 - 0.55 * gather;
    const pull = 0.05 * (0.8 + 0.7 * gather);
    for (let s = 0; s < WELLS; s++) {
      const o = wells[s];
      wx[s] = w * 0.5 + w * o.ax * spread * Math.sin(time * o.fx * TAU + o.px);
      wy[s] = h * 0.5 + h * o.ay * spread * Math.sin(time * o.fy * TAU + o.py);
    }

    const step = Math.min(dt, 0.04);
    const inv = 1 / short;
    const white = new Path2D();
    const red = new Path2D();
    const redMid = new Path2D();
    const redFar = new Path2D();
    const damp = Math.exp(-DAMP * step);
    for (let i = 0; i < COUNT; i++) {
      const x0 = px[i];
      const y0 = py[i];
      let ax = 0;
      let ay = 0;
      let near = 1e9;
      let nearWell = 0;
      for (let s = 0; s < WELLS; s++) {
        const dx = (wx[s] - x0) * inv;
        const dy = (wy[s] - y0) * inv;
        const d2 = dx * dx + dy * dy;
        const f = pull * wells[s].mass / (d2 + SOFT * SOFT);
        ax += f * (dx + SWIRL * -dy);
        ay += f * (dy + SWIRL * dx);
        if (d2 < near) { near = d2; nearWell = s; }
      }
      let nvx = (vx[i] + ax * step) * damp;
      let nvy = (vy[i] + ay * step) * damp;
      const sp = Math.hypot(nvx, nvy);
      if (sp > MAX_SPEED) { nvx *= MAX_SPEED / sp; nvy *= MAX_SPEED / sp; }
      vx[i] = nvx;
      vy[i] = nvy;
      const x1 = x0 + nvx * short * step;
      const y1 = y0 + nvy * short * step;
      px[i] = x1;
      py[i] = y1;
      const isRed = wells[nearWell].red;
      const path = isRed && near < 0.012 ? red : isRed && near < 0.04 ? redMid : isRed && near < 0.09 ? redFar : white;
      path.moveTo(x0, y0);
      path.lineTo(x1, y1);
      // Dust that falls into a well, or leaves the window, begins again at an edge.
      if (near < 0.0004 || x1 < -20 || x1 > w + 20 || y1 < -20 || y1 > h + 20) scatter(i, true);
    }

    // Fade the trails in steps large enough for 8-bit alpha, then lay the new strokes.
    debt += 0.55 * step;
    if (debt >= 0.05) {
      tctx.globalCompositeOperation = 'destination-out';
      tctx.globalAlpha = debt;
      tctx.fillStyle = '#000';
      tctx.fillRect(0, 0, w, h);
      tctx.globalAlpha = 1;
      debt = 0;
    }
    tctx.globalCompositeOperation = 'source-over';
    tctx.lineCap = 'round';
    tctx.lineWidth = Math.max(0.9, 1.1 * unit);
    tctx.strokeStyle = 'rgba(238, 232, 218, 0.34)';
    tctx.stroke(white);
    tctx.strokeStyle = 'rgba(244, 28, 48, 0.2)';
    tctx.stroke(redFar);
    tctx.strokeStyle = 'rgba(244, 28, 48, 0.5)';
    tctx.stroke(redMid);
    tctx.strokeStyle = 'rgba(248, 32, 52, 0.9)';
    tctx.stroke(red);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(trails, 0, 0, size.width, size.height);

    // The eye of the storm.
    const rx = wx[0];
    const ry = wy[0];
    const gr = ctx.createRadialGradient(rx, ry, 0, rx, ry, 46 * unit);
    gr.addColorStop(0, 'rgba(255, 60, 70, 0.55)');
    gr.addColorStop(1, 'rgba(240, 24, 44, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(rx, ry, 46 * unit, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 28, 48, 1)';
    ctx.beginPath();
    ctx.arc(rx, ry, 2.6 * unit, 0, TAU);
    ctx.fill();
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
