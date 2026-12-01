// The Last Embers Drift Up and Go Grey: a flow field driven by layered noise, read as embers in a
// dying fire, in monochrome with fine grain. Sparks lift from a bed of coals at the bottom of
// the window and rise on a field of directions built from three layers of noise, a broad one
// for the slow draughts and finer ones for the flutter inside them. Each ember is born white,
// cools through grey as it climbs, and leaves a soft trail that fades into the dark. Over the
// length of the piece the fire dies: fewer sparks rise, each is dimmer and slower, and the coals
// sink toward black. When almost nothing is left the piece fades and the fire is lit again.
(function () {
  'use strict';

  const DEFAULT_SEED = 6612;
  const GROUND = [7, 7, 7];
  const OCTAVES = 3; // layers of noise: broad draughts, then finer flutter
  const FIELD_SCALE = 0.0021; // smaller value gives broader draughts
  const FIELD_DRIFT = 0.04; // how fast the field itself changes, per second
  const FLUTTER = 1.35; // how far the noise turns an ember from straight up, in radians
  const POOL = 1100; // most embers alive at once
  const BURN_RATE = 150; // embers born per second at full heat
  const LIFE_MIN = 5; // seconds an ember lives
  const LIFE_MAX = 11;
  const SPEED = 40; // pixels per second at full heat
  const DYING = 105; // seconds the fire takes to die down
  const VEIL_EVERY = 5; // the veil is laid on one frame in five, five times as strong
  const VEIL_ALPHA = 0.045;
  const COALS = 140;
  const POINTER_REACH = 0.16; // how far a mouse or finger reaches, as a fraction of the shorter side
  const POINTER_PUSH = 70; // pixels per second the embers are blown away at its centre

  // Add ?seed=<number> to the URL for a different fire.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  // A mouse or finger over the canvas is a breath of air that blows the embers aside. The canvas
  // keeps touch-action: none, so a finger does not scroll the page.
  const pointerState = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'));
  let embers = [];
  let coals = [];
  let owed = 0; // embers owed to the fire, carried between frames
  let frame = 0;
  let now = 0;
  const groundColour = 'rgb(' + GROUND.join(', ') + ')';
  const veilColour = 'rgba(' + GROUND.join(', ') + ', ' + VEIL_ALPHA * VEIL_EVERY + ')';

  // How strongly the fire burns at a time: 1 at the start, falling to almost nothing.
  function heatAt(time) {
    return Math.max(0.03, 1 - Math.pow(Math.min(1, time / DYING), 1.15));
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, groundColour);
    embers = [];
    for (let i = 0; i < POOL; i++) embers.push({ alive: false, x: 0, y: 0, px: 0, py: 0, age: 0, life: 1 });
    const rng = Gallery.createRandom(seed + 2);
    coals = [];
    for (let i = 0; i < COALS; i++) {
      coals.push({ x: rng.range(0.16, 0.84), y: rng.range(0.93, 0.995), size: rng.range(1, 3), phase: rng.range(0, Math.PI * 2) });
    }
    owed = 0;
    frame = 0;
  }

  function spawn(size) {
    for (const e of embers) {
      if (e.alive) continue;
      // Sparks lift from the middle of the bed, most of them near its centre.
      const x = size.width * (0.5 + (random.next() + random.next() + random.next() - 1.5) * 0.3);
      e.x = x;
      e.y = size.height * random.range(0.9, 0.99);
      e.px = e.x;
      e.py = e.y;
      e.age = 0;
      e.life = random.range(LIFE_MIN, LIFE_MAX);
      e.alive = true;
      return;
    }
  }

  function grey(level, alpha) {
    const v = Math.round(level);
    return 'rgba(' + v + ', ' + v + ', ' + v + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    now = time;
    const heat = heatAt(time);

    // A faint veil, laid on one frame in five and five times as strong, so trails fade to black
    // without the haze a very faint veil leaves behind.
    frame++;
    if (frame % VEIL_EVERY === 0) {
      ctx.fillStyle = veilColour;
      ctx.fillRect(0, 0, size.width, size.height);
    }

    owed += BURN_RATE * heat * dt;
    while (owed >= 1) {
      spawn(size);
      owed -= 1;
    }

    const pointer = pointerState.position;
    const reach = Math.min(size.width, size.height) * POINTER_REACH;
    ctx.lineCap = 'round';
    for (const e of embers) {
      if (!e.alive) continue;
      if (e.age >= e.life || e.y < -10 || e.x < -10 || e.x > size.width + 10) {
        e.alive = false;
        continue;
      }
      const turn = noise(e.x * FIELD_SCALE, e.y * FIELD_SCALE + time * FIELD_DRIFT) - 0.5;
      const angle = -Math.PI / 2 + turn * 2 * FLUTTER;
      const speed = SPEED * (0.55 + 0.45 * heat) * (1 - 0.45 * (e.age / e.life));
      e.px = e.x;
      e.py = e.y;
      e.x += Math.cos(angle) * speed * dt;
      e.y += Math.sin(angle) * speed * dt;
      if (pointer) {
        // Embers near the pointer are pushed away from it, most at its centre.
        const dx = e.x - pointer.x;
        const dy = e.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < reach && d > 0.001) {
          const falloff = (1 - d / reach) * (1 - d / reach);
          e.x += (dx / d) * POINTER_PUSH * falloff * dt;
          e.y += (dy / d) * POINTER_PUSH * falloff * dt;
        }
      }
      e.age += dt;

      // Born white, cooling through grey, brightening and fading with its life and the fire.
      const life = e.age / e.life;
      const envelope = Math.sin(Math.PI * Math.min(1, life));
      ctx.strokeStyle = grey(255 - 120 * life, (0.15 + 0.8 * heat) * envelope);
      ctx.lineWidth = 1.5 - 0.6 * life;
      ctx.beginPath();
      ctx.moveTo(e.px, e.py);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
    }

    // The bed of coals, flickering and sinking with the fire.
    for (const c of coals) {
      const flicker = 0.6 + 0.4 * Math.sin(time * 1.3 + c.phase) * Math.sin(time * 0.7 + c.phase * 2);
      ctx.fillStyle = grey(230, 0.55 * heat * flicker);
      ctx.beginPath();
      ctx.arc(c.x * size.width, c.y * size.height, c.size, 0, Gallery.TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= DYING + 8;
    },
    setup: setup,
    draw: draw,
  });
})();
