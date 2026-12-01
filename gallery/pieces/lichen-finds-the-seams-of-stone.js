// Lichen Finds the Seams of Stone: a Voronoi diagram of stones, slowly
// shifting. Every point belongs to the nearest of a set of seed points, so
// each seed owns a stone. The stones are near-black, and lichen grows along
// the seams between them in neon, brightest where a slow noise field runs
// high. The seeds drift with that same field, so the seams move over time.
(function () {
  'use strict';

  const DEFAULT_SEED = 6789;
  const BACKGROUND = [5, 6, 6];
  const NEON = Gallery.palettes.neon;
  const SITE_COUNT = 36;
  const SAMPLES_ACROSS = 120; // samples across the window; the sample size follows the window
  const SEAM = 3; // a sample this close to a seam is drawn as lichen
  const DRIFT = 5; // pixels per second the seeds move
  const FIELD_SCALE = 0.0022; // size of the lichen patches
  const FIELD_DRIFT = 0.02; // how fast the field changes, per second
  const OCTAVES = 3;

  // Add ?seed=<number> to the URL for a different arrangement of stone.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

  // Sites are stored as fractions of the window, so they keep their layout
  // on resize.
  const sites = [];
  for (let i = 0; i < SITE_COUNT; i++) {
    sites.push({ u: random.next(), v: random.next(), heading: random.range(0, Math.PI * 2) });
  }

  let gridWidth = 0;
  let gridHeight = 0;
  let step = 4; // CSS pixels per sample
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  // The neon colours for the seams, computed once: 256 steps across the palette.
  const SEAM_LUT_SIZE = 256;
  const seamLut = [];
  for (let i = 0; i < SEAM_LUT_SIZE; i++) {
    const numbers = Gallery.paletteAt(NEON, i / (SEAM_LUT_SIZE - 1)).match(/\d+/g).map(Number);
    seamLut.push(numbers);
  }

  function setup(ctx, size) {
    step = Math.max(4, Math.round(Math.max(size.width, size.height) / SAMPLES_ACROSS));
    gridWidth = Math.ceil(size.width / step);
    gridHeight = Math.ceil(size.height / step);
    const pixels = Gallery.createPixelBuffer(gridWidth, gridHeight);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Moves each seed slowly, steered by the same field that paints the lichen.
  // Seeds that reach an edge bounce back, so every stone stays in view.
  function moveSites(size, dt, time) {
    for (const site of sites) {
      const x = site.u * size.width;
      const y = site.v * size.height;
      const turn = field(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT);
      site.heading += (turn - 0.5) * dt * 0.8;
      site.u += (Math.cos(site.heading) * DRIFT * dt) / size.width;
      site.v += (Math.sin(site.heading) * DRIFT * dt) / size.height;
      if (site.u < 0) site.u = -site.u;
      if (site.u > 1) site.u = 2 - site.u;
      if (site.v < 0) site.v = -site.v;
      if (site.v > 1) site.v = 2 - site.v;
    }
  }

  // Lichen strength at a point: the noise field, sharpened so only its high
  // ridges show as lichen.
  function lichenAt(x, y, time) {
    const value = field(x * FIELD_SCALE + 3.7, y * FIELD_SCALE - time * FIELD_DRIFT);
    return Math.min(1, Math.max(0, (value - 0.4) * 3));
  }

  // Paints every grid sample: the stone, or lichen where it lies on a seam.
  function paint(size, time) {
    const data = image.data;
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

        const onSeam = Math.sqrt(secondSq) - Math.sqrt(nearestSq) < SEAM;
        const lichen = lichenAt(px, py, time);
        let colour = [BACKGROUND[0], BACKGROUND[1], BACKGROUND[2]];

        if (onSeam) {
          // Every seam carries a faint glow; patches of lichen burn brighter.
          const fraction = Math.min(1, lichen * 0.8 + nearest / SITE_COUNT * 0.2);
          const hue = seamLut[Math.round(fraction * (SEAM_LUT_SIZE - 1))];
          const strength = Math.min(1, 0.3 + 0.7 * lichen);
          colour = [hue[0] * strength, hue[1] * strength, hue[2] * strength];
        } else {
          // The stone itself: a faint grey lift where a patch is growing.
          const grey = BACKGROUND[0] + 14 * lichen * 0.3;
          colour = [grey, grey + 2, grey + 1];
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
