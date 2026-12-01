// The Blue Stones Keep One Warm Lichen: a Voronoi diagram that slowly shifts.
// Every point belongs to its nearest seed, so each seed owns one stone. The
// stones are deep blues, each a slightly different shade, with dark seams
// between them. One stone at a time carries the warm accent, a patch of lichen
// that drifts slowly across the stones and then moves on to the next. The seeds
// move gently with a noise field, so the seams shift over time.
(function () {
  'use strict';

  const DEFAULT_SEED = 7171;
  const SITE_COUNT = 30;
  const BLUES = [
    [18, 42, 74],
    [22, 52, 88],
    [14, 36, 66],
    [26, 60, 98],
    [16, 46, 80],
    [20, 48, 84],
  ];
  const SEAM_COLOUR = [6, 14, 30];
  const SEAM = 3; // a sample this close to a seam is drawn dark
  const WARM = [224, 164, 107]; // the single warm accent
  const SAMPLES_ACROSS = 150; // samples across the longer side; the grid follows the window
  const DRIFT = 4; // pixels per second the seeds move
  const FIELD_SCALE = 0.0019;
  const FIELD_DRIFT = 0.015; // how fast the field changes, per second
  const SPOT_PERIOD = 45; // seconds for the warm lichen spot to pass to the next stone
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different arrangement of stone.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

  // Seeds are stored as fractions of the window, so the layout survives a resize.
  const sites = [];
  for (let i = 0; i < SITE_COUNT; i++) {
    sites.push({ u: random.next(), v: random.next(), heading: random.range(0, Math.PI * 2), shade: i % BLUES.length });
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

  // Moves each seed slowly, steered by the noise field. Seeds that reach an
  // edge bounce back, so every stone stays in view.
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

  // The warm spot moves through the stones, one stone per period. It is the
  // stone nearest to a point that wanders across the window.
  function spotAt(size, time) {
    const phase = time / SPOT_PERIOD;
    return {
      x: (0.5 + 0.35 * Math.sin(phase * 0.9)) * size.width,
      y: (0.5 + 0.3 * Math.cos(phase * 0.6)) * size.height,
    };
  }

  // Paints every grid sample: the stone's blue, a dark seam, or the warm accent.
  function paint(size, time) {
    const data = image.data;
    const spot = spotAt(size, time);
    let warmSite = -1;
    let warmDist = Infinity;
    for (let i = 0; i < sites.length; i++) {
      const dx = spot.x - sites[i].u * size.width;
      const dy = spot.y - sites[i].v * size.height;
      const d = dx * dx + dy * dy;
      if (d < warmDist) {
        warmDist = d;
        warmSite = i;
      }
    }

    for (let gy = 0; gy < gridHeight; gy++) {
      for (let gx = 0; gx < gridWidth; gx++) {
        const px = gx * step + step / 2;
        const py = gy * step + step / 2;

        let nearest = 0;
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

        let colour;
        if (Math.sqrt(secondSq) - Math.sqrt(nearestSq) < SEAM) {
          colour = SEAM_COLOUR;
        } else if (nearest === warmSite) {
          colour = WARM;
        } else {
          colour = BLUES[sites[nearest].shade];
        }

        const offset = (gy * gridWidth + gx) * 4;
        data[offset] = colour[0];
        data[offset + 1] = colour[1];
        data[offset + 2] = colour[2];
        data[offset + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    moveSites(size, dt, time);
    paint(size, time);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
