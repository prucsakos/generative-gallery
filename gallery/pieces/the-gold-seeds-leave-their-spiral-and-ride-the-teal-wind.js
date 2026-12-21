// The Gold Seeds Leave Their Spiral and Ride the Teal Wind: phyllotaxis carried by a flow field.
// Phyllotaxis is the way a sunflower packs its seeds: seed n sits at distance c*sqrt(n) from the
// centre and at n times the golden angle (about 137.5 degrees) around it. A flow field is a map of
// directions, here built from layered noise, along which particles drift. Neither does this alone:
// every seed of the spiral is a particle. It leaves its place in the head, rides the wind
// outward and sideways, drawing a thin trail, and when its life ends it comes home to its
// seed place and sets out again. So the head keeps its ordered spiral at the centre and
// unravels into currents at its edge. Gold seeds near the heart turn to teal at the rim.
// The veil that fades the trails is laid in rare, stronger steps, so the dark ground stays clean.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // the golden angle, in radians
  const DEFAULT_SEED = 8811;
  const SEEDS = 1900;
  const HEAD = 0.2; // radius of the spiral head, as a share of the shorter side
  const OCTAVES = 3;
  const FIELD_SCALE = 0.0016;
  const FIELD_DRIFT = 0.02;
  const TURNS = 1.1; // how many full turns the noise value is stretched over
  const OUTWARD = 1.7; // pull away from the centre, stronger than the wind's pull, so seeds spread all round the head
  const SPEED = 52; // pixels per second
  const VEIL = 0.012; // fade per 60 Hz tick
  const VEIL_STEP = 0.09; // the fade is laid once this much has built up

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  let cx = 0;
  let cy = 0;
  let unit = 1;
  let fade = 0;
  let particles = [];
  let colors = [];

  // Gold at the heart of the head, teal at its rim.
  function mix(t) {
    const a = [248, 214, 128];
    const b = [48, 188, 176];
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function place(p) {
    p.x = p.hx;
    p.y = p.hy;
    p.age = 0;
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    cx = w / 2;
    cy = h / 2;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const c = (HEAD * Math.min(w, h)) / Math.sqrt(SEEDS);
    ctx.fillStyle = '#03080b';
    ctx.fillRect(0, 0, w, h);
    fade = 0;
    colors = [];
    for (let k = 0; k <= 24; k++) colors.push(mix(k / 24));
    particles = [];
    for (let n = 0; n < SEEDS; n++) {
      const r = c * Math.sqrt(n + 0.5);
      const a = n * GOLDEN;
      const t = n / SEEDS;
      const p = {
        hx: cx + Math.cos(a) * r,
        hy: cy + Math.sin(a) * r,
        a: a,
        color: colors[Math.min(24, Math.round(t * 24))],
        life: random.range(12, 26),
      };
      place(p);
      p.age = random.range(0, p.life); // staggered, so seeds are in every stage at once
      // Advance a staggered seed to a place along its path, by its age.
      const steps = Math.round(p.age * 30);
      for (let s = 0; s < steps; s++) step(p, 1 / 30, 0);
      particles.push(p);
    }
  }

  function step(p, dt, time) {
    const wind = noise(p.x * FIELD_SCALE, p.y * FIELD_SCALE + time * FIELD_DRIFT) * TAU * TURNS;
    const away = Math.atan2(p.y - cy, p.x - cx);
    const vx = Math.cos(wind) + OUTWARD * Math.cos(away);
    const vy = Math.sin(wind) + OUTWARD * Math.sin(away);
    const len = Math.hypot(vx, vy) || 1;
    p.x += (vx / len) * SPEED * dt;
    p.y += (vy / len) * SPEED * dt;
    p.age += dt;
  }

  function draw(ctx, size, dt, time) {
    fade += VEIL * Math.min(dt, 0.1) * 60;
    if (fade >= VEIL_STEP) {
      ctx.fillStyle = 'rgba(3, 8, 11, ' + fade.toFixed(3) + ')';
      ctx.fillRect(0, 0, size.width, size.height);
      fade = 0;
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.6 * unit;
    const share = Math.min(1, dt * 60);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const outside = p.x < -10 || p.y < -10 || p.x > size.width + 10 || p.y > size.height + 10;
      if (outside || p.age >= p.life) {
        place(p);
        p.life = random.range(12, 26);
        continue;
      }
      const fx = p.x;
      const fy = p.y;
      step(p, dt, time);
      const envelope = Math.sin((Math.PI * p.age) / p.life);
      ctx.globalAlpha = 0.5 * envelope * share;
      ctx.strokeStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    // The seed places themselves, small and bright, so the spiral of the head stays readable.
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.fillStyle = p.color;
      ctx.fillRect(p.hx - 0.6 * unit, p.hy - 0.6 * unit, 1.2 * unit, 1.2 * unit);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
