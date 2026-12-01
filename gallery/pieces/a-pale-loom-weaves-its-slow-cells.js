// A Pale Loom Weaves Its Slow Cells: a Voronoi diagram that slowly shifts, read as
// cloth on a loom. Every point belongs to its nearest seed, so each seed owns one
// cell. Each cell is a pastel thread, and a fine weave of warp and weft runs over
// all of them, so the cells read as cloth rather than stone. The seeds drift
// gently with a noise field, so the cells and their seams shift over time. The
// palette is pastel on a pale ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 3535;
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#f5e7a1'];
  const PALE = [248, 245, 238];
  const SITE_COUNT = 34;
  const SAMPLE_BUDGET = 7000; // grid samples per frame, shared across the window's shape
  const SEAM = 2.5; // a sample this close to a seam is drawn as the pale ground
  const WEAVE_PERIOD = 6; // samples per warp or weft thread, in grid cells
  const WEAVE_STRENGTH = 0.12; // how strongly the weave darkens each thread
  const DRIFT = 3; // pixels per second the seeds move
  const FIELD_SCALE = 0.0021;
  const FIELD_DRIFT = 0.015;
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

  // Seeds stored as fractions of the window, so the layout survives a resize.
  const sites = [];
  for (let i = 0; i < SITE_COUNT; i++) {
    sites.push({
      u: random.next(),
      v: random.next(),
      heading: random.range(0, Math.PI * 2),
      colour: Gallery.paletteAt(PASTELS, random.next()).match(/\d+/g).map(Number),
    });
  }

  let w = 0;
  let h = 0;
  let step = 4; // CSS pixels per sample
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  // Grid sized to a fixed sample budget whatever the window's shape.
  function setup(ctx, size) {
    const aspect = size.width / size.height;
    w = Math.max(2, Math.round(Math.sqrt(SAMPLE_BUDGET * aspect)));
    h = Math.max(2, Math.round(SAMPLE_BUDGET / w));
    step = size.width / w;
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Moves each seed slowly, steered by the noise field, bouncing off the edges.
  function moveSites(size, dt, time) {
    for (const site of sites) {
      const x = site.u * size.width;
      const y = site.v * size.height;
      const turn = field(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT);
      site.heading += (turn - 0.5) * dt * 0.7;
      site.u += (Math.cos(site.heading) * DRIFT * dt) / size.width;
      site.v += (Math.sin(site.heading) * DRIFT * dt) / size.height;
      if (site.u < 0) site.u = -site.u;
      if (site.u > 1) site.u = 2 - site.u;
      if (site.v < 0) site.v = -site.v;
      if (site.v > 1) site.v = 2 - site.v;
    }
  }

  function draw(ctx, size, dt, time) {
    moveSites(size, dt, time);

    const data = image.data;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const px = (gx + 0.5) * step;
        const py = (gy + 0.5) * step;

        let nearest = 0;
        let nearestSq = Infinity;
        let secondSq = Infinity;
        for (let i = 0; i < sites.length; i++) {
          const dx = px - sites[i].u * size.width;
          const dy = py - sites[i].v * size.height;
          const d = dx * dx + dy * dy;
          if (d < nearestSq) {
            secondSq = nearestSq;
            nearestSq = d;
            nearest = i;
          } else if (d < secondSq) {
            secondSq = d;
          }
        }

        let colour;
        if (Math.sqrt(secondSq) - Math.sqrt(nearestSq) < SEAM) {
          colour = PALE;
        } else {
          colour = sites[nearest].colour;
        }

        // The weave: warp and weft threads, one darkening across each sample
        // grid, so the cells read as cloth.
        const warp = Math.floor(gx / WEAVE_PERIOD) % 2;
        const weft = Math.floor(gy / WEAVE_PERIOD) % 2;
        const shade = warp === weft ? 1 - WEAVE_STRENGTH : 1;

        const offset = (gy * w + gx) * 4;
        data[offset] = colour[0] * shade;
        data[offset + 1] = colour[1] * shade;
        data[offset + 2] = colour[2] * shade;
        data[offset + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
