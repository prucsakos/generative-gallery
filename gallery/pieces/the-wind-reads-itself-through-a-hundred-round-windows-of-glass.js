// The Wind Reads Itself Through a Hundred Round Windows of Glass: a flow field seen through a circle
// packing, two techniques that make something neither makes alone. The air is a field of angles
// built from three drifting layers of noise, and thousands of particles ride it, leaving fine
// threads that fade slowly. But the threads are only visible inside a packing of circles, big
// ones first and ever smaller ones in the gaps, each a round window of dark glass. Because one
// field runs behind all the windows, a thread that leaves one circle is picked up by the next, so
// the eye assembles the wind from its fragments. The colour of a thread follows its heading, from
// teal through ivory to amber, so each window shows which way the air is turning behind it.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8243;
  const COUNT = 7000;
  const SPEED = 40; // pixels per second at an 800 px window
  const FADE = 0.016;
  const MAX_AGE = 9;
  const HUES = [196, 184, 168, 52, 40, 28]; // heading buckets: teal through ivory to amber

  // Add ?seed=<number> to the URL for a different wind.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createNoise(Gallery.createRandom(seed + 1));

  let trail = null;
  let trailCtx = null;
  let mixer = null;
  let mixerCtx = null;
  let mask = null;
  let glass = null;
  let circles = [];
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

  function angleAt(x, y, t) {
    const s = 1 / (unit * 300);
    const broad = noise(x * s + t * 0.012, y * s * 1.1 - t * 0.008);
    const middle = noise(x * s * 2.4 - t * 0.017 + 31, y * s * 2.4 + t * 0.013 + 17);
    const fine = noise(x * s * 5.2 + t * 0.021 + 63, y * s * 5.2 - t * 0.018 + 5);
    const n = broad * 0.6 + middle * 0.28 + fine * 0.12;
    return (n - 0.5) * TAU * 1.8;
  }

  function spawn(p, size, anywhere) {
    p.x = random.range(-0.02, 1.02) * size.width;
    p.y = random.range(-0.02, 1.02) * size.height;
    p.age = anywhere ? random.range(0, MAX_AGE) : 0;
    p.life = random.range(0.6, 1) * MAX_AGE;
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    circles = Gallery.packCirclesDescending(rng, size, {
      attempts: 9000,
      biggest: 0.075,
      smallest: 0.012,
      power: 2,
      gap: 7 * unit,
    });

    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';
    mixer = document.createElement('canvas');
    mixer.width = trail.width;
    mixer.height = trail.height;
    mixerCtx = mixer.getContext('2d');

    // The windows: every circle filled, used to cut the threads to the glass.
    mask = layer(ctx, function (c) {
      c.fillStyle = '#fff';
      for (const k of circles) {
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.fill();
      }
    });
    // The glass itself: a faint pane and a fine pale rim on each window.
    glass = layer(ctx, function (c) {
      const bg = c.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#05070d');
      bg.addColorStop(1, '#0a0710');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(180, 210, 230, 0.035)';
      c.strokeStyle = 'rgba(200, 225, 240, 0.34)';
      c.lineWidth = Math.max(1, unit);
      for (const k of circles) {
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.fill();
        c.stroke();
      }
    });

    time = 0;
    particles = [];
    for (let i = 0; i < COUNT; i++) {
      const p = { x: 0, y: 0, age: 0, life: MAX_AGE };
      spawn(p, size, true);
      particles.push(p);
    }
    for (let i = 0; i < 300; i++) advance(1 / 30, size);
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
    const paths = HUES.map(function () {
      return [];
    });
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const a = angleAt(p.x, p.y, time);
      const nx = p.x + Math.cos(a) * step;
      const ny = p.y + Math.sin(a) * step;
      const bucket = Math.min(HUES.length - 1, Math.floor(((a / TAU + 0.9) % 1) * HUES.length));
      paths[bucket].push(p.x, p.y, nx, ny);
      p.x = nx;
      p.y = ny;
      p.age += dt;
      if (p.age > p.life || nx < -20 || nx > size.width + 20 || ny < -20 || ny > size.height + 20) spawn(p, size, false);
    }
    c.globalCompositeOperation = 'lighter';
    c.lineWidth = Math.max(1, unit);
    for (let b = 0; b < HUES.length; b++) {
      const seg = paths[b];
      if (!seg.length) continue;
      c.strokeStyle = 'hsla(' + HUES[b] + ', 80%, 68%, 0.3)';
      c.beginPath();
      for (let j = 0; j < seg.length; j += 4) {
        c.moveTo(seg[j], seg[j + 1]);
        c.lineTo(seg[j + 2], seg[j + 3]);
      }
      c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }

  function draw(ctx, size, dt) {
    advance(Math.min(dt, 0.05), size);
    // Cut the threads to the windows.
    mixerCtx.globalCompositeOperation = 'copy';
    mixerCtx.drawImage(trail, 0, 0);
    mixerCtx.globalCompositeOperation = 'destination-in';
    mixerCtx.drawImage(mask, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(glass, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(mixer, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
