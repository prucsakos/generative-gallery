// A Sand Keeps the Aurora: a sandpile under the northern lights. Grains fall
// from a source that drifts slowly, and the shared sandpile settles each one
// at a natural slope. The pile is painted in warm earth tones, from umber at
// its base to ochre at its crown. Behind it, curtains of ochre and rose light
// ripple slowly across a deep night sky.
(function () {
  'use strict';

  const DEFAULT_SEED = 5858;
  const COLUMNS = 240; // grid columns across the window
  const REST_SLOPE = 2; // steepest difference between neighbouring columns
  const GRAINS_PER_FRAME = 5;
  const SOURCE_SWING = 0.34; // how far the source travels, as a fraction of the width
  const SOURCE_SPEED = 0.04; // radians per second of the source's sweep
  const CLEAR_AT = 0.8; // a pile this tall, as a fraction of the grid, is cleared
  const SKY_TOP = [10, 9, 18];
  const SKY_BOTTOM = [26, 18, 26];
  const CURTAIN_COLOURS = ['rgba(224, 164, 107, 0.25)', 'rgba(200, 103, 74, 0.2)'];
  const CURTAIN_COUNT = 4;
  const EARTH_BASE = [58, 36, 24]; // umber
  const EARTH_CROWN = [224, 164, 107]; // ochre

  // Add ?seed=<number> to the URL for a different sky and pile.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const pile = Gallery.createSandpile(COLUMNS, REST_SLOPE);

  // Each curtain is a band of light that sways on its own phase.
  const curtains = [];
  for (let i = 0; i < CURTAIN_COUNT; i++) {
    curtains.push({
      u: (i + 0.5 + random.range(-0.2, 0.2)) / CURTAIN_COUNT,
      width: random.range(0.12, 0.2),
      phase: random.range(0, Math.PI * 2),
      colour: CURTAIN_COLOURS[i % CURTAIN_COLOURS.length],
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

  // Paints the pile from umber at its base to ochre at its crown. Cells above
  // the surface are transparent, so the sky shows through.
  function paint() {
    const heights = pile.heights;
    const data = image.data;
    for (let x = 0; x < COLUMNS; x++) {
      for (let y = 0; y < rows; y++) {
        const i = (y * COLUMNS + x) * 4;
        const depth = rows - y;
        if (depth <= heights[x]) {
          const t = depth / Math.max(1, heights[x]); // 0 at the crown, 1 at the base
          data[i] = EARTH_CROWN[0] + (EARTH_BASE[0] - EARTH_CROWN[0]) * t;
          data[i + 1] = EARTH_CROWN[1] + (EARTH_BASE[1] - EARTH_CROWN[1]) * t;
          data[i + 2] = EARTH_CROWN[2] + (EARTH_BASE[2] - EARTH_CROWN[2]) * t;
          data[i + 3] = 255;
        } else {
          data[i + 3] = 0;
        }
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The night sky: a vertical gradient, then the curtains of light.
  function drawSky(ctx, size, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, 'rgb(' + SKY_TOP.join(', ') + ')');
    sky.addColorStop(1, 'rgb(' + SKY_BOTTOM.join(', ') + ')');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);

    for (const curtain of curtains) {
      const sway = Math.sin(0.12 * time + curtain.phase) * 0.04;
      const x = (curtain.u + sway) * size.width;
      const width = curtain.width * size.width;
      const band = ctx.createLinearGradient(x - width, 0, x + width, 0);
      band.addColorStop(0, 'rgba(0, 0, 0, 0)');
      band.addColorStop(0.5, curtain.colour);
      band.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = band;
      ctx.fillRect(x - width, 0, width * 2, size.height);
    }
  }

  function draw(ctx, size, dt, time) {
    drawSky(ctx, size, time);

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
