// Grains Fall Where the Rain Is Still: a sandpile over a dark lake. Grains
// fall from a source that drifts slowly, and the shared sandpile settles each
// one at a natural slope. The pile is grey, shaded to read as wet stone.
// Its highest crest is the single red mark. Faint white rings spread across
// the black water, as if rain were falling on the lake nearby.
(function () {
  'use strict';

  const DEFAULT_SEED = 6464;
  const COLUMNS = 240; // grid columns across the window
  const REST_SLOPE = 2; // steepest difference between neighbouring columns
  const GRAINS_PER_FRAME = 5;
  const SOURCE_SWING = 0.34; // how far the source travels, as a fraction of the width
  const SOURCE_SPEED = 0.04; // radians per second of the source's sweep
  const CLEAR_AT = 0.8; // a pile this tall, as a fraction of the grid, is cleared
  const WATER = [10, 10, 10];
  const STONE_DARK = 60;
  const STONE_LIGHT = 232;
  const RED = [215, 38, 30];
  const RING_COUNT = 6;
  const RING_PERIOD = 6; // seconds per ring cycle
  const RING_SPEED = 26; // pixels per second the ring grows

  // Add ?seed=<number> to the URL for a different pile and rings.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const pile = Gallery.createSandpile(COLUMNS, REST_SLOPE);

  // Each ring is a drop of rain on the water, at a fixed place with its own phase.
  const rings = [];
  for (let i = 0; i < RING_COUNT; i++) {
    rings.push({
      u: random.range(0.05, 0.95),
      v: random.range(0.05, 0.95),
      phase: random.range(0, RING_PERIOD),
    });
  }

  let rows = 0;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  function setup(ctx, size) {
    rows = Math.max(2, Math.round((COLUMNS * size.height) / size.width));
    pile.clear();
    full = false;
    const pixels = Gallery.createPixelBuffer(COLUMNS, rows);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Drops grains from the source, which sweeps slowly from side to side.
  function drop(time) {
    const position = 0.5 + SOURCE_SWING * Math.sin(SOURCE_SPEED * time);
    const x = Math.min(COLUMNS - 1, Math.max(0, Math.floor(position * COLUMNS)));
    for (let g = 0; g < GRAINS_PER_FRAME; g++) {
      const landing = Math.min(COLUMNS - 1, Math.max(0, x + Math.round(random.range(-3, 3))));
      pile.add(landing);
    }
  }

  // True once the pile has reached the top. The loop then fades the piece out and starts it again.
  let full = false;
  function clearIfTall() {
    if (pile.tallest() > rows * CLEAR_AT) {
      full = true;
    }
  }

  // Paints the pile in greys, lighter where its slope faces the light, and the
  // crest of the tallest columns red.
  function paint() {
    const heights = pile.heights;
    const crest = pile.tallest();
    const data = image.data;
    for (let x = 0; x < COLUMNS; x++) {
      const left = x > 0 ? heights[x - 1] : heights[x];
      const slope = heights[x] - left;
      const sheen = Math.max(0, Math.min(1, 0.5 + 0.12 * slope));
      const surface = Math.min(1, heights[x] / (rows * 0.7));
      const grey = STONE_DARK + (STONE_LIGHT - STONE_DARK) * surface * sheen;
      for (let y = 0; y < rows; y++) {
        const i = (y * COLUMNS + x) * 4;
        const depth = rows - y;
        let colour = WATER;
        if (depth <= heights[x]) {
          colour = [grey, grey, grey];
          if (crest > 0 && heights[x] === crest && depth > heights[x] - 2) {
            colour = RED;
          }
        }
        data[i] = colour[0];
        data[i + 1] = colour[1];
        data[i + 2] = colour[2];
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // Faint white rings spread from each drop on the water.
  function drawRings(ctx, size, time) {
    ctx.lineWidth = 1;
    for (const ring of rings) {
      const age = (time + ring.phase) % RING_PERIOD;
      const radius = age * RING_SPEED;
      ctx.globalAlpha = 0.25 * (1 - age / RING_PERIOD);
      ctx.strokeStyle = '#f2f2f2';
      ctx.beginPath();
      ctx.arc(ring.u * size.width, ring.v * size.height, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, 'rgb(' + WATER.join(', ') + ')');
    drawRings(ctx, size, time);

    drop(time);
    clearIfTall();
    paint();

    Gallery.drawStretched(ctx, offscreen, size, true);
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
