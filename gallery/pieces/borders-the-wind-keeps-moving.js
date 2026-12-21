// Borders the Wind Keeps Moving: a Voronoi diagram. Every point of the
// picture belongs to the nearest of a set of seed points, so each seed owns
// a cell. The seeds drift with a slow wind, and the cell borders slide over
// the sand. Only one cell is red. Each cell is lit softly from its own seed,
// like a piece of cut paper with a gentle dome, and the borders are drawn as
// smooth fine lines, so the cells read as paper laid edge to edge.
(function () {
  'use strict';

  const DEFAULT_SEED = 1953;
  const SITE_COUNT = 42;
  const SAMPLES_ACROSS = 460; // samples across the window; the sample size follows the window
  const EDGE = 2.2; // half the width, in pixels, of a border
  const SPEED = 7; // pixels per second
  const WIND_FROM = 0.1 * Math.PI; // mean direction, slightly downward
  const WIND_SPREAD = 0.8 * Math.PI; // how far the direction can swing
  const GUST_SCALE = 0.0015;
  const GUST_DRIFT = 0.02;
  const DOME = 0.13; // cell size, as a share of the shorter side, over which its light falls off

  const BLACK = [14, 14, 15];
  const WHITE = [246, 243, 236];
  const RED = [216, 36, 30];
  const SAND = [172, 160, 138]; // every border is one warm sand tone, so both sides of a line match

  // Add ?seed=<number> to the URL for a different arrangement.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createNoise(random);

  // Sites are stored as fractions of the window, so they keep their layout
  // when the window is resized. Site 0 is the single red cell, starting at
  // the centre so it is seen before the wind carries it away.
  const sites = [];
  for (let i = 0; i < SITE_COUNT; i++) {
    if (i === 0) {
      sites.push({ u: 0.5, v: 0.5, kind: 2 });
    } else {
      sites.push({ u: random.next(), v: random.next(), kind: random.next() < 0.5 ? 0 : 1 });
    }
  }

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let gridWidth = 0;
  let gridHeight = 0;
  let step = 2; // CSS pixels per sample
  let sx = new Float32Array(SITE_COUNT);
  let sy = new Float32Array(SITE_COUNT);

  // Moves each site with the wind. Sites that reach an edge bounce back,
  // so no cell leaves the picture.
  function moveSites(size, dt, time) {
    for (const site of sites) {
      const x = site.u * size.width;
      const y = site.v * size.height;
      const gust = noise(x * GUST_SCALE, y * GUST_SCALE + time * GUST_DRIFT);
      const angle = WIND_FROM + (gust - 0.5) * WIND_SPREAD;

      site.u += (Math.cos(angle) * SPEED * dt) / size.width;
      site.v += (Math.sin(angle) * SPEED * dt) / size.height;

      if (site.u < 0) site.u = -site.u;
      if (site.u > 1) site.u = 2 - site.u;
      if (site.v < 0) site.v = -site.v;
      if (site.v > 1) site.v = 2 - site.v;
    }
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  // Colours every sample of the low-resolution grid by its nearest site.
  // Tracks the nearest and second-nearest distances: the gap between them
  // sets how near a sample is to a border, and a border is drawn as a smooth
  // line, not a hard step, in the opposite tone of its cell.
  function paint(size) {
    const data = image.data;
    const n = sites.length;
    for (let i = 0; i < n; i++) {
      sx[i] = sites[i].u * size.width;
      sy[i] = sites[i].v * size.height;
    }
    const dome = DOME * Math.min(size.width, size.height);
    for (let gy = 0; gy < gridHeight; gy++) {
      const py = gy * step + step / 2;
      for (let gx = 0; gx < gridWidth; gx++) {
        const px = gx * step + step / 2;

        let nearest = 0;
        let nearestSq = Infinity;
        let secondSq = Infinity;
        for (let i = 0; i < n; i++) {
          const dx = px - sx[i];
          const dy = py - sy[i];
          const distSq = dx * dx + dy * dy;
          if (distSq < nearestSq) {
            secondSq = nearestSq;
            nearestSq = distSq;
            nearest = i;
          } else if (distSq < secondSq) {
            secondSq = distSq;
          }
        }

        const kind = sites[nearest].kind;
        const near = Math.sqrt(nearestSq);
        const far = Math.sqrt(secondSq);
        // Light falls off from the seed toward the cell's rim: a soft dome.
        const lit = 1 - clamp01(near / dome);
        let r;
        let g;
        let b;
        let br;
        let bg;
        let bb;
        if (kind === 0) {
          // A white cell: warm paper, a touch darker toward its rim.
          const k = 0.86 + 0.14 * lit;
          r = WHITE[0] * k;
          g = WHITE[1] * k;
          b = WHITE[2] * k;
          br = SAND[0];
          bg = SAND[1];
          bb = SAND[2];
        } else if (kind === 1) {
          // A black cell: ink, a little lighter at its heart.
          r = BLACK[0] + 20 * lit;
          g = BLACK[1] + 20 * lit;
          b = BLACK[2] + 22 * lit;
          br = SAND[0];
          bg = SAND[1];
          bb = SAND[2];
        } else {
          // The red cell: deep at its rim, vivid at its heart.
          const k = 0.78 + 0.3 * lit;
          r = RED[0] * k;
          g = RED[1] * k;
          b = RED[2] * k;
          br = SAND[0];
          bg = SAND[1];
          bb = SAND[2];
        }

        // Border coverage: 1 on the line, falling smoothly to 0 over a pixel or so either side.
        // The fade is as wide as a sample, so the line is smooth and does not alias against the grid.
        const dist = (far - near) * 0.5; // about the distance to the border
        const half = step * 0.6;
        const t = 1 - clamp01((dist - (EDGE - half)) / (2 * half));
        const cover = t * t * (3 - 2 * t);
        const offset = (gy * gridWidth + gx) * 4;
        data[offset] = r + (br - r) * cover;
        data[offset + 1] = g + (bg - g) * cover;
        data[offset + 2] = b + (bb - b) * cover;
        data[offset + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The grid is drawn to a small offscreen canvas, then stretched over the
  // window with smoothing, so the borders stay fine and clean.
  function setup(ctx, size) {
    step = Math.max(2, Math.ceil(Math.max(size.width, size.height) / SAMPLES_ACROSS));
    gridWidth = Math.ceil(size.width / step);
    gridHeight = Math.ceil(size.height / step);
    const pixels = Gallery.createPixelBuffer(gridWidth, gridHeight);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  function draw(ctx, size, dt, time) {
    moveSites(size, dt, time);
    paint(size);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
