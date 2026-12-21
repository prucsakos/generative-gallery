// The Reef Grows Its Branching Coral Through the Violet Water and the Sunset Lights Every Tip: a slime mold simulation
// where agents follow and reinforce fading trails, read as a coral reef, in a sunset gradient from violet to orange.
// Slime mold (Physarum) is a single-celled organism that finds its way by leaving a chemical trail and steering toward
// the trails it smells. Here fourteen thousand tiny agents do the same on a wrapped grid: each moves a step, drops trail
// where it stands, and looks ahead to the left, straight on and to the right, turning toward the strongest trail. The
// trail spreads a little and fades, so trails that are not used are forgotten while busy ones grow stronger, and the
// agents draw a branching, fraying web like coral fans. The trail is coloured by where it lies in the window, violet
// at the top through rose to orange at the bottom, and is brightest and palest where the most agents pass, as a
// reef is brightest where the sun reaches it. A few drifting motes cross the dark water.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3838;
  const BUDGET = 110000;
  const AGENTS = 15000;
  const SENSE_DIST = 4.5;
  const SENSE_ANGLE = 0.9;
  const TURN = 0.55;
  const DEPOSIT = 0.12;
  const DECAY = 0.94;
  const MIX = 0.2;
  const CAP = 0.7;
  const WANDER = 0.3; // random turning per step, so branches fray and fork
  const MOTES = 70;

  const GROUND = [16, 8, 32];
  const SKY = [
    [0.0, [118, 58, 214]],
    [0.4, [206, 70, 178]],
    [0.7, [244, 104, 96]],
    [1.0, [255, 160, 54]],
  ];
  const HOT = [255, 236, 200];

  function gradientAt(t) {
    for (let i = 1; i < SKY.length; i++) {
      if (t <= SKY[i][0]) {
        const a = SKY[i - 1];
        const b = SKY[i];
        const f = (t - a[0]) / (b[0] - a[0]);
        return [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f];
      }
    }
    return SKY[SKY.length - 1][1];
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
  let motes = [];
  let xm = null;
  let xp = null;
  let rowColour = null;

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
    rowColour = new Float32Array(gh * 3);
    for (let y = 0; y < gh; y++) {
      const c = gradientAt(y / (gh - 1));
      rowColour[y * 3] = c[0];
      rowColour[y * 3 + 1] = c[1];
      rowColour[y * 3 + 2] = c[2];
    }
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    motes = [];
    for (let k = 0; k < MOTES; k++) motes.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(4, 12), s: rng.range(0.6, 1.5), ph: rng.range(0, TAU) });
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(8, 3, 18, 0)');
    g.addColorStop(1, 'rgba(8, 3, 18, 0.55)');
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
      na += (rng.next() - 0.5) * WANDER;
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
    const scale = 1 / CAP;
    for (let y = 0, i = 0, o = 0; y < gh; y++) {
      const cr = rowColour[y * 3];
      const cg = rowColour[y * 3 + 1];
      const cb = rowColour[y * 3 + 2];
      for (let x = 0; x < gw; x++, i++, o += 4) {
        let v = trail[i] * scale * 1.15;
        v = v > 1 ? 1 : v;
        const e = v * v * (3 - 2 * v); // gentler toe, firmer shoulder
        const hot = v > 0.75 ? (v - 0.75) / 0.25 : 0;
        d[o] = GROUND[0] + (cr - GROUND[0]) * e + (HOT[0] - cr) * hot * 0.55;
        d[o + 1] = GROUND[1] + (cg - GROUND[1]) * e + (HOT[1] - cg) * hot * 0.55;
        d[o + 2] = GROUND[2] + (cb - GROUND[2]) * e + (HOT[2] - cb) * hot * 0.55;
        d[o + 3] = 255;
      }
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);

    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(255, 214, 190, 0.3)';
    ctx.beginPath();
    for (let k = 0; k < motes.length; k++) {
      const m = motes[k];
      m.y -= m.v * stepT * unit; // motes rise slowly like bubbles
      m.x += Math.sin(time * 0.3 + m.ph) * 3 * stepT * unit;
      if (m.y < -4) { m.y = h + 4; m.x = rng.range(0, w); }
      ctx.moveTo(m.x + m.s * unit, m.y);
      ctx.arc(m.x, m.y, m.s * unit, 0, TAU);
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
