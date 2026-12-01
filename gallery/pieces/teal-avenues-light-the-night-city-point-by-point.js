// Teal Avenues Light the Night City Point by Point: a strange attractor drawn point by point, read as a city
// seen from above at night, in charcoal with teal and pale silver. Each new point follows from the last
// through two sine and cosine formulas, so the sequence wanders for ever without repeating, and tens of
// thousands of points are laid down every frame into a grid that counts how often each cell is visited.
// The counts fade slowly and the formulas drift, so the figure shifts. The cells the points visit
// rarely stay charcoal, those they visit often glow teal, and the places they keep returning to shine
// pale silver, so the figure reads as avenues and ring roads of light seen from high above. Under it
// lies the faint plan of a city, a grid of streets with a few windows lit in the blocks.
(function () {
  'use strict';

  const DEFAULT_SEED = 5810;
  const PALETTE = ['#0a0e0f', '#131c1e', '#1d4448', '#2f878a', '#7bbdbd', '#e4eeee'];
  const STREET = 'rgba(120, 170, 172, 0.07)';
  const BLOCK = 74; // pixels between streets, at a window 1000 pixels wide
  const WINDOWS = 160;
  const DRIFT_SPEED = 0.018;

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const phases = [random.range(0, 6.28), random.range(0, 6.28), random.range(0, 6.28), random.range(0, 6.28)];

  const attractor = Gallery.createAttractorDensity({
    cellBudget: 90000, // grid cells, shared across the window's shape
    pointsPerFrame: 34000,
    fade: 0.968, // share of each cell's count kept every frame
    extent: 2.8, // the figure's values lie roughly in [-extent, extent]
    palette: PALETTE,
    x0: random.range(-0.5, 0.5),
    y0: random.range(-0.5, 0.5),
    // The formulas' constants, each drifting slowly around a value that makes a figure of crossing avenues.
    constants: function (time) {
      return {
        a: 1.7 + 0.08 * Math.sin(DRIFT_SPEED * time + phases[0]),
        b: 1.7 + 0.08 * Math.sin(DRIFT_SPEED * 0.8 * time + phases[1]),
        c: 0.6 + 0.06 * Math.sin(DRIFT_SPEED * 0.6 * time + phases[2]),
        d: 1.2 + 0.06 * Math.sin(DRIFT_SPEED * 0.9 * time + phases[3]),
      };
    },
  });

  let windows = [];

  function setup(ctx, size) {
    attractor.setup(ctx, size);
    const rng = Gallery.createRandom(seed + 6);
    windows = [];
    for (let i = 0; i < WINDOWS; i++) {
      windows.push({ x: rng.range(0, size.width), y: rng.range(0, size.height), phase: rng.range(0, 6.28) });
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, '#0a0e0f');
    attractor.draw(ctx, size, time);

    // The faint plan of the city: a grid of streets.
    const block = BLOCK * (size.width / 1000);
    ctx.lineWidth = 1;
    ctx.strokeStyle = STREET;
    ctx.beginPath();
    for (let x = block / 2; x < size.width; x += block) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
    }
    for (let y = block / 2; y < size.height; y += block) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(size.width, y + 0.5);
    }
    ctx.stroke();

    // A few windows lit in the blocks, each brightening and dimming slowly.
    for (const w of windows) {
      const glow = 0.25 + 0.2 * Math.sin(time * 0.4 + w.phase);
      ctx.fillStyle = 'rgba(214, 228, 232, ' + glow + ')';
      ctx.fillRect(w.x, w.y, 1.5, 1.5);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
