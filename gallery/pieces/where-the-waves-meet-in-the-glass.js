// Where the Waves Meet in the Glass: wave interference from several moving
// sources. Each source sends out ripples, and where ripples meet they add or
// cancel, as light does in glass. The sources drift slowly, so the crossing
// pattern shifts without settling. The height of the field is mapped to warm
// earth tones, so the troughs read as dark, cooled glass and the crests as
// hot, glowing bands.
(function () {
  'use strict';

  const DEFAULT_SEED = 4040;
  const EARTH = ['#2b1a12', '#8c4a32', '#c8674a', '#e0a46b', '#f3e0b8'];
  const SOURCE_COUNT = 4;
  const SAMPLES_ACROSS = 120; // samples across the window; the sample size follows the window
  const WAVELENGTH = 70; // pixels between crests
  const SPEED = 40; // pixels per second the ripples travel
  const DRIFT_RADIUS = 0.12; // how far each source wanders, as a fraction of the window
  const DRIFT_RATE = 0.05; // radians per second each source's path turns
  const DECAY = 1 / 420; // how quickly a ripple fades with distance
  const LUT_SIZE = 256;

  // Add ?seed=<number> to the URL for different sources.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each source travels a loop around its own centre.
  const sources = [];
  for (let i = 0; i < SOURCE_COUNT; i++) {
    sources.push({
      u: random.range(0.2, 0.8),
      v: random.range(0.2, 0.8),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.6, 1.2),
    });
  }

  // A lookup from field height to colour, built once from the earth tones.
  const lut = new Uint8ClampedArray(LUT_SIZE * 3);
  for (let i = 0; i < LUT_SIZE; i++) {
    const rgb = Gallery.paletteAt(EARTH, i / (LUT_SIZE - 1));
    const numbers = rgb.match(/\d+/g).map(Number);
    lut[i * 3] = numbers[0];
    lut[i * 3 + 1] = numbers[1];
    lut[i * 3 + 2] = numbers[2];
  }

  let gridWidth = 0;
  let gridHeight = 0;
  let step = 4; // CSS pixels per sample
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  function setup(ctx, size) {
    step = Math.max(4, Math.round(Math.max(size.width, size.height) / SAMPLES_ACROSS));
    gridWidth = Math.ceil(size.width / step);
    gridHeight = Math.ceil(size.height / step);
    const pixels = Gallery.createPixelBuffer(gridWidth, gridHeight);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Where each source is at a time, in pixels.
  function sourcesAt(size, time) {
    return sources.map(function (source) {
      const angle = source.phase + source.rate * DRIFT_RATE * time * 10;
      return {
        x: (source.u + DRIFT_RADIUS * Math.cos(angle)) * size.width,
        y: (source.v + DRIFT_RADIUS * Math.sin(angle * 0.7)) * size.height,
      };
    });
  }

  // Paints the field: each sample sums the ripples from every source, each
  // one fading with distance, and the total is mapped through the colour lut.
  function paint(size, time) {
    const origins = sourcesAt(size, time);
    const data = image.data;
    const k = (2 * Math.PI) / WAVELENGTH;
    const w = k * SPEED;

    for (let gy = 0; gy < gridHeight; gy++) {
      for (let gx = 0; gx < gridWidth; gx++) {
        const px = gx * step + step / 2;
        const py = gy * step + step / 2;

        let height = 0;
        for (const origin of origins) {
          const dx = px - origin.x;
          const dy = py - origin.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          height += Math.sin(k * distance - w * time) / (1 + distance * DECAY * distance * 0.05);
        }

        // Scale the sum into 0..1, then to a lut index.
        const unit = Math.min(1, Math.max(0, 0.5 + height / (SOURCE_COUNT * 1.2)));
        const index = Math.floor(unit * (LUT_SIZE - 1)) * 3;
        const offset = (gy * gridWidth + gx) * 4;
        data[offset] = lut[index];
        data[offset + 1] = lut[index + 1];
        data[offset + 2] = lut[index + 2];
        data[offset + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    paint(size, time);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
