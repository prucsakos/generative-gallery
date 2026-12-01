// A City of Lamps Settles in Gold: a sandpile seen as a city from above at
// night. Grains fall from a source that drifts slowly, and each one settles
// onto the pile. The pile is painted in muted greens, with the tops of the
// heaps warming to gold, like street lamps seen from high above. The ground
// is near-black, and a few pale lamps glimmer across the dark.
(function () {
  'use strict';

  const DEFAULT_SEED = 3737;
  const COLUMNS = 240; // grid columns across the window
  const REST_SLOPE = 2; // steepest difference between neighbouring columns
  const GRAINS_PER_FRAME = 6;
  const SOURCE_SWING = 0.36; // how far the source travels, as a fraction of the width
  const SOURCE_SPEED = 0.04; // radians per second of the source's sweep
  const CLEAR_AT = 0.85; // a pile this tall, as a fraction of the grid, is cleared
  const GROUND = [9, 13, 11];
  const GREEN_LOW = [44, 70, 54];
  const GREEN_HIGH = [96, 130, 88];
  const GOLD = [201, 165, 74];
  const LAMP_COUNT = 90;
  const LAMP_BRIGHTNESS = 0.5;

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const pile = Gallery.createSandpile(COLUMNS, REST_SLOPE);

  // Lamps are fixed points of light in the dark around the pile.
  const lamps = [];
  for (let i = 0; i < LAMP_COUNT; i++) {
    lamps.push({ u: random.next(), v: random.next(), size: random.range(0.6, 1.4) });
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

  // Mixes two colours by t, returning [r, g, b].
  const mix = Gallery.mix;

  // Paints the pile: green where the heap is low, warming to gold near its
  // top, and the ground in between.
  function paint() {
    const heights = pile.heights;
    const data = image.data;
    for (let x = 0; x < COLUMNS; x++) {
      for (let y = 0; y < rows; y++) {
        const i = (y * COLUMNS + x) * 4;
        const depth = rows - y;
        let colour = GROUND;
        if (depth <= heights[x]) {
          const height = heights[x] / rows;
          const near = depth / Math.max(1, heights[x]); // 1 at the base, 0 at the top
          const tone = mix(GREEN_LOW, GREEN_HIGH, Math.min(1, height * 2));
          colour = mix(tone, GOLD, Math.pow(1 - near, 3) * 0.85);
        }
        data[i] = colour[0];
        data[i + 1] = colour[1];
        data[i + 2] = colour[2];
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // Lamps glimmer in the dark. Each one brightens and dims on its own phase.
  function drawLamps(ctx, size, time) {
    ctx.fillStyle = 'rgb(' + GOLD.join(', ') + ')';
    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      const glimmer = 0.5 + 0.5 * Math.sin(0.5 * time + i);
      ctx.globalAlpha = LAMP_BRIGHTNESS * glimmer;
      ctx.beginPath();
      ctx.arc(lamp.u * size.width, lamp.v * size.height, lamp.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, 'rgb(' + GROUND.join(', ') + ')');
    drawLamps(ctx, size, time);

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
