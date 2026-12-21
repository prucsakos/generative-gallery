// The Deep Draws Its Silver Roads Through the Teal Dark and Lets the Old Ones Fade: a slime mold simulation where agents
// follow and reinforce fading trails, read as the deep ocean, in charcoal with teal and pale silver. Slime mold
// (Physarum) is a single-celled organism that finds its way by leaving a chemical trail and steering toward the
// trails it smells. Here nine thousand tiny agents do the same on a torus of cells: each moves a step, drops a
// little trail where it stands, and looks ahead to the left, straight on and to the right, turning toward the
// strongest trail. The trail slowly spreads and fades, so trails that are not used are forgotten. Agents therefore pile
// onto the same roads, which grow brighter, and a web of veins appears, shifts and re-knits itself over the
// whole window. The trail is drawn from charcoal through deep teal to pale silver where it is strongest, like
// light on the lines of some living thing far below the surface, and a few flakes of marine snow drift down.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6060;
  const BUDGET = 96000; // cells of the trail grid
  const AGENTS = 9500;
  const SENSE_DIST = 7;
  const SENSE_ANGLE = 0.5;
  const TURN = 0.36;
  const DEPOSIT = 0.3;
  const DECAY = 0.92;
  const MIX = 0.55; // how much of each cell is replaced by the average of its neighbours each step
  const CAP = 0.62; // a cell never holds more than this, so one road cannot swallow the agents
  const FLAKES = 90;

  // Colour ramp: charcoal, deep teal, teal, pale silver.
  const STOPS = [
    [16, 20, 24],
    [18, 70, 78],
    [30, 150, 156],
    [222, 234, 238],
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
  let trail = null;
  let tmp = null;
  let ax = null;
  let ay = null;
  let aa = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let flakes = [];
  let xm = null;
  let xp = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    trail = new Float32Array(gw * gh);
    tmp = new Float32Array(gw * gh);
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) { xm[x] = (x + gw - 1) % gw; xp[x] = (x + 1) % gw; }
    ax = new Float32Array(AGENTS);
    ay = new Float32Array(AGENTS);
    aa = new Float32Array(AGENTS);
    for (let i = 0; i < AGENTS; i++) {
      ax[i] = rng.next() * gw;
      ay[i] = rng.next() * gh;
      aa[i] = rng.next() * TAU;
    }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    flakes = [];
    for (let k = 0; k < FLAKES; k++) flakes.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(5, 14), s: rng.range(0.6, 1.6), ph: rng.range(0, TAU) });
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(4, 8, 10, 0)');
    g.addColorStop(1, 'rgba(4, 8, 10, 0.62)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function sample(x, y) {
    let ix = Math.floor(x) % gw;
    let iy = Math.floor(y) % gh;
    if (ix < 0) ix += gw;
    if (iy < 0) iy += gh;
    return trail[iy * gw + ix];
  }

  function step() {
    for (let i = 0; i < AGENTS; i++) {
      const a = aa[i];
      const x = ax[i];
      const y = ay[i];
      const f = sample(x + Math.cos(a) * SENSE_DIST, y + Math.sin(a) * SENSE_DIST);
      const l = sample(x + Math.cos(a - SENSE_ANGLE) * SENSE_DIST, y + Math.sin(a - SENSE_ANGLE) * SENSE_DIST);
      const r = sample(x + Math.cos(a + SENSE_ANGLE) * SENSE_DIST, y + Math.sin(a + SENSE_ANGLE) * SENSE_DIST);
      let na = a;
      if (f > l && f > r) {
        // keep going
      } else if (f < l && f < r) {
        na += (rng.next() < 0.5 ? -1 : 1) * TURN;
      } else if (l < r) {
        na += TURN;
      } else if (r < l) {
        na -= TURN;
      }
      na += (rng.next() - 0.5) * 0.1;
      let nx = x + Math.cos(na);
      let ny = y + Math.sin(na);
      if (nx < 0) nx += gw; else if (nx >= gw) nx -= gw;
      if (ny < 0) ny += gh; else if (ny >= gh) ny -= gh;
      ax[i] = nx;
      ay[i] = ny;
      aa[i] = na;
      const idx = (Math.floor(ny) % gh) * gw + (Math.floor(nx) % gw);
      const v = trail[idx] + DEPOSIT;
      trail[idx] = v > CAP ? CAP : v;
    }
    // Spread and fade.
    for (let y = 0; y < gh; y++) {
      const up = ((y + gh - 1) % gh) * gw;
      const mid = y * gw;
      const dn = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const l = xm[x];
        const r = xp[x];
        const avg = (trail[up + l] + trail[up + x] + trail[up + r] + trail[mid + l] + trail[mid + x] + trail[mid + r] + trail[dn + l] + trail[dn + x] + trail[dn + r]) / 9;
        tmp[mid + x] = (trail[mid + x] * (1 - MIX) + avg * MIX) * DECAY;
      }
    }
    const t = trail; trail = tmp; tmp = t;
  }

  function draw(ctx, size, dt, time) {
    step();
    const d = image.data;
    const n = gw * gh;
    const scale = 255 / CAP;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      let v = trail[i] * scale * 1.05;
      v = v > 255 ? 255 : v;
      const idx = v | 0;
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

    // Marine snow, drifting down.
    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(214, 228, 232, 0.35)';
    ctx.beginPath();
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k];
      f.y += f.v * stepT * unit;
      f.x += Math.sin(time * 0.3 + f.ph) * 3 * stepT * unit;
      if (f.y > h + 4) { f.y = -4; f.x = rng.range(0, w); }
      ctx.moveTo(f.x + f.s * unit, f.y);
      ctx.arc(f.x, f.y, f.s * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
