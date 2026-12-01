// A Silver Bloom Uncurls in the Dark Water: a flow field driven by layered noise, read as ink dropped
// in water, in charcoal with teal and pale silver. Now and then a drop of ink lands at some
// point on the dark water and bursts into several hundred specks. Each speck is first thrown
// outward, then carried on a field of currents built from three layers of noise, a broad one
// for the large slow eddies and finer ones for the curls inside them, so the cloud pulls out
// into drifting tendrils and folds as real ink does. The specks leave long soft trails that fade
// into the charcoal, and they run from deep teal to pale silver as they spread and thin out.
(function () {
  'use strict';

  const DEFAULT_SEED = 5533;
  const GROUND = [17, 22, 24];
  const OCTAVES = 3; // layers of noise: broad eddies, then finer curls
  const FIELD_SCALE = 0.0024; // smaller value gives broader eddies
  const FIELD_DRIFT = 0.03; // how fast the field itself changes, per second
  const TURNS = 2.2; // how many full turns the noise can give a heading
  const DROP_EVERY = 8; // seconds between drops, on average
  const SPECKS = 320; // specks in each drop
  const MAX_DROPS = 5;
  const LIFE_MIN = 12; // seconds a speck lives
  const LIFE_MAX = 22;
  const THROW = 70; // pixels per second a speck is first thrown outward
  const CURRENT = 22; // pixels per second the currents carry it
  const VEIL_EVERY = 5; // the veil is laid on one frame in five, five times as strong
  const VEIL_ALPHA = 0.032;
  const TEAL = [38, 138, 142];
  const SILVER = [214, 226, 230];

  // Add ?seed=<number> to the URL for a different pool of ink.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  let specks = [];
  let nextDrop = 0;
  let frame = 0;
  const groundColour = 'rgb(' + GROUND.join(', ') + ')';
  const veilColour = 'rgba(' + GROUND.join(', ') + ', ' + VEIL_ALPHA * VEIL_EVERY + ')';

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, groundColour);
    specks = [];
    nextDrop = 0.5;
    frame = 0;
  }

  // A drop lands: a burst of specks thrown outward from one point.
  function drop(size) {
    const cx = size.width * random.range(0.15, 0.85);
    const cy = size.height * random.range(0.15, 0.85);
    const mix = random.range(0.15, 0.85); // how teal or silver this drop runs
    for (let i = 0; i < SPECKS; i++) {
      const a = random.range(0, Gallery.TAU);
      const r = Math.abs(random.next() + random.next() - 1) * 14;
      const throwSpeed = THROW * random.range(0.3, 1);
      specks.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        px: cx,
        py: cy,
        vx: Math.cos(a) * throwSpeed,
        vy: Math.sin(a) * throwSpeed,
        age: 0,
        life: random.range(LIFE_MIN, LIFE_MAX),
        tone: Math.min(1, Math.max(0, mix + random.range(-0.3, 0.3))),
      });
    }
  }

  function rgba(c, alpha) {
    return 'rgba(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    frame++;
    if (frame % VEIL_EVERY === 0) {
      ctx.fillStyle = veilColour;
      ctx.fillRect(0, 0, size.width, size.height);
    }

    if (time >= nextDrop) {
      if (specks.length < SPECKS * MAX_DROPS) drop(size);
      nextDrop = time + random.range(0.6, 1.4) * DROP_EVERY;
    }

    const kept = [];
    const slow = Math.pow(0.35, dt); // the first throw dies away, so the currents take over
    ctx.lineCap = 'round';
    for (const s of specks) {
      if (s.age >= s.life) continue;
      const turn = noise(s.x * FIELD_SCALE, s.y * FIELD_SCALE + time * FIELD_DRIFT) * Gallery.TAU * TURNS;
      s.vx *= slow;
      s.vy *= slow;
      s.px = s.x;
      s.py = s.y;
      s.x += (s.vx + Math.cos(turn) * CURRENT) * dt;
      s.y += (s.vy + Math.sin(turn) * CURRENT) * dt;
      s.age += dt;
      if (s.x < -20 || s.x > size.width + 20 || s.y < -20 || s.y > size.height + 20) {
        s.age = s.life;
        continue;
      }

      // Teal where the ink is thick, silver as it thins out, and each speck fades in and out.
      const life = s.age / s.life;
      const envelope = Math.sin(Math.PI * Math.min(1, life));
      const c = Gallery.mix(TEAL, SILVER, Math.min(1, s.tone * 0.7 + life * 0.5));
      ctx.strokeStyle = rgba(c, 0.95 * envelope);
      ctx.lineWidth = 1.5 - 0.7 * life;
      ctx.beginPath();
      ctx.moveTo(s.px, s.py);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      kept.push(s);
    }
    specks = kept;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
