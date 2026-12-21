// The Pale Wind Combs Its Pastel Currents and the Small Birds Lean Into the West: a flow field driven by layered noise,
// read as migrating birds, in pastel colours on a pale background. A flow field gives every point of the window
// a direction, and anything placed in it simply follows the arrows. Here the arrows come from three layers of smooth noise
// added together, one broad and slow, one of middle size and one fine and quick, all drifting at their own
// pace, plus a steady lean to the west, so the currents run mostly west but bend, braid and eddy as they go.
// Eighteen hundred drifting points trace the currents as fine pastel threads that fade slowly, and a hundred and
// twenty small birds, drawn as chevrons that beat their wings, ride the same field and are carried along the
// threads, so the flocks seem to follow invisible roads across the pale sky.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8686;
  const POINTS = 1800;
  const BIRDS = 120;
  const FADE_PER_SECOND = 0.12;
  const PASTELS = [
    [240, 170, 160], // peach rose
    [160, 210, 190], // mint
    [190, 174, 232], // lavender
    [150, 196, 236], // sky
    [236, 206, 140], // butter
  ];
  const BIRD_COLOURS = [
    [200, 120, 128],
    [104, 164, 148],
    [132, 118, 190],
    [96, 142, 196],
    [188, 150, 84],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // Smooth value noise on a lattice of random numbers.
  const LATTICE = 256;
  const lattice = new Float32Array(LATTICE * LATTICE);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next();
  function noise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % LATTICE) + LATTICE) % LATTICE;
    const y0 = ((yi % LATTICE) + LATTICE) % LATTICE;
    const x1 = (x0 + 1) % LATTICE;
    const y1 = (y0 + 1) % LATTICE;
    const a = lattice[y0 * LATTICE + x0];
    const b = lattice[y0 * LATTICE + x1];
    const c = lattice[y1 * LATTICE + x0];
    const d = lattice[y1 * LATTICE + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let bg = null;
  let trail = null;
  let trailCtx = null;
  let debt = 0;
  const px = new Float32Array(POINTS);
  const py = new Float32Array(POINTS);
  const pc = new Uint8Array(POINTS);
  let birds = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // The direction of the current at a point and time: three layers of noise, and a lean to the east.
  function angleAt(x, y, time) {
    const s = 1 / short;
    const n1 = noise(x * s * 1.3 + time * 0.012, y * s * 1.3 - time * 0.008);
    const n2 = noise(x * s * 2.9 - time * 0.02 + 31.7, y * s * 2.9 + time * 0.015 + 12.3);
    const n3 = noise(x * s * 6.2 + time * 0.03 + 77.1, y * s * 6.2 - time * 0.025 + 5.9);
    const n = (n1 * 1.0 + n2 * 0.5 + n3 * 0.25) / 1.75;
    return (n - 0.5) * TAU * 0.62 + Math.PI + 0.1;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    for (let i = 0; i < POINTS; i++) {
      px[i] = rng.range(0, w);
      py[i] = rng.range(0, h);
      pc[i] = Math.floor(rng.next() * PASTELS.length);
    }
    birds = [];
    for (let k = 0; k < BIRDS; k++) {
      birds.push({ x: rng.range(0, w), y: rng.range(0, h), a: Math.PI + 0.1, ph: rng.range(0, TAU), c: Math.floor(rng.next() * BIRD_COLOURS.length), s: rng.range(0.8, 1.3) });
    }
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';
    debt = 0;
    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f8f3ea');
      g.addColorStop(1, '#efe9de');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.05);
    debt += FADE_PER_SECOND * step;
    if (debt >= 0.05) {
      trailCtx.save();
      trailCtx.setTransform(1, 0, 0, 1, 0, 0);
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.globalAlpha = Math.min(0.5, debt);
      trailCtx.fillStyle = '#000';
      trailCtx.fillRect(0, 0, trail.width, trail.height);
      trailCtx.restore();
      debt = 0;
    }

    // The threads: points that follow the field.
    const paths = [];
    for (let c = 0; c < PASTELS.length; c++) paths.push(new Path2D());
    const speed = 55 * unit * step;
    for (let i = 0; i < POINTS; i++) {
      const a = angleAt(px[i], py[i], time);
      const x1 = px[i] + Math.cos(a) * speed;
      const y1 = py[i] + Math.sin(a) * speed;
      paths[pc[i]].moveTo(px[i], py[i]);
      paths[pc[i]].lineTo(x1, y1);
      px[i] = x1;
      py[i] = y1;
      if (x1 > w + 20 || x1 < -20 || y1 > h + 20 || y1 < -20 || rng.next() < 0.0015) {
        px[i] = rng.next() < 0.7 ? w + 10 : rng.range(0, w);
        py[i] = rng.range(0, h);
      }
    }
    trailCtx.lineWidth = Math.max(0.9, 1.2 * unit);
    for (let c = 0; c < PASTELS.length; c++) {
      trailCtx.strokeStyle = 'rgba(' + PASTELS[c].join(',') + ',0.34)';
      trailCtx.stroke(paths[c]);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(trail, 0, 0, size.width, size.height);

    // The birds: chevrons that follow the field and beat their wings.
    const bp = [];
    for (let c = 0; c < BIRD_COLOURS.length; c++) bp.push(new Path2D());
    for (let k = 0; k < birds.length; k++) {
      const b = birds[k];
      const want = angleAt(b.x, b.y, time);
      let diff = want - b.a;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      b.a += diff * Math.min(1, step * 1.8);
      b.x += Math.cos(b.a) * 62 * b.s * unit * step;
      b.y += Math.sin(b.a) * 62 * b.s * unit * step;
      if (b.x > w + 30 || b.x < -30 || b.y > h + 30 || b.y < -30) { b.x = w + 20; b.y = rng.range(0, h); b.a = Math.PI + 0.1; }
      const flap = 0.55 + 0.4 * Math.sin(time * 3.2 + b.ph);
      const len = 9 * unit * b.s;
      const back = b.a + Math.PI;
      const p = bp[b.c];
      p.moveTo(b.x + Math.cos(back + flap) * len, b.y + Math.sin(back + flap) * len);
      p.lineTo(b.x, b.y);
      p.lineTo(b.x + Math.cos(back - flap) * len, b.y + Math.sin(back - flap) * len);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.2, 1.7 * unit);
    for (let c = 0; c < BIRD_COLOURS.length; c++) {
      ctx.strokeStyle = 'rgba(' + BIRD_COLOURS[c].join(',') + ',0.85)';
      ctx.stroke(bp[c]);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
