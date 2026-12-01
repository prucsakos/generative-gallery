// A Spiral of Small Gears Turns in Pastel Hours: a phyllotaxis spiral, read as a clockmaker at
// work, in pastel colours on a pale ground. Phyllotaxis places each new point a golden angle
// of about 137.5 degrees round from the last and a little farther out, the way seeds are set
// in a sunflower, so the points fall into interlocking spirals. Here every point is a small
// toothed wheel, each turning against its neighbours: the wheels alternate in direction, as
// meshed gears do. The wheels appear from the centre outward, one after another, until the
// spiral fills the window, and the golden angle itself drifts by a hair, so the whole
// movement slowly shifts. When it is full the piece fades and starts again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3047;
  const GROUND = '#f6f1e8';
  const PASTELS = ['#e89aa0', '#f0b97a', '#e6d46f', '#8fcfb0', '#86b4e6', '#b79ae0'];
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.508 degrees
  const WHEELS = 720;
  const TEETH = 11;
  const APPEAR_RATE = 11; // wheels set into place per second
  const GROW = 4; // seconds a wheel takes to reach its full size
  const TURN_SPEED = 0.28; // radians per second a wheel turns
  const DRIFT = 0.00025; // radians the golden angle swings either way
  const DRIFT_SPEED = 0.05; // radians per second of that swing
  const HOLD = 25; // seconds the full spiral rests before it fades and starts again

  // Add ?seed=<number> to the URL for a different starting turn of the wheels.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let wheels = [];
  let spacing = 1; // distance from the centre of the spiral per square root of the index
  let endTime = 1;
  let now = 0;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const reach = Math.hypot(size.width, size.height) * 0.52;
    spacing = reach / Math.sqrt(WHEELS);
    wheels = [];
    for (let i = 0; i < WHEELS; i++) {
      wheels.push({
        born: (i + 1) / APPEAR_RATE,
        turn: rng.range(0, TAU),
        direction: i % 2 === 0 ? 1 : -1,
        // Smaller wheels in the middle turn a little quicker, as in a real train of gears.
        speed: TURN_SPEED * (1.5 - Math.min(1, Math.sqrt(i / WHEELS))),
        colour: i % PASTELS.length,
      });
    }
    endTime = WHEELS / APPEAR_RATE + GROW + HOLD;
  }

  function smooth(t) {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillBackground(ctx, size, GROUND);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const angle = GOLDEN_ANGLE + DRIFT * Math.sin(DRIFT_SPEED * time);
    const radius = spacing * 0.86; // a wheel's outer radius, a touch under half the gap to its neighbours

    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (let c = 0; c < PASTELS.length; c++) {
      ctx.strokeStyle = PASTELS[c];
      ctx.beginPath();
      for (let i = c; i < WHEELS; i += PASTELS.length) {
        const wheel = wheels[i];
        const grown = smooth((time - wheel.born) / GROW);
        if (grown <= 0) continue;
        const r = radius * grown;
        const dist = spacing * Math.sqrt(i + 0.5);
        const a = i * angle;
        const x = cx + Math.cos(a) * dist;
        const y = cy + Math.sin(a) * dist;
        const turn = wheel.turn + wheel.direction * wheel.speed * time;

        // The rim, the teeth round it, and four spokes to the hub.
        ctx.moveTo(x + r * 0.8, y);
        ctx.arc(x, y, r * 0.8, 0, TAU);
        for (let k = 0; k < TEETH; k++) {
          const t = turn + (k / TEETH) * TAU;
          const cos = Math.cos(t);
          const sin = Math.sin(t);
          ctx.moveTo(x + cos * r * 0.8, y + sin * r * 0.8);
          ctx.lineTo(x + cos * r, y + sin * r);
        }
        for (let k = 0; k < 4; k++) {
          const t = turn + (k / 4) * TAU;
          ctx.moveTo(x + Math.cos(t) * r * 0.16, y + Math.sin(t) * r * 0.16);
          ctx.lineTo(x + Math.cos(t) * r * 0.8, y + Math.sin(t) * r * 0.8);
        }
      }
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= endTime;
    },
    setup: setup,
    draw: draw,
  });
})();
