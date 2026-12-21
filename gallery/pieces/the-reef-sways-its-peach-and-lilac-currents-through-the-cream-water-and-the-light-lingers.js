// The Reef Sways Its Peach and Lilac Currents Through the Cream Water and the Light Lingers: a flow field driven by layered noise,
// read as a coral reef, in pastel colours on a pale background. A flow field gives every point of the window a direction, and
// the direction here comes from three layers of smooth noise added together: a very large, slow one that bends whole
// currents, a middle one that makes them wave, and a fine one that frays them. Fifteen hundred particles follow that field and
// each leaves a thin trail, so the field shows as long, silky strands like sea fans and kelp. A slight upward lean makes the
// strands rise like growth, and the field itself slowly changes with time, so the currents sway. A particle takes its colour
// from where it starts, so neighbouring strands share a colour, peach, coral pink, aqua, lilac, butter or sage, like patches of
// coral. The old trails fade away softly into the cream water.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6262;
  const PARTICLES = 1500;
  const SPEED = 46; // pixels per second at the base size
  const FADE_PER_SECOND = 0.22; // how fast old trails fade
  const PAPER = [250, 245, 236];
  const COLORS = [
    [246, 170, 158], // coral pink
    [250, 204, 162], // peach
    [148, 214, 204], // aqua
    [198, 178, 228], // lilac
    [246, 226, 152], // butter
    [178, 212, 172], // sage
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // Smooth value noise in three dimensions (x, y and slowly changing time), from a hashed lattice.
  const PERM = new Uint8Array(512);
  const LATTICE = new Float32Array(256);
  (function () {
    const p = [];
    for (let i = 0; i < 256; i++) p.push(i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
    for (let i = 0; i < 256; i++) LATTICE[i] = rng.next() * 2 - 1;
  })();
  function lat(x, y, z) { return LATTICE[PERM[(PERM[(PERM[x & 255] + y) & 255] + z) & 255]]; }
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function noise(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const fx = fade(x - xi);
    const fy = fade(y - yi);
    const fz = fade(z - zi);
    const a = lat(xi, yi, zi) + (lat(xi + 1, yi, zi) - lat(xi, yi, zi)) * fx;
    const b = lat(xi, yi + 1, zi) + (lat(xi + 1, yi + 1, zi) - lat(xi, yi + 1, zi)) * fx;
    const c = lat(xi, yi, zi + 1) + (lat(xi + 1, yi, zi + 1) - lat(xi, yi, zi + 1)) * fx;
    const d = lat(xi, yi + 1, zi + 1) + (lat(xi + 1, yi + 1, zi + 1) - lat(xi, yi + 1, zi + 1)) * fx;
    const e = a + (b - a) * fy;
    const f = c + (d - c) * fy;
    return e + (f - e) * fz;
  }

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let layerCanvas = null;
  let lc = null;
  let paper = null;
  let px = null;
  let py = null;
  let life = null;
  let col = null;
  let fadeDebt = 0;

  function angleAt(x, y, t) {
    const s = 1 / short;
    const n1 = noise(x * s * 1.1, y * s * 1.1, t * 0.035); // large, slow currents
    const n2 = noise(x * s * 3.1 + 17, y * s * 3.1 + 5, t * 0.06); // waves
    const n3 = noise(x * s * 8 + 3, y * s * 8 + 29, t * 0.1); // fraying
    return (n1 * 2.4 + n2 * 1.0 + n3 * 0.35) * Math.PI - 0.55 * Math.PI / 2;
  }

  function colourFor(x, y) {
    // The same place always gives the same colour, with whole patches sharing one.
    const q = noise(x / short * 2.2 + 40, y / short * 2.2 + 11, 5);
    const i = Math.floor(((q + 1) / 2) * COLORS.length * 0.999);
    return Math.max(0, Math.min(COLORS.length - 1, i));
  }

  function respawn(i) {
    px[i] = rng.next() * w;
    py[i] = rng.next() * h;
    life[i] = 200 + rng.next() * 500;
    col[i] = colourFor(px[i], py[i]);
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    px = new Float32Array(PARTICLES);
    py = new Float32Array(PARTICLES);
    life = new Float32Array(PARTICLES);
    col = new Uint8Array(PARTICLES);
    for (let i = 0; i < PARTICLES; i++) { respawn(i); life[i] = rng.next() * life[i]; }
    fadeDebt = 0;
    layerCanvas = document.createElement('canvas');
    layerCanvas.width = ctx.canvas.width;
    layerCanvas.height = ctx.canvas.height;
    lc = layerCanvas.getContext('2d');
    lc.setTransform(ctx.getTransform());
    lc.lineCap = 'round';
    lc.lineWidth = 1.25 * unit;
    // The pale water: a little warmer at the top, with a soft vignette.
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const pc = c.getContext('2d');
    pc.setTransform(ctx.getTransform());
    const g = pc.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgb(252, 248, 240)');
    g.addColorStop(1, 'rgb(246, 240, 232)');
    pc.fillStyle = g;
    pc.fillRect(0, 0, w, h);
    const v = pc.createRadialGradient(w / 2, h / 2, short * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, 'rgba(120, 100, 90, 0)');
    v.addColorStop(1, 'rgba(120, 100, 90, 0.16)');
    pc.fillStyle = v;
    pc.fillRect(0, 0, w, h);
    paper = c;
    // Run the particles for a while at the start, so the first frame is not empty.
    for (let k = 0; k < 140; k++) advance(1 / 30, k / 30 - 4.6, false);
  }

  const bucket = [];
  for (let i = 0; i < COLORS.length; i++) bucket.push(null);

  function advance(dt, time, drawIt) {
    const move = SPEED * unit * dt;
    const paths = [];
    for (let i = 0; i < COLORS.length; i++) paths.push(new Path2D());
    for (let i = 0; i < PARTICLES; i++) {
      const a = angleAt(px[i], py[i], time);
      const nx = px[i] + Math.cos(a) * move;
      const ny = py[i] + Math.sin(a) * move - 0.12 * move; // a slight lean upward
      if (drawIt) {
        paths[col[i]].moveTo(px[i], py[i]);
        paths[col[i]].lineTo(nx, ny);
      }
      px[i] = nx;
      py[i] = ny;
      life[i] -= 1;
      if (life[i] <= 0 || nx < -20 || nx > w + 20 || ny < -20 || ny > h + 20) respawn(i);
    }
    if (!drawIt) return;
    for (let i = 0; i < COLORS.length; i++) {
      const c = COLORS[i];
      lc.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.55)';
      lc.stroke(paths[i]);
    }
  }

  function draw(ctx, size, dt, time) {
    const stepT = Math.min(dt, 0.05);
    advance(stepT, time, true);
    // Old trails fade into the water, in steps big enough for 8-bit colour.
    fadeDebt += FADE_PER_SECOND * stepT;
    if (fadeDebt >= 0.05) {
      lc.save();
      lc.globalCompositeOperation = 'destination-out';
      lc.fillStyle = 'rgba(0, 0, 0, ' + fadeDebt.toFixed(3) + ')';
      lc.fillRect(0, 0, w, h);
      lc.restore();
      fadeDebt = 0;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(paper, 0, 0, size.width, size.height);
    ctx.drawImage(layerCanvas, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150,
    setup: setup,
    draw: draw,
  });
})();
