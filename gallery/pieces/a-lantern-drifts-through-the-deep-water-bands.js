// A Lantern Drifts Through the Deep Water Bands: wave interference from several
// moving sources, read as the deep ocean, in deep blues with one warm accent. Five
// sources send out ripples, and where ripples meet they add or cancel, which draws
// soft bands of blue light and shadow. The sources drift slowly on paths of their
// own, so the bands slide, fold and pass through one another. The picture darkens
// toward the bottom, as the water does with depth. One source is warm: an amber
// lantern that drifts through the dark, throwing its glow over the blue.
(function () {
  'use strict';

  const DEFAULT_SEED = 8208;
  const SAMPLE_BUDGET = 6500; // grid samples per frame, shared across the window's shape
  const SOURCE_COUNT = 5;
  const WARM_SOURCE = 0; // the lantern: the one warm source
  const WAVELENGTH = 0.09; // of the shorter side
  const SPEED = 0.32; // how fast the ripples travel, in wavelengths per second
  const DRIFT_SPEED = 0.045; // radians per second each source travels its path
  const DRIFT_REACH = 0.34; // how far a source wanders, as a fraction of each side
  const EDGE = 2.4; // how sharply the bands are drawn: higher is harder
  const DEPTH_DARKEN = 0.62; // how much the picture darkens from the top to the bottom
  const GLOW_RADIUS = 0.2; // the lantern's glow, as a fraction of the shorter side
  const GLOW_STRENGTH = 0.8; // how strongly the lantern tints the water
  const BLUES = ['#040a1c', '#0a1d42', '#123a73', '#2a6aa8', '#7fb6e0'];
  const WARM = [255, 178, 100];

  // Add ?seed=<number> to the URL for a different current.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const sources = [];
  for (let i = 0; i < SOURCE_COUNT; i++) {
    sources.push({
      u: random.range(0.25, 0.75),
      v: random.range(0.3, 0.7),
      swingU: random.range(0.5, 1.0) * DRIFT_REACH,
      swingV: random.range(0.5, 1.0) * DRIFT_REACH,
      fu: random.range(0.6, 1.3),
      fv: random.range(0.6, 1.3),
      phase: random.range(0, Math.PI * 2),
    });
  }

  let w = 0;
  let h = 0;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null; // colour for each strength of the sum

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
      lut.push(Gallery.paletteAt(BLUES, i / 255).match(/\d+/g).map(Number));
    }
  }

  // Where a source is at a time, in pixels.
  function sourceAt(s, size, time) {
    const a = s.phase + DRIFT_SPEED * time;
    return {
      x: (s.u + s.swingU * 0.5 * Math.sin(a * s.fu)) * size.width,
      y: (s.v + s.swingV * 0.5 * Math.cos(a * s.fv)) * size.height,
    };
  }

  function draw(ctx, size, dt, time) {
    const short = Math.min(size.width, size.height);
    const k = (2 * Math.PI) / (WAVELENGTH * short);
    const phaseNow = SPEED * 2 * Math.PI * time;
    const glowR = GLOW_RADIUS * short;
    const positions = sources.map(function (s) {
      return sourceAt(s, size, time);
    });
    const lantern = positions[WARM_SOURCE];

    const data = image.data;
    for (let gy = 0; gy < h; gy++) {
      const py = ((gy + 0.5) / h) * size.height;
      // The water darkens toward the bottom.
      const depth = 1 - DEPTH_DARKEN * (gy / h);
      for (let gx = 0; gx < w; gx++) {
        const px = ((gx + 0.5) / w) * size.width;

        // Sum the ripples of every source, then squash the sum into 0..1.
        let total = 0;
        for (let s = 0; s < positions.length; s++) {
          const dx = px - positions[s].x;
          const dy = py - positions[s].y;
          const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          total += Math.cos(k * dist - phaseNow) / Math.sqrt(dist / short + 0.08);
        }
        const strength = 0.5 + 0.5 * Math.tanh((total / SOURCE_COUNT) * EDGE * 2.4);
        const c = lut[Math.floor(strength * 255)];

        // The lantern's glow: the water near it is tinted amber, most on the bright bands.
        const lx = px - lantern.x;
        const ly = py - lantern.y;
        const glow = Math.exp(-(lx * lx + ly * ly) / (glowR * glowR)) * GLOW_STRENGTH * (0.45 + 0.55 * strength);

        const i = (gy * w + gx) * 4;
        data[i] = (c[0] + (WARM[0] - c[0]) * glow) * depth;
        data[i + 1] = (c[1] + (WARM[1] - c[1]) * glow) * depth;
        data[i + 2] = (c[2] + (WARM[2] - c[2]) * glow) * depth;
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);

    // The lantern itself: a small warm point at the heart of its glow.
    ctx.fillStyle = 'rgb(' + WARM[0] + ', ' + WARM[1] + ', ' + WARM[2] + ')';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
