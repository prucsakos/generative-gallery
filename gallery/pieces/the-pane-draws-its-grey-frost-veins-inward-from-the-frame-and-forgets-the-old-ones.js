// The Pane Draws Its Grey Frost Veins Inward from the Frame and Forgets the Old Ones: a slime mold simulation where agents follow
// and reinforce fading trails, read as frost on a window, in monochrome with fine grain. Slime mold (Physarum) is a
// single-celled organism that finds its way by leaving a chemical trail and steering toward the trails it smells. Here
// thousands of tiny agents do the same on a grid: each moves a step, drops a little trail where it stands, and looks ahead
// to the left, straight on and to the right, turning toward the strongest trail. The trail spreads a little and fades, so
// the paths that are not used are forgotten while the busy ones grow stronger. The agents begin crowded along the edges of
// the pane and are let out in steps, so the veins start at the cold frame and creep toward the middle, forking and joining as they go.
// The trail is drawn in greys on a dark pane, brightest where the most agents pass, with a fine grain laid over it all.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1010;
  const BUDGET = 120000;
  const AGENTS = 16000;
  const SENSE_DIST = 4.5;
  const SENSE_ANGLE = 0.9;
  const TURN = 0.55;
  const DEPOSIT = 0.12;
  const DECAY = 0.94;
  const MIX = 0.2;
  const CAP = 0.7;
  const WANDER = 0.3;
  const ENTER_SECONDS = 70; // seconds over which all the agents are let in
  const GRAIN = 14; // the strength of the fine grain, in levels of 255

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let trail = null;
  let tmp = null;
  let ax = null;
  let ay = null;
  let aa = null;
  let active = 0;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let grain = null;
  let grainShift = 0;
  let xm = null;
  let xp = null;

  // Puts agent i near the frame: most of them within a few percent of an edge, a few further in.
  function enter(i) {
    const side = Math.floor(rng.next() * 4);
    const along = rng.next();
    const d = Math.pow(rng.next(), 3) * 0.45; // how far in from the edge, as a share of the side
    if (side === 0) { ax[i] = along * gw; ay[i] = d * gh; }
    else if (side === 1) { ax[i] = along * gw; ay[i] = gh - 1 - d * gh; }
    else if (side === 2) { ax[i] = d * gw; ay[i] = along * gh; }
    else { ax[i] = gw - 1 - d * gw; ay[i] = along * gh; }
    aa[i] = rng.next() * TAU;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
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
    for (let i = 0; i < AGENTS; i++) enter(i);
    active = 0;
    grain = new Float32Array(gw * gh);
    for (let i = 0; i < grain.length; i++) grain[i] = (rng.next() - 0.5) * 2;
    grainShift = 0;
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const vc = c.getContext('2d');
    vc.setTransform(ctx.getTransform());
    // Frost is thickest at the cold frame: a faint pale haze along the edges, and a dark vignette beyond it.
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.7, 'rgba(150, 156, 162, 0.04)');
    g.addColorStop(1, 'rgba(6, 6, 8, 0.45)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = c;
  }

  function sample(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    return trail[((iy % gh + gh) % gh) * gw + ((ix % gw + gw) % gw)];
  }

  function step() {
    for (let i = 0; i < active; i++) {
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
      const idx = Math.floor(ny) * gw + Math.floor(nx);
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
    active = Math.min(AGENTS, Math.floor(1500 + (AGENTS - 1500) * Math.min(1, time / ENTER_SECONDS)));
    step();
    const d = image.data;
    const n = gw * gh;
    const scale = 1 / CAP;
    // The grain is a fixed pattern that slips by a few cells now and then, so it shimmers a little and does not crawl.
    if (Math.floor(time * 2) !== grainShift) grainShift = Math.floor(time * 2);
    const off = (grainShift * 7919) % n;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      let v = trail[i] * scale * 1.2;
      v = v > 1 ? 1 : v;
      const e = v * v * (3 - 2 * v);
      let g = 14 + 226 * e + GRAIN * grain[(i + off) % n] * (0.4 + 0.6 * (1 - e * 0.5));
      g = g < 0 ? 0 : g > 255 ? 255 : g;
      d[o] = g;
      d[o + 1] = g;
      d[o + 2] = g + 3;
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
