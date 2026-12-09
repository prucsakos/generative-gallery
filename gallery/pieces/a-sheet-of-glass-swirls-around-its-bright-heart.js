// A Sheet of Glass Swirls Around Its Bright Heart: a phyllotaxis spiral, read as molten
// glass, in monochrome with a fine grain. Each point sits at the golden angle from the
// one before, the arrangement seen in sunflower heads, and its distance from the centre
// grows with the square root of its number, so the points pack evenly outward. Here the
// points are soft discs of light that grow, brightest at the centre where the glass is
// hottest and darker toward the cooler edge. The whole spiral turns very slowly, and the
// glow rises and falls through it like heat passing outward. Over a minute the spiral
// fills in, holds, and fades, then the glass is poured again.
(function () {
  'use strict';

  const DEFAULT_SEED = 1618;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // about 137.5 degrees
  const BACKGROUND_CENTRE = '#2a2a2b';
  const BACKGROUND_EDGE = '#070708';
  const LIGHT = [244, 244, 240];
  const POINT_COUNT = 1100;
  const GROW = 40; // seconds for the spiral to fill
  const HOLD = 25; // seconds it holds, full
  const FADE = 10; // seconds it fades at the end
  const TURN_SPEED = 0.012; // radians per second the spiral turns
  const HEAT_SPEED = 0.35; // how fast the glow travels outward, in turns of the radius per second
  const REACH = 0.47; // the spiral's reach, as a fraction of each half-side
  const SOFT = 3; // how much larger a disc's soft halo is than its core

  // Add ?seed=<number> to the URL for a different start in the turn.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  let cx = 0;
  let cy = 0;
  let rx = 1;
  let ry = 1;
  let unit = 1;
  let ground = null; // the glass, painted once per size
  const LIGHT_STYLE = 'rgb(' + LIGHT[0] + ', ' + LIGHT[1] + ', ' + LIGHT[2] + ')';

  // Paints `paint` once into a canvas the size of the window's pixels. Copying that canvas
  // each frame costs far less than filling a gradient over the whole window every frame.
  function paintOnce(ctx, size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c, size);
    return canvas;
  }

  function setup(ctx, size) {
    cx = size.width / 2;
    cy = size.height / 2;
    rx = size.width * REACH;
    ry = size.height * REACH;
    // The point spacing follows the smaller reach, so the discs stay round.
    unit = Math.min(rx, ry) / Math.sqrt(POINT_COUNT);
    // The glass: a dark sheet, a little lighter at the centre where it is hottest.
    ground = paintOnce(ctx, size, function (c) {
      const radius = Math.hypot(size.width, size.height) / 2;
      const gradient = c.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, BACKGROUND_CENTRE);
      gradient.addColorStop(1, BACKGROUND_EDGE);
      Gallery.fillBackground(c, size, gradient);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.drawImage(ground, 0, 0, size.width, size.height);

    const t = time % (GROW + HOLD + FADE);
    const progress = Math.min(1, t / GROW);
    const fade = t < GROW + HOLD ? 1 : Math.max(0, 1 - (t - GROW - HOLD) / FADE);
    const count = Math.floor(progress * POINT_COUNT);
    const turn = startTurn + TURN_SPEED * time;

    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = LIGHT_STYLE;
    for (let n = 1; n < count; n++) {
      const fraction = Math.sqrt(n / POINT_COUNT); // 0 at the centre, 1 at the edge
      const angle = n * GOLDEN_ANGLE + turn;
      // Each axis spans its own side of the window, so the spiral fills it.
      const x = cx + Math.cos(angle) * fraction * rx;
      const y = cy + Math.sin(angle) * fraction * ry;

      // The glow: strong at the centre, falling toward the edge, with a slow wave of
      // heat passing outward through it.
      const wave = 0.65 + 0.35 * Math.sin((fraction * 5 - time * HEAT_SPEED) * Math.PI * 2 * 0.5);
      const brightness = (0.12 + 0.7 * Math.pow(1 - fraction, 1.4)) * wave * fade;
      const core = unit * (0.45 + 0.55 * (1 - fraction * 0.6));

      ctx.globalAlpha = brightness * 0.22;
      ctx.beginPath();
      ctx.arc(x, y, core * SOFT, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = brightness;
      ctx.beginPath();
      ctx.arc(x, y, core, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
