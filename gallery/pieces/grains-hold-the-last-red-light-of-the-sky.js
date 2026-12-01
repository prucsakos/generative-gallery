// Grains Hold the Last Red Light of the Sky: a sandpile under northern lights, in
// black, white and one red. Grains are dropped at a column near the middle of the
// window, and each one settles by the sandpile rule: a column that grows too
// steep sends grains to its lower neighbour, so the sand spreads into a pale
// heap with slopes at rest. The sky is black, with a faint white band that
// drifts slowly like an aurora. The tallest column of each heap is marked in red,
// the single colour of the piece.
(function () {
  'use strict';

  const DEFAULT_SEED = 2424;
  const COLUMNS = 180; // columns across the window
  const REST_SLOPE = 2; // how steep a pile may stand before grains slide down it
  const DROP_EVERY = 2; // frames between dropped grains
  const DROP_SPREAD = 0.3; // share of the width the grains land across, centred
  const SKY = '#000000';
  const SKY_BAND = 'rgba(255, 255, 255, 0.07)';
  const SAND = '#f4f4f0';
  const RED = '#e0221c';
  const BAND_PERIOD = 40; // seconds for the aurora band to sweep across the window
  const RESET_GRAINS = 45; // when the tallest column reaches this many grains, the sand starts again
  const RESET_FRACTION = 0.7; // the tallest pile fills this share of the window's height at the reset

  // Add ?seed=<number> to the URL for a different drift of sand.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let pile = null;
  let full = false;
  let frame = 0;
  let columnWidth = 1;
  let grainHeight = 1; // pixels per grain, so a full pile fills RESET_FRACTION of the window

  function setup(ctx, size) {
    pile = Gallery.createSandpile(COLUMNS, REST_SLOPE);
    full = false;
    columnWidth = size.width / COLUMNS;
    grainHeight = (size.height * RESET_FRACTION) / RESET_GRAINS;
    frame = 0;
  }

  // Drops a grain at a random column across the middle of the window.
  function dropGrain() {
    const span = COLUMNS * DROP_SPREAD;
    const column = Math.floor(COLUMNS / 2 - span / 2 + random.next() * span);
    pile.add(Math.max(0, Math.min(COLUMNS - 1, column)));
  }

  // The aurora: a faint white band that sweeps slowly across the sky.
  function drawBand(ctx, size, time) {
    const phase = ((time % BAND_PERIOD) / BAND_PERIOD);
    const x = (phase * 1.4 - 0.2) * size.width;
    const width = size.width * 0.3;
    const band = ctx.createLinearGradient(x - width, 0, x + width, 0);
    band.addColorStop(0, 'rgba(255, 255, 255, 0)');
    band.addColorStop(0.5, SKY_BAND);
    band.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  function draw(ctx, size, dt, time) {
    if (frame % DROP_EVERY === 0 && frame > 0) {
      dropGrain();
    }
    frame++;

    // The sand starts again once the tallest column reaches the reset height.
    if (pile.tallest() >= RESET_GRAINS) {
      full = true; // the loop fades the piece out and starts it again
    }

    ctx.fillStyle = SKY;
    ctx.fillRect(0, 0, size.width, size.height);
    drawBand(ctx, size, time);

    // Each column rises from the floor, one grain per fixed height. The tallest
    // column is drawn in red.
    const heights = pile.heights;
    const tallest = pile.tallest();
    for (let i = 0; i < COLUMNS; i++) {
      const h = heights[i];
      if (h <= 0) continue;
      const pixels = h * grainHeight;
      ctx.fillStyle = h === tallest ? RED : SAND;
      ctx.fillRect(i * columnWidth, size.height - pixels, columnWidth + 0.5, pixels);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    setup: setup,
    draw: draw,
  });
})();
