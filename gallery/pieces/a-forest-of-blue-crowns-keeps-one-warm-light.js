// A Forest of Blue Crowns Keeps One Warm Light: a phyllotaxis spiral read as a
// forest at dusk. Each point is a tree crown, placed at the golden angle, the
// arrangement seen in sunflower heads, so the crowns pack evenly outward from the
// centre. The crowns are deep blues, darker toward the edges where the night
// comes first. A single warm light sits low in the forest and glows where the
// last sun touches the crowns. The crowns grow into place slowly and sway in
// their own rhythm.
(function () {
  'use strict';

  const DEFAULT_SEED = 2020;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.5 degrees
  const SKY_TOP = '#070d1e';
  const SKY_BOTTOM = '#13274a';
  const CROWN_CENTRE = [46, 84, 150];
  const CROWN_EDGE = [9, 20, 44];
  const WARM = '#e0a46b';
  const POINT_COUNT = 700;
  const CYCLE = 90; // seconds from empty to full and back
  const GROW = 65; // seconds for the forest to fill
  const FADE = 10; // seconds at the end of the cycle when it fades
  const TURN_SPEED = 0.008; // radians per second the forest turns very slowly
  const SWAY_SPEED = 0.3; // how fast each crown breathes
  const WARM_ANGLE = 0.9; // the warm light sits at this angle from the centre, in radians
  const WARM_RANGE = 0.35; // how wide the warm light spreads around that angle

  // Add ?seed=<number> to the URL for a different forest.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  // Each crown's own sway phase, fixed for the piece.
  const phases = [];
  for (let n = 0; n < POINT_COUNT; n++) {
    phases.push(random.range(0, Math.PI * 2));
  }

  let radius = 1;
  let centreX = 0;
  let centreY = 0;

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height * 0.55;
    radius = (Math.min(size.width, size.height) * 0.5) / Math.sqrt(POINT_COUNT);
  }

  // Mixes the crown colour from the centre's blue to the edge's night blue.
  function crownColour(fraction, brightness) {
    const r = CROWN_CENTRE[0] + (CROWN_EDGE[0] - CROWN_CENTRE[0]) * fraction;
    const g = CROWN_CENTRE[1] + (CROWN_EDGE[1] - CROWN_CENTRE[1]) * fraction;
    const b = CROWN_CENTRE[2] + (CROWN_EDGE[2] - CROWN_CENTRE[2]) * fraction;
    return 'rgba(' + Math.round(r * brightness) + ', ' + Math.round(g * brightness) + ', ' + Math.round(b * brightness) + ', 1)';
  }

  // How much the warm light touches a crown at this angle and distance.
  function warmAt(angle, fraction) {
    let diff = Math.abs(angle - WARM_ANGLE) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const near = Math.max(0, 1 - diff / WARM_RANGE);
    return near * fraction;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));
    const progress = Math.min(1, t / GROW);
    const count = Math.floor(progress * POINT_COUNT);
    const turn = startTurn + TURN_SPEED * time;

    for (let n = 0; n < count; n++) {
      const angle = n * GOLDEN_ANGLE + turn;
      const distance = radius * Math.sqrt(n);
      const fraction = distance / (radius * Math.sqrt(POINT_COUNT));
      const sway = 0.85 + 0.15 * Math.sin(time * SWAY_SPEED + phases[n]);
      const size = (1.8 + 2.6 * (1 - fraction)) * sway;
      const x = centreX + distance * Math.cos(angle);
      const y = centreY + distance * Math.sin(angle) * 0.6;

      const brightness = (0.65 + 0.35 * (1 - fraction)) * fade;
      ctx.globalAlpha = 1;
      ctx.fillStyle = crownColour(fraction, brightness);
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();

      // The warm light: crowns nearest its angle catch a gold rim.
      const warm = warmAt(angle, 1 - fraction * 0.6) * fade;
      if (warm > 0.05) {
        ctx.globalAlpha = warm * 0.9;
        ctx.strokeStyle = WARM;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, size + 0.6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
