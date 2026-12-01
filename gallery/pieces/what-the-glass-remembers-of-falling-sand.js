// What the Glass Remembers of Falling Sand: a sandpile. Grains fall from a
// source that drifts slowly across the top of the window. Each grain lands on
// a column of the pile, and the shared sandpile settles it at a natural
// slope. The pile is shaded so it reads as smooth, glossy glass in
// monochrome. When it nears the top of the window, it settles back to empty,
// and the falling begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 2222;
  const COLUMNS = 240; // grid columns across the window
  const REST_SLOPE = 2; // steepest difference between neighbouring columns
  const GRAINS_PER_FRAME = 6;
  const SOURCE_SWING = 0.36; // how far the source travels, as a fraction of the width
  const SOURCE_SPEED = 0.05; // radians per second of the source's sweep
  const CLEAR_AT = 0.85; // a pile this tall, as a fraction of the grid, is cleared
  const BACKGROUND = [10, 10, 12];

  // Add ?seed=<number> to the URL for a different pile.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const pile = Gallery.createSandpile(COLUMNS, REST_SLOPE);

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
      // Each grain lands a little off the source, so the pile widens.
      const landing = Math.min(COLUMNS - 1, Math.max(0, x + Math.round(random.range(-3, 3))));
      pile.add(landing);
    }
  }

  // Clears the pile back to flat once it is close to the top of the grid.
  // True once the pile has reached the top. The loop then fades the piece out and starts it again.
  let full = false;
  function clearIfTall() {
    if (pile.tallest() > rows * CLEAR_AT) {
      full = true;
    }
  }

  // Paints each cell from the pile. Cells under the surface are glass; the
  // shade follows the surface slope, so the light seems to come from above.
  function paint() {
    const heights = pile.heights;
    const data = image.data;
    for (let x = 0; x < COLUMNS; x++) {
      const left = x > 0 ? heights[x - 1] : heights[x];
      const slope = heights[x] - left;
      for (let y = 0; y < rows; y++) {
        const i = (y * COLUMNS + x) * 4;
        const depth = rows - y; // height of this cell above the grid's floor
        if (depth <= heights[x]) {
          const surface = Math.min(1, heights[x] / (rows * 0.7));
          const sheen = Math.max(0, Math.min(1, 0.5 + 0.15 * slope));
          const lum = 70 + 175 * surface * (0.6 + 0.4 * sheen);
          data[i] = lum;
          data[i + 1] = lum;
          data[i + 2] = lum;
          data[i + 3] = 255;
        } else {
          data[i] = BACKGROUND[0];
          data[i + 1] = BACKGROUND[1];
          data[i + 2] = BACKGROUND[2];
          data[i + 3] = 255;
        }
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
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
