// Neon Lights Climb the Spiral of the Night: a phyllotaxis spiral read as a city
// seen from above at night, in neon on near-black. Each point is a light, placed
// at the golden angle, the arrangement seen in sunflower heads. Each light has a
// soft neon halo, and neon streets join lights that lie a few steps apart in the
// spiral. The colours cycle around the spiral, and the whole city turns very
// slowly, so the lights seem to climb outward as it fills.
(function () {
  'use strict';

  const DEFAULT_SEED = 8181;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.5 degrees
  const BACKGROUND = '#07080c';
  const NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000', '#00ff9c'];
  const POINT_COUNT = 800;
  const STREET_SKIP = 17; // a street joins each light to the one this many steps further along
  const CYCLE = 85; // seconds from empty to full and back
  const GROW = 60; // seconds for the city to fill
  const FADE = 10; // seconds at the end of the cycle when it fades
  const TURN_SPEED = 0.01; // radians per second the city turns very slowly
  const HALO_RADIUS = 4; // the halo's size, as a multiple of the light's size

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  let radius = 1;
  let centreX = 0;
  let centreY = 0;

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height / 2;
    radius = (Math.min(size.width, size.height) * 0.5) / Math.sqrt(POINT_COUNT);
  }

  // Position of light n, at the golden angle from the centre, turned by `turn`.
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
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, size.width, size.height);

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));
    const progress = Math.min(1, t / GROW);
    const count = Math.floor(progress * POINT_COUNT);
    const turn = startTurn + TURN_SPEED * time;

    // Neon streets first, each in the colour of its starting light.
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.35 * fade;
    for (let n = 0; n + STREET_SKIP < count; n += 2) {
      const a = positionOf(n, turn);
      const b = positionOf(n + STREET_SKIP, turn);
      ctx.strokeStyle = NEON[n % NEON.length];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Each light: a faint halo, then a bright core.
    for (let n = 0; n < count; n++) {
      const p = positionOf(n, turn);
      const colour = NEON[n % NEON.length];
      const core = 1.2 + 1.5 * (1 - p.fraction);
      ctx.globalAlpha = 0.18 * fade;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, core * HALO_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = (0.6 + 0.4 * (1 - p.fraction)) * fade;
      ctx.beginPath();
      ctx.arc(p.x, p.y, core, 0, Math.PI * 2);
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
