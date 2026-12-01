// A City Seen From Above Keeps Its Golden Lamps: a phyllotaxis spiral read as a
// city at night. Each point is placed at the golden angle from the one before,
// the arrangement seen in sunflower heads, so the blocks spread evenly from the
// centre. Each point is a lamp; faint streets run between points that are a few
// steps apart in the spiral, so the city has a grain. The lamps brighten and dim
// slowly, out of step, and the blocks fill outward over time, as a city lights
// up. The palette is warm earth tones on dark umber.
(function () {
  'use strict';

  const DEFAULT_SEED = 1900;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.5 degrees
  const GROUND_CENTRE = '#3a2a1e';
  const GROUND_EDGE = '#120c08';
  const LAMPS = ['#f0a35a', '#e0a46b', '#c8793a', '#ffd27f', '#b5793f'];
  const STREET = 'rgba(224, 164, 107, 0.12)';
  const POINT_COUNT = 900;
  const STREET_SKIP = 21; // a street joins each lamp to the one this many steps further along
  const CYCLE = 80; // seconds from empty to full and back
  const GROW = 60; // seconds for the city to fill
  const FADE = 10; // seconds at the end of the cycle when it fades
  const TURN_SPEED = 0.01; // radians per second the city turns very slowly
  const FLICKER_SPEED = 0.35; // how fast each lamp dims and brightens

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  // Each lamp's colour and its own flicker phase, fixed for the piece.
  const lamps = [];
  for (let n = 0; n < POINT_COUNT; n++) {
    lamps.push({ colour: random.pick(LAMPS), phase: random.range(0, Math.PI * 2) });
  }

  let radius = 1;
  let centreX = 0;
  let centreY = 0;

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height / 2;
    radius = (Math.min(size.width, size.height) / 2) / Math.sqrt(POINT_COUNT);
  }

  // Position of lamp n, at the golden angle from the centre, turned by `turn`.
  function positionOf(n, turn) {
    const angle = n * GOLDEN_ANGLE + turn;
    const distance = radius * Math.sqrt(n);
    return {
      x: centreX + distance * Math.cos(angle),
      y: centreY + distance * Math.sin(angle),
      fraction: distance / (radius * Math.sqrt(POINT_COUNT)),
    };
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillRadialGlow(ctx, size, GROUND_CENTRE, GROUND_EDGE);

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));
    const progress = Math.min(1, t / GROW);
    const count = Math.floor(progress * POINT_COUNT);
    const turn = startTurn + TURN_SPEED * time;

    // Streets first, so the lamps sit on top of them.
    ctx.strokeStyle = STREET;
    ctx.lineWidth = 1;
    ctx.globalAlpha = fade;
    for (let n = 0; n + STREET_SKIP < count; n++) {
      const a = positionOf(n, turn);
      const b = positionOf(n + STREET_SKIP, turn);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Then the lamps, each dimming and brightening on its own phase.
    for (let n = 0; n < count; n++) {
      const p = positionOf(n, turn);
      const lamp = lamps[n];
      const flicker = 0.6 + 0.4 * Math.sin(time * FLICKER_SPEED + lamp.phase);
      ctx.globalAlpha = (0.35 + 0.6 * (1 - p.fraction)) * flicker * fade;
      ctx.fillStyle = lamp.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.2 + 1.4 * (1 - p.fraction), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
