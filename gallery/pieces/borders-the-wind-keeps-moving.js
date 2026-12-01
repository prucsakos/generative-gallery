// Borders the Wind Keeps Moving: a Voronoi diagram. Every point of the
// picture belongs to the nearest of a set of seed points, so each seed owns
// a cell. The seeds drift with a slow wind, and the cell borders slide over
// the sand. Only one cell is red.
(function () {
  'use strict';

  const DEFAULT_SEED = 1953;
  const SITE_COUNT = 42;
  const SAMPLES_ACROSS = 180; // samples across the window; the sample size follows the window
  const EDGE = 2.5; // a sample this close to a border is drawn as border
  const SPEED = 7; // pixels per second
  const WIND_FROM = 0.1 * Math.PI; // mean direction, slightly downward
  const WIND_SPREAD = 0.8 * Math.PI; // how far the direction can swing
  const GUST_SCALE = 0.0015;
  const GUST_DRIFT = 0.02;

  const BLACK = [12, 12, 12];
  const WHITE = [244, 242, 238];
  const RED = [215, 38, 30];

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
      sites.push({ u: 0.5, v: 0.5, color: RED });
    } else {
      const color = random.next() < 0.5 ? WHITE : BLACK;
      sites.push({ u: random.next(), v: random.next(), color: color });
    }
  }

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let gridWidth = 0;
  let gridHeight = 0;
  let step = 3; // CSS pixels per sample

  // Border samples take the opposite of their cell's colour, so a border
  // reads clearly on both black and white cells.
  function borderColor(color) {
    return color === WHITE ? BLACK : WHITE;
  }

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

  // Colours every sample of the low-resolution grid by its nearest site.
  // Tracks the nearest and second-nearest distances, so a sample close to
  // a cell border can be detected.
  function paint(size) {
    const data = image.data;
    for (let gy = 0; gy < gridHeight; gy++) {
      for (let gx = 0; gx < gridWidth; gx++) {
        const px = gx * step + step / 2;
        const py = gy * step + step / 2;

        let nearest = -1;
        let nearestSq = Infinity;
        let secondSq = Infinity;
        for (let i = 0; i < sites.length; i++) {
          const dx = px - sites[i].u * size.width;
          const dy = py - sites[i].v * size.height;
          const distSq = dx * dx + dy * dy;
          if (distSq < nearestSq) {
            secondSq = nearestSq;
            nearestSq = distSq;
            nearest = i;
          } else if (distSq < secondSq) {
            secondSq = distSq;
          }
        }

        const owner = sites[nearest].color;
        const onBorder = Math.sqrt(secondSq) - Math.sqrt(nearestSq) < EDGE;
        const color = onBorder ? borderColor(owner) : owner;

        const offset = (gy * gridWidth + gx) * 4;
        data[offset] = color[0];
        data[offset + 1] = color[1];
        data[offset + 2] = color[2];
        data[offset + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The grid is drawn to a small offscreen canvas, then stretched over the
  // window. Stretching without smoothing keeps the edges hard.
  function setup(ctx, size) {
    step = Math.max(3, Math.round(Math.max(size.width, size.height) / SAMPLES_ACROSS));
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
    Gallery.drawStretched(ctx, offscreen, size, false);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
