// The City Lights Learn Their Own Rhythm: a cellular automaton read as a city
// seen from above at night. Each cell is a building window, lit or dark. A dark
// window lights when three of its neighbours are lit, and a lit window stays lit
// with two or three lit neighbours, otherwise it goes dark, the familiar Life
// rule. Lights that have just come on flash warm, the one warm accent, and then
// cool into deep blue. The city stays alive for a long while, flickering in
// clusters, and re-seeds itself when it burns down. The window's shape sets the grid.
(function () {
  'use strict';

  const DEFAULT_SEED = 9494;
  const SAMPLE_BUDGET = 9000; // grid cells per frame, shared across the window's shape
  const STEP_EVERY = 12; // frames between automaton steps, so the city changes slowly
  const DEEP = [14, 34, 72];
  const BRIGHT = [70, 120, 190];
  const WARM = [236, 160, 96]; // the single warm accent: a light that has just come on
  const BACKGROUND = [4, 10, 24];
  const FRESH_STEPS = 2; // steps a new light stays warm before it cools to blue
  const RESEED_FRACTION = 0.04; // when fewer than this share of windows are lit, the city is re-seeded

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let lit = null;
  let nextLit = null;
  let age = null; // steps since each lit window came on
  let nextAge = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let frame = 0;
  let warmDistrict = null; // 1 for the windows inside the one warm district

  // Marks one disc of the city as the warm district, placed at a seeded point.
  function markWarmDistrict() {
    const cx = random.range(0.2, 0.8) * w;
    const cy = random.range(0.2, 0.8) * h;
    const radius = Math.min(w, h) * 0.12;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        warmDistrict[y * w + x] = dx * dx + dy * dy <= radius * radius ? 1 : 0;
      }
    }
  }

  // Lights the city at random: about a third of the windows start lit.
  function seedCity() {
    for (let i = 0; i < lit.length; i++) {
      lit[i] = random.next() < 0.33 ? 1 : 0;
      age[i] = lit[i] ? 0 : 255;
    }
  }

  // Grid sized to a fixed budget whatever the window's shape.
  function setup(ctx, size) {
    const aspect = size.width / size.height;
    w = Math.max(2, Math.round(Math.sqrt(SAMPLE_BUDGET * aspect)));
    h = Math.max(2, Math.round(SAMPLE_BUDGET / w));
    lit = new Uint8Array(w * h);
    nextLit = new Uint8Array(w * h);
    age = new Uint8Array(w * h);
    nextAge = new Uint8Array(w * h);
    warmDistrict = new Uint8Array(w * h);
    markWarmDistrict();
    seedCity();
    frame = 0;

    offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    offscreenCtx = offscreen.getContext('2d');
    image = offscreenCtx.createImageData(w, h);
  }

  // One step of the rule over every cell. Edges wrap, so the city has no border.
  function step() {
    let litCount = 0;
    for (let y = 0; y < h; y++) {
      const up = Gallery.wrap(y - 1, h) * w;
      const row = y * w;
      const down = Gallery.wrap(y + 1, h) * w;
      for (let x = 0; x < w; x++) {
        const left = Gallery.wrap(x - 1, w);
        const right = Gallery.wrap(x + 1, w);
        const count =
          lit[up + left] + lit[up + x] + lit[up + right] +
          lit[row + left] + lit[row + right] +
          lit[down + left] + lit[down + x] + lit[down + right];
        const i = row + x;
        const wasLit = lit[i] === 1;
        const becomes = wasLit ? count === 2 || count === 3 : count === 3;
        nextLit[i] = becomes ? 1 : 0;
        nextAge[i] = becomes ? (wasLit ? Math.min(255, age[i] + 1) : 0) : 255;
        if (becomes) litCount++;
      }
    }
    const swapLit = lit;
    lit = nextLit;
    nextLit = swapLit;
    const swapAge = age;
    age = nextAge;
    nextAge = swapAge;

    // A city that has burnt down to almost nothing is lit again.
    if (litCount / lit.length < RESEED_FRACTION) {
      seedCity();
    }
  }

  // Colour of a window: warm when it has just come on inside the one warm district,
  // then cooling to blue, or dark ground when it is out. Lights elsewhere stay blue,
  // so the warm accent is a single place in the city.
  function colourOf(i) {
    if (!lit[i]) return BACKGROUND;
    if (age[i] < FRESH_STEPS && warmDistrict[i]) return WARM;
    const t = Math.min(1, (age[i] - FRESH_STEPS) / 30);
    return [
      BRIGHT[0] + (DEEP[0] - BRIGHT[0]) * t,
      BRIGHT[1] + (DEEP[1] - BRIGHT[1]) * t,
      BRIGHT[2] + (DEEP[2] - BRIGHT[2]) * t,
    ];
  }

  function draw(ctx, size, dt, time) {
    if (frame % STEP_EVERY === 0) {
      step();
    }
    frame++;

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const c = colourOf(i);
      data[i * 4] = c[0];
      data[i * 4 + 1] = c[1];
      data[i * 4 + 2] = c[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
