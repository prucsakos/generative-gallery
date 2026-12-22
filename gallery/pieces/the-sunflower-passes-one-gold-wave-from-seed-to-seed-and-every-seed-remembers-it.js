// The Sunflower Passes One Gold Wave From Seed to Seed and Every Seed Remembers It: two techniques from the gallery, joined. From "The Glass Spins
// Its Burgundy Drops on the Golden Angle and Brushes Them in Copper", phyllotaxis: seeds placed at a distance proportional to the square root of
// their number and turned by the golden angle, so they pack with no gaps. From "A Few Small Rules Carry the White Flock Home Across the Grey Dusk",
// a cellular automaton: cells that all update together by one local rule. Here the cells are not on a square grid but on the sunflower: every seed
// is a cell, and its neighbours are the six seeds nearest to it, which on this lattice run along the crossing spirals. The rule is an excitable
// medium, the kind that carries a nerve impulse or a wave of heat through a heart: a resting seed fires if a neighbour has fired, a fired seed goes
// quiet for a few steps and cannot fire again, and then rests. So a wave of gold runs from seed to seed along the spirals, leaves a quiet wake
// behind it, meets other waves and cancels against them, and every now and then a seed fires by itself and a new wave opens. Neither technique does
// this alone: a golden-angle spiral has no rule, and an automaton on a grid has no spirals.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8686;
  const CYCLE = 260;
  const STEPS_PER_SECOND = 13;
  const NEIGHBOURS = 6;
  const REFRACTORY = 5; // steps a fired seed stays quiet
  const PASS = 0.55; // chance that one fired neighbour passes the wave on, each step
  const SPARK = 0.00005; // chance per step that a resting seed fires by itself
  const LEVELS = 20;
  const RAMP = Gallery.createRamp([[22, 40, 52], [38, 74, 86], [92, 130, 116], [214, 182, 110], [250, 232, 176], [255, 248, 222]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const ticker = Gallery.createTicker(STEPS_PER_SECOND);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let count = 0;
  let spacing = 10;
  let sx = null;
  let sy = null;
  let near = null;
  let state = null;
  let next = null;
  let glow = null;
  let sprites = [];
  let backdrop = null;
  let front = null;
  const SPRITE = 48;

  function makeSprite(r, g, b) {
    const c = document.createElement('canvas');
    c.width = c.height = SPRITE;
    const x = c.getContext('2d');
    const m = SPRITE / 2;
    const halo = x.createRadialGradient(m, m, 0, m, m, m);
    halo.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    halo.addColorStop(0.45, 'rgba(' + r + ',' + g + ',' + b + ',0.9)');
    halo.addColorStop(0.62, 'rgba(' + r + ',' + g + ',' + b + ',0.25)');
    halo.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = halo;
    x.fillRect(0, 0, SPRITE, SPRITE);
    return c;
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    count = Math.round(Gallery.clamp((w * h) / 300, 1500, 3200));
    const reach = (Math.hypot(w, h) / 2) * 1.03;
    spacing = reach / Math.sqrt(count);
    const golden = Math.PI * (3 - Math.sqrt(5));
    sx = new Float32Array(count);
    sy = new Float32Array(count);
    for (let n = 0; n < count; n++) {
      const r = spacing * Math.sqrt(n);
      sx[n] = w / 2 + r * Math.cos(n * golden);
      sy[n] = h / 2 + r * Math.sin(n * golden);
    }
    // Each seed's neighbours: the nearest few, found by sorting the seeds into a grid of cells.
    const cs = spacing * 2.2;
    const gw = Math.ceil(w / cs) + 2;
    const gh = Math.ceil(h / cs) + 2;
    const bins = new Array(gw * gh);
    for (let i = 0; i < bins.length; i++) bins[i] = [];
    for (let n = 0; n < count; n++) {
      const bx = Math.floor(sx[n] / cs) + 1;
      const by = Math.floor(sy[n] / cs) + 1;
      if (bx >= 0 && bx < gw && by >= 0 && by < gh) bins[by * gw + bx].push(n);
    }
    near = new Int32Array(count * NEIGHBOURS).fill(-1);
    for (let n = 0; n < count; n++) {
      const bx = Math.floor(sx[n] / cs) + 1;
      const by = Math.floor(sy[n] / cs) + 1;
      const cand = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = bx + dx;
          const yy = by + dy;
          if (xx < 0 || xx >= gw || yy < 0 || yy >= gh) continue;
          const bin = bins[yy * gw + xx];
          for (let k = 0; k < bin.length; k++) {
            const m = bin[k];
            if (m === n) continue;
            cand.push([(sx[m] - sx[n]) * (sx[m] - sx[n]) + (sy[m] - sy[n]) * (sy[m] - sy[n]), m]);
          }
        }
      }
      cand.sort(function (a, b) { return a[0] - b[0]; });
      for (let k = 0; k < NEIGHBOURS && k < cand.length; k++) near[n * NEIGHBOURS + k] = cand[k][1];
    }
    state = new Uint8Array(count);
    next = new Uint8Array(count);
    glow = new Float32Array(count);
    // A few waves to begin with.
    for (let k = 0; k < 4; k++) state[(rng.next() * count) | 0] = 1;
    ticker.reset();
    sprites = [];
    for (let k = 0; k < LEVELS; k++) {
      const i = Math.round((k / (LEVELS - 1)) * 255) * 3;
      sprites.push(makeSprite(RAMP[i], RAMP[i + 1], RAMP[i + 2]));
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#060b10');
      g.addColorStop(1, '#0c1a22');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 5, 8, 0)');
      v.addColorStop(1, 'rgba(2, 5, 8, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(240, 232, 200,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  // One step of the automaton. State 0 is resting, 1 is fired, 2 up to REFRACTORY + 1 is quiet.
  function step() {
    for (let n = 0; n < count; n++) {
      const s = state[n];
      if (s === 0) {
        let fired = 0;
        for (let k = 0; k < NEIGHBOURS; k++) {
          const m = near[n * NEIGHBOURS + k];
          if (m >= 0 && state[m] === 1) fired++;
        }
        if (fired > 0) next[n] = rng.next() < 1 - Math.pow(1 - PASS, fired) ? 1 : 0;
        else next[n] = rng.next() < SPARK ? 1 : 0;
      } else if (s <= REFRACTORY) {
        next[n] = s + 1;
      } else {
        next[n] = 0;
      }
    }
    const t = state; state = next; next = t;
  }

  function draw(ctx, size, dt, time) {
    const steps = ticker.ticks(Math.min(dt, 0.1));
    for (let s = 0; s < steps; s++) step();
    const decay = Math.exp(-Math.min(dt, 0.1) * 6);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    const base = spacing * 0.5;
    for (let n = count - 1; n >= 0; n--) {
      let g = glow[n] * decay;
      if (state[n] === 1) g = 1;
      glow[n] = g;
      const level = Math.min(LEVELS - 1, Math.round(g * (LEVELS - 1)));
      const rad = base * (1 + 0.55 * g);
      ctx.drawImage(sprites[level], sx[n] - rad, sy[n] - rad, rad * 2, rad * 2);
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
