// The Spiral Grows in the Dusk: a phyllotaxis spiral. Each point sits at the
// golden angle from the one before, and its distance from the centre grows
// with the square root of its number. That placement is the pattern seen in
// sunflower heads and pine cones. Each point flares when it is placed, then
// cools to its settled colour, so the spiral visibly grows outward. The
// colour runs from peach at the centre to dusk blue at the edge, and the
// whole spiral turns slowly, then holds and fades.
(function () {
  'use strict';

  const DEFAULT_SEED = 1313;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.5 degrees
  const POINT_COUNT = 1400;
  const CYCLE = 70; // seconds from empty to full and back
  const GROW = 55; // seconds for the spiral to fill
  const FADE = 8; // seconds at the end of the cycle when it fades
  const TURN_SPEED = 0.03; // radians per second the spiral turns
  const FLARE_SECONDS = 6; // how long a newly placed point takes to cool to its settled colour
  const PALETTE = Gallery.palettes.dusk;
  const GROUND_CENTRE = '#2a2826';
  const GROUND_EDGE = '#0c0b0a';
  const SETTLED_ALPHA_CENTRE = 0.95;
  const SETTLED_ALPHA_EDGE = 0.35;

  // Add ?seed=<number> to the URL for a different starting turn.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  // Points are placed once, relative to the window's size, on each resize.
  let radius = 1;
  let centreX = 0;
  let centreY = 0;

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height / 2;
    // The outermost point lands on the edge of the window's shorter half-side,
    // so the spiral fills it. Spacing scales with the square root of n.
    radius = (Math.min(size.width, size.height) / 2) / Math.sqrt(POINT_COUNT);
  }

  // Colour of a point at a fraction of the way out: peach at the centre,
  // cooling through coral and lilac to dusk blue at the edge.
  function colourAt(fraction) {
    return Gallery.paletteAt(PALETTE, fraction * 0.8);
  }

  // Settled brightness: strongest at the centre, falling toward the edge.
  function settledAlphaAt(fraction) {
    return SETTLED_ALPHA_CENTRE + (SETTLED_ALPHA_EDGE - SETTLED_ALPHA_CENTRE) * fraction;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillRadialGlow(ctx, size, GROUND_CENTRE, GROUND_EDGE);

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));
    const progress = Math.min(1, t / GROW);
    const count = Math.floor(progress * POINT_COUNT);
    const turn = startTurn + TURN_SPEED * time;

    for (let n = 0; n < count; n++) {
      const angle = n * GOLDEN_ANGLE + turn;
      const distance = radius * Math.sqrt(n);
      const fraction = distance / (radius * Math.sqrt(POINT_COUNT));

      // Each point was placed at its own moment in the growth. It flares
      // bright on arrival and cools to its settled colour over FLARE_SECONDS.
      const placedAt = (n / POINT_COUNT) * GROW;
      const age = t - placedAt;
      const flare = Math.max(0, 1 - age / FLARE_SECONDS);

      const settled = settledAlphaAt(fraction);
      ctx.globalAlpha = Math.min(1, settled + (1 - settled) * flare) * fade;
      ctx.fillStyle = colourAt(fraction);
      ctx.beginPath();
      ctx.arc(
        centreX + distance * Math.cos(angle),
        centreY + distance * Math.sin(angle),
        1 + 1.6 * (1 - fraction) + 1.2 * flare,
        0,
        Math.PI * 2
      );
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
