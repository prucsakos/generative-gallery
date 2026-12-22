// The Wind Lays Pastel Dunes in Long Slow Ridges and Combs Each Crest Into a Line: marching squares over a noise field, read as desert dunes in
// the wind, in pastel colours on a pale background. A noise field is a smooth, random-looking height across the window. Marching squares is the
// way to draw its contour lines: the window is cut into small squares, and in each one a short line is drawn where the height crosses a chosen
// level, so the lines join into the outlines of the hills. The height here is built like a dune field: long ridges with a gentle windward slope
// and a short steep face, their heights varied by noise and their paths bent by a second noise, all sliding slowly with the wind. Where the
// slope is steep the contour lines crowd together, which is how a map shows a slip face. Soft bands of pastel colour sit under the lines.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6262;
  const CYCLE = 300;
  const LEVELS = 17;
  const LOW = 0.08;
  const HIGH = 0.92;
  const SPEED = 0.012; // how far the field slides each second, in noise units
  const BANDS = 9;
  const PASTELS = [[246, 239, 230], [244, 226, 210], [242, 208, 196], [238, 195, 200], [222, 196, 220], [200, 204, 232], [188, 218, 228], [200, 230, 220], [238, 236, 214]];
  const INK = '112, 86, 108';

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let cell = 8;
  let corners = null;
  let noise = null;
  let warp = null;
  let buffer = null;
  let pixels = null;
  let table = null;
  let front = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    noise = Gallery.createLayeredNoise(rng, 3);
    warp = Gallery.createLayeredNoise(rng, 2);
    cell = Gallery.clamp(Math.sqrt((w * h) / 6500), 7, 16);
    cols = Math.ceil(w / cell);
    rows = Math.ceil(h / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    buffer = Gallery.createPixelBuffer(cols, rows);
    pixels = new Uint32Array(buffer.image.data.buffer);
    table = new Uint32Array(BANDS);
    for (let i = 0; i < BANDS; i++) {
      const c = PASTELS[i];
      table[i] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    }
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(90, 70, 90, 0)', 'rgba(90, 70, 90, 0.16)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 20, min: 8000, max: 60000, light: '255, 255, 255', lightAlpha: [0.08, 0.2], dark: '70, 50, 70', darkAlpha: [0.04, 0.11] });
    });
  }

  function fillField(t) {
    const slide = t * SPEED;
    let k = 0;
    for (let j = 0; j <= rows; j++) {
      const y = j * cell;
      for (let i = 0; i <= cols; i++) {
        const x = i * cell;
        const u = x * 0.0018 - slide;
        const v = y * 0.0036;
        const bend = (warp(u * 1.1 + 3, v * 0.5 - slide * 0.3) - 0.5) * 1.5;
        // Ridge coordinate: runs across the wind, tilted a little, bent by the second field, sliding east.
        const q = y * 0.0042 - x * 0.0011 + bend * 0.9 - slide * 3;
        const f = q - Math.floor(q);
        // A dune profile: a long gentle rise, then a short steep fall.
        const prof = f < 0.82 ? Math.pow(f / 0.82, 1.45) : 1 - (f - 0.82) / 0.18;
        const height = 0.55 + 0.9 * noise(u * 0.9 + bend * 0.2, v);
        corners[k++] = Math.min(1, prof * height * 0.85 + 0.06);
      }
    }
  }

  function draw(ctx, size, dt, time) {
    fillField(time);
    // The pastel bands, one colour per slice of height, seen through the lines.
    let p = 0;
    const stride = cols + 1;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const v = 0.25 * (corners[j * stride + i] + corners[j * stride + i + 1] + corners[(j + 1) * stride + i] + corners[(j + 1) * stride + i + 1]);
        pixels[p++] = table[Math.min(BANDS - 1, (v * BANDS) | 0)];
      }
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let l = 0; l < LEVELS; l++) {
      const f = l / (LEVELS - 1);
      const level = LOW + (HIGH - LOW) * f;
      const major = l % 4 === 0;
      ctx.strokeStyle = 'rgba(' + INK + ',' + (major ? 0.7 : 0.38) + ')';
      ctx.lineWidth = (major ? 1.5 : 0.8) * unit;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
