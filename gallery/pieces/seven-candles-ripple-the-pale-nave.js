// Seven Candles Ripple the Pale Nave: wave interference from several moving
// sources, read as a cathedral lit by candles, in pastel on a pale ground. Each of
// seven candles along the floor sends out ripples. Where ripples meet they add or
// cancel, which draws bands of colour that arch up from the candles like the ribs
// of a vault. The candles sway slowly from side to side, so the bands slide and
// fold. The strength of the sum is shaded through soft pastels over pale stone.
(function () {
  'use strict';

  const DEFAULT_SEED = 1177;
  const SAMPLE_BUDGET = 4800; // grid samples per frame, shared across the window's shape
  const SOURCE_COUNT = 7;
  const WAVELENGTH = 0.085; // of the shorter side
  const SPEED = 0.45; // how fast the ripples travel, in wavelengths per second
  const SWAY = 0.035; // how far a candle sways sideways, as a fraction of the width
  const SWAY_SPEED = 0.18; // radians per second a candle sways
  const FLOOR = 0.93; // where the candles stand, as a fraction of the height
  const EDGE = 1.7; // how sharply the bands are drawn: higher is harder
  const PALE = [247, 242, 233];
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#f5e7a1', '#bfe3d0', '#b9d4f0', '#d6c4ec'];
  const WASH = 0.55; // how much pale ground is mixed into the colour, so the pastels stay soft
  const FLAME = '#f0a98c';

  // Add ?seed=<number> to the URL for a different arrangement of candles.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const candles = [];
  for (let i = 0; i < SOURCE_COUNT; i++) {
    candles.push({
      u: (i + 0.5) / SOURCE_COUNT,
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.7, 1.3),
    });
  }

  let w = 0;
  let h = 0;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null; // the colour for each strength of the sum

  // Grid sized to a fixed sample budget whatever the window's shape.
  function setup(ctx, size) {
    const aspect = size.width / size.height;
    w = Math.max(2, Math.round(Math.sqrt(SAMPLE_BUDGET * aspect)));
    h = Math.max(2, Math.round(SAMPLE_BUDGET / w));
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    lut = [];
    for (let i = 0; i <= 255; i++) {
      const c = Gallery.paletteAt(PASTELS, i / 255).match(/\d+/g).map(Number);
      lut.push([
        c[0] + (PALE[0] - c[0]) * WASH,
        c[1] + (PALE[1] - c[1]) * WASH,
        c[2] + (PALE[2] - c[2]) * WASH,
      ]);
    }
  }

  function draw(ctx, size, dt, time) {
    const short = Math.min(size.width, size.height);
    const k = (2 * Math.PI) / (WAVELENGTH * short);
    const phaseNow = SPEED * 2 * Math.PI * time;

    // Where each candle stands now: it sways slowly from side to side.
    const positions = candles.map(function (c) {
      return {
        x: (c.u + SWAY * Math.sin(time * SWAY_SPEED * c.rate + c.phase)) * size.width,
        y: size.height * FLOOR,
      };
    });

    const data = image.data;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const px = ((gx + 0.5) / w) * size.width;
        const py = ((gy + 0.5) / h) * size.height;

        // Sum the ripples of every candle, then squash the sum into 0..1.
        let total = 0;
        for (let s = 0; s < positions.length; s++) {
          const dx = px - positions[s].x;
          const dy = py - positions[s].y;
          const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          total += Math.cos(k * dist - phaseNow) / Math.sqrt(dist / short + 0.08);
        }
        const strength = 0.5 + 0.5 * Math.tanh((total / SOURCE_COUNT) * EDGE * 2.2);
        const c = lut[Math.floor(strength * 255)];
        const i = (gy * w + gx) * 4;
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);

    // The flames: a small warm pastel drop on each candle.
    ctx.fillStyle = FLAME;
    for (let s = 0; s < positions.length; s++) {
      const flicker = 0.8 + 0.2 * Math.sin(time * 1.7 + candles[s].phase * 3);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(positions[s].x, positions[s].y - 6, 3, 7 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
