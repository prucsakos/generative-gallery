// The Lichen Threads Its Violet Roads Across the Stone and Ripens Them to Orange: a slime mold simulation where
// agents follow and reinforce fading trails, read as moss and lichen on stone, in a sunset gradient from
// violet to orange. Thousands of agents crawl over a grid. Each reads the trail at three points ahead of it,
// to the left, straight on and to the right, turns toward the strongest, and lays down more trail as it
// goes, while the trail spreads a little and fades. Agents follow the trails other agents laid, and so lay
// more on them, and that loop draws the loose crowd into a network of veins, as a slime mold does when it
// finds its way between food. Nine colonies start as small clusters on a dark stone, and their veins spread,
// meet and join. The trail is coloured by how strong it is: faint new growth is deep violet, then magenta
// and rose, and the old, well-travelled veins ripen to orange.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8128;
  const CELLS = 90000; // grid cells, in the shape of the window
  const AGENTS = 12000;
  const COLONIES = 9;
  const SPEED = 0.8; // cells an agent moves each step
  const SENSE_DISTANCE = 8;
  const SENSE_ANGLE = 0.5; // radians to either side
  const TURN = 0.45; // radians an agent turns toward the stronger trail
  const JITTER = 0.5; // random wobble of the heading, which keeps the veins fine and branching
  const DEPOSIT = 0.06; // trail laid at each step
  const DECAY = 0.94; // share of the trail left after each step
  const SPREAD = 0.2; // how much each cell mixes with its neighbours each step
  const CAP = 0.55; // the strongest a trail can get, so one busy vein cannot drain all the agents

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let gw = 0;
  let gh = 0;
  let trail = null;
  let scratch = null;
  let ax = null;
  let ay = null;
  let aa = null;
  let grain = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let w = 0;
  let h = 0;

  // The colour ramp from faint to strong: violet, magenta, rose, orange.
  const STOPS = [
    [0.0, 20, 14, 30],
    [0.1, 52, 24, 96],
    [0.28, 112, 36, 138],
    [0.5, 188, 56, 126],
    [0.75, 238, 104, 82],
    [1.0, 255, 170, 60],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const a = STOPS[k];
    const b = STOPS[k + 1];
    const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    RAMP[i * 3] = a[1] + (b[1] - a[1]) * f;
    RAMP[i * 3 + 1] = a[2] + (b[2] - a[2]) * f;
    RAMP[i * 3 + 2] = a[3] + (b[3] - a[3]) * f;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const grid = Gallery.gridForBudget(CELLS, size, 24);
    gw = grid.width;
    gh = grid.height;
    trail = new Float32Array(gw * gh);
    scratch = new Float32Array(gw * gh);
    ax = new Float32Array(AGENTS);
    ay = new Float32Array(AGENTS);
    aa = new Float32Array(AGENTS);

    // Nine colonies, each a small cluster of agents with random headings.
    const centres = [];
    for (let k = 0; k < COLONIES; k++) centres.push([rng.range(0.1, 0.9) * gw, rng.range(0.12, 0.88) * gh]);
    for (let i = 0; i < AGENTS; i++) {
      const c = centres[i % COLONIES];
      const r = Math.sqrt(rng.next()) * Math.min(gw, gh) * 0.04;
      const t = rng.range(0, TAU);
      ax[i] = (c[0] + Math.cos(t) * r + gw) % gw;
      ay[i] = (c[1] + Math.sin(t) * r + gh) % gh;
      aa[i] = rng.range(0, TAU);
    }

    // The stone: a fixed fine grain, so the ground is not flat.
    grain = new Float32Array(gw * gh);
    for (let i = 0; i < grain.length; i++) grain[i] = rng.next();

    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;

    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(6, 3, 12, 0.7)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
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
      const fl = sample(x + Math.cos(a - SENSE_ANGLE) * SENSE_DISTANCE, y + Math.sin(a - SENSE_ANGLE) * SENSE_DISTANCE);
      const fc = sample(x + Math.cos(a) * SENSE_DISTANCE, y + Math.sin(a) * SENSE_DISTANCE);
      const fr = sample(x + Math.cos(a + SENSE_ANGLE) * SENSE_DISTANCE, y + Math.sin(a + SENSE_ANGLE) * SENSE_DISTANCE);
      let na = a;
      if (fc > fl && fc > fr) {
        // keep straight on
      } else if (fl > fr) na -= TURN;
      else if (fr > fl) na += TURN;
      else na += (Math.random() - 0.5) * TURN * 2;
      na += (Math.random() - 0.5) * JITTER * 2;
      let nx = x + Math.cos(na) * SPEED;
      let ny = y + Math.sin(na) * SPEED;
      if (nx < 0) nx += gw;
      else if (nx >= gw) nx -= gw;
      if (ny < 0) ny += gh;
      else if (ny >= gh) ny -= gh;
      ax[i] = nx;
      ay[i] = ny;
      aa[i] = na;
      const cell = Math.floor(ny) * gw + Math.floor(nx);
      trail[cell] = Math.min(CAP, trail[cell] + DEPOSIT);
    }
    // The trail spreads a little to its neighbours and fades.
    for (let y = 0; y < gh; y++) {
      const up = ((y + gh - 1) % gh) * gw;
      const mid = y * gw;
      const dn = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const l = (x + gw - 1) % gw;
        const r = (x + 1) % gw;
        const avg = (trail[up + l] + trail[up + x] + trail[up + r] + trail[mid + l] + trail[mid + r] + trail[dn + l] + trail[dn + x] + trail[dn + r] + trail[mid + x]) / 9;
        scratch[mid + x] = (trail[mid + x] * (1 - SPREAD) + avg * SPREAD) * DECAY;
      }
    }
    const t = trail;
    trail = scratch;
    scratch = t;
  }

  function paint() {
    const d = image.data;
    for (let i = 0; i < trail.length; i++) {
      const v = trail[i];
      // The stone: dark, with a fine grain.
      const g = grain[i];
      let r = 20 + g * 9;
      let gr = 15 + g * 7;
      let b = 28 + g * 9;
      if (v > 0.01) {
        const t = Math.pow(Math.min(1, v / CAP), 0.85);
        const idx = ((t * 255) | 0) * 3;
        const mix = Math.min(1, v * 6);
        r += (RAMP[idx] - r) * mix;
        gr += (RAMP[idx + 1] - gr) * mix;
        b += (RAMP[idx + 2] - b) * mix;
      }
      const o = i * 4;
      d[o] = r;
      d[o + 1] = gr;
      d[o + 2] = b;
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size) {
    step();
    paint();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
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
