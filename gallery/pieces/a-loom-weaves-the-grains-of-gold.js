// A Loom Weaves the Grains of Gold: a sandpile, woven like cloth. Grains fall
// from a shuttle that sweeps slowly across the window, and the shared sandpile
// settles each one at a natural slope. The pile is painted in muted greens
// that warm to gold near the crest, and faint vertical warp threads run over
// it, as on a loom. When the cloth nears the top of the window, it is cleared
// and the weaving begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 8686;
  const COLUMNS = 240; // grid columns across the window
  const REST_SLOPE = 2; // steepest difference between neighbouring columns
  const GRAINS_PER_FRAME = 5;
  const SHUTTLE_SWING = 0.36; // how far the shuttle travels, as a fraction of the width
  const SHUTTLE_SPEED = 0.05; // radians per second of the shuttle's sweep
  const CLEAR_AT = 0.85; // a pile this tall, as a fraction of the grid, is cleared
  const GREEN_LOW = [46, 66, 50];
  const GREEN_HIGH = [110, 138, 92];
  const GOLD = [201, 165, 74];
  const GROUND = [12, 16, 13];
  const WARP_SPACING = 6; // pixels between warp threads
  const WARP_COLOR = 'rgba(232, 214, 160, 0.09)';

  // Add ?seed=<number> to the URL for a different weave.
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

  // The shuttle drops grains as it sweeps side to side.
  function drop(time) {
    const position = 0.5 + SHUTTLE_SWING * Math.sin(SHUTTLE_SPEED * time);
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

  // Mixes two colours by t, returning [r, g, b].
  const mix = Gallery.mix;

  // Paints the pile: green at its foot, warming to gold near the crest.
  function paint() {
    const heights = pile.heights;
    const data = image.data;
    for (let x = 0; x < COLUMNS; x++) {
      for (let y = 0; y < rows; y++) {
        const i = (y * COLUMNS + x) * 4;
        const depth = rows - y;
        let colour = GROUND;
        if (depth <= heights[x]) {
          const near = depth / Math.max(1, heights[x]); // 1 at the foot, 0 at the crest
          const tone = mix(GREEN_LOW, GREEN_HIGH, Math.min(1, heights[x] / (rows * 0.5)));
          colour = mix(tone, GOLD, Math.pow(1 - near, 2.5) * 0.9);
        }
        data[i] = colour[0];
        data[i + 1] = colour[1];
        data[i + 2] = colour[2];
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // Faint vertical warp threads, over the cloth.
  function drawWarp(ctx, size) {
    ctx.strokeStyle = WARP_COLOR;
    ctx.lineWidth = 1;
    for (let x = 0; x < size.width; x += WARP_SPACING) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, 'rgb(' + GROUND.join(', ') + ')');

    drop(time);
    clearIfTall();
    paint();

    Gallery.drawStretched(ctx, offscreen, size, true);
    drawWarp(ctx, size);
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
