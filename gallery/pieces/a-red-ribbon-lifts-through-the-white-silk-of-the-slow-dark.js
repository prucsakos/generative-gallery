// A Red Ribbon Lifts Through the White Silk of the Slow Dark: a flow field driven by layered noise,
// read as a silk scarf in slow air, in black, white and a single red. The angle at every point of
// the window comes from three layers of noise: a broad swell that sets the long folds, a middle
// layer that bends them, and a fine layer that ruffles the edges. Each layer drifts at its own
// slow pace, so the folds drift and shear like cloth in a breath of air. Thousands of particles
// ride the field and leave pale trails that fade slowly, so the silk is drawn in fine white
// threads on black. A narrow band of particles is red, and is carried by the same air, so one
// red ribbon runs through the white and folds with it.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7712;
  const COUNT = 3400;
  const RED_SHARE = 0.1; // share of particles that carry red
  const SPEED = 34; // pixels per second at a 1000 px window
  const FADE = 0.02; // share of each trail removed per frame
  const MAX_AGE = 11; // seconds before a particle starts again

  // Add ?seed=<number> to the URL for a different scarf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createNoise(Gallery.createRandom(seed + 1));

  let trail = null;
  let trailCtx = null;
  let veil = null;
  let particles = [];
  let unit = 1;
  let time = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // The angle of the air at a point, from three drifting layers of noise.
  function angleAt(x, y, t) {
    const s = 1 / (unit * 340);
    const broad = noise(x * s + t * 0.011, y * s * 1.2 - t * 0.007);
    const middle = noise(x * s * 2.3 - t * 0.016 + 31, y * s * 2.3 + t * 0.012 + 17);
    const fine = noise(x * s * 5.1 + t * 0.02 + 63, y * s * 5.1 - t * 0.017 + 5);
    const n = broad * 0.62 + middle * 0.28 + fine * 0.1;
    return (n - 0.5) * TAU * 1.9 - 0.35;
  }

  function spawn(p, size, anywhere) {
    // Red particles start in a loose band so the ribbon stays together.
    if (p.red) {
      const ax = (0.3 + 0.08 * Math.sin(time * 0.04)) * size.width;
      const ay = (0.55 + 0.1 * Math.cos(time * 0.03)) * size.height;
      p.x = ax + random.range(-1, 1) * size.height * 0.035;
      p.y = ay + random.range(-1, 1) * size.height * 0.035;
    } else {
      p.x = random.range(-0.05, 1.05) * size.width;
      p.y = random.range(-0.05, 1.05) * size.height;
    }
    p.age = anywhere ? random.range(0, MAX_AGE) : 0;
    p.life = random.range(0.6, 1) * MAX_AGE * (p.red ? 1.8 : 1);
  }

  function setup(ctx, size) {
    unit = Math.min(size.width, size.height) / 800;
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';
    time = 0;
    particles = [];
    for (let i = 0; i < COUNT; i++) {
      const p = { x: 0, y: 0, age: 0, life: MAX_AGE, red: random.next() < RED_SHARE, seg: 0 };
      spawn(p, size, true);
      particles.push(p);
    }
    const w = size.width;
    const h = size.height;
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.75)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    // Let the silk draw itself for a while before it is shown.
    for (let i = 0; i < 360; i++) advance(1 / 30, size);
  }

  function advance(dt, size) {
    time += dt;
    const c = trailCtx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = Math.min(0.5, FADE * dt * 60);
    c.fillStyle = '#000';
    c.fillRect(0, 0, trail.width, trail.height);
    c.restore();

    const step = SPEED * unit * dt;
    c.globalCompositeOperation = 'lighter';
    c.lineWidth = 0.9 * Math.max(1, unit);
    // Two passes: white threads, then red.
    for (let pass = 0; pass < 2; pass++) {
      const red = pass === 1;
      c.strokeStyle = red ? 'rgba(214, 24, 36, 0.5)' : 'rgba(255, 255, 255, 0.09)';
      c.beginPath();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.red !== red) continue;
        const a = angleAt(p.x, p.y, time);
        const nx = p.x + Math.cos(a) * step;
        const ny = p.y + Math.sin(a) * step;
        c.moveTo(p.x, p.y);
        c.lineTo(nx, ny);
        p.x = nx;
        p.y = ny;
        p.age += dt;
        if (p.age > p.life || nx < -20 || nx > size.width + 20 || ny < -20 || ny > size.height + 20) spawn(p, size, false);
      }
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }

  function draw(ctx, size, dt) {
    advance(Math.min(dt, 0.05), size);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#040404';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
