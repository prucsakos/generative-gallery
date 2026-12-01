// What the Sand Keeps of the Dropped Ink: a falling-sand cellular automaton in
// which each grain is a drop of warm ink. A grain falls straight down when it
// can, and slides diagonally when it cannot, so the grains pile up. As a grain
// leaves a cell it leaves a faint plume of its colour behind, which slowly
// disperses through the pale water, like ink dropped into still water. The
// grains that land stay as a warm earth-toned pile.
(function () {
  'use strict';

  const DEFAULT_SEED = 4242;
  const GRID_WIDTH = 170; // cells across; the height follows the window's shape
  const STEP_EVERY = 4; // frames between automaton steps, so the grains fall slowly
  const DROP_EVERY = 6; // steps between new drops of ink
  const DROP_SPREAD = 0.35; // share of the width where drops arrive, centred
  const PLUME_DECAY = 0.965; // how fast a plume of ink disperses each step
  const PLUME_STRENGTH = 0.55; // how strongly a leaving grain tints the water
  const WATER_TOP = [239, 230, 212];
  const WATER_BOTTOM = [217, 199, 164];
  const INK = [
    [140, 74, 50],
    [181, 121, 63],
    [200, 103, 74],
    [107, 90, 58],
    [224, 164, 107],
  ];
  const RESET_FRACTION = 0.92; // when the pile reaches this share of the height, the sand is cleared

  // Add ?seed=<number> to the URL for a different fall of ink.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let grain = null; // 1 where a grain sits
  let colour = null; // rgb of each grain, 3 values per cell
  let plume = null; // strength of the faint ink plume in each cell
  let plumeColour = null; // rgb of the plume, 3 values per cell
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let frame = 0;
  let steps = 0;
  let full = false; // true once the pile reaches the top; the loop then restarts the piece

  function clearSand() {
    grain.fill(0);
    plume.fill(0);
  }

  function setup(ctx, size) {
    w = GRID_WIDTH;
    h = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    grain = new Uint8Array(w * h);
    colour = new Float32Array(w * h * 3);
    plume = new Float32Array(w * h);
    plumeColour = new Float32Array(w * h * 3);
    frame = 0;
    steps = 0;
    full = false;

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Moves a grain from cell `from` to cell `to`, and leaves a plume at `from`.
  function moveGrain(from, to) {
    grain[to] = 1;
    colour[to * 3] = colour[from * 3];
    colour[to * 3 + 1] = colour[from * 3 + 1];
    colour[to * 3 + 2] = colour[from * 3 + 2];
    grain[from] = 0;
    plume[from] = Math.min(1, plume[from] + PLUME_STRENGTH);
    plumeColour[from * 3] = colour[from * 3];
    plumeColour[from * 3 + 1] = colour[from * 3 + 1];
    plumeColour[from * 3 + 2] = colour[from * 3 + 2];
  }

  // Adds a drop of ink at a random place near the top, centred across the window.
  function dropInk() {
    const span = w * DROP_SPREAD;
    const x = Math.floor(w / 2 - span / 2 + random.next() * span);
    const i = x;
    if (grain[i]) return;
    const shade = INK[Math.floor(random.next() * INK.length)];
    grain[i] = 1;
    colour[i * 3] = shade[0];
    colour[i * 3 + 1] = shade[1];
    colour[i * 3 + 2] = shade[2];
  }

  // One step: grains fall, from the bottom row up, so each moves at most once.
  // A grain that cannot fall straight down tries one diagonal, chosen at random.
  function step() {
    for (let y = h - 2; y >= 0; y--) {
      const row = y * w;
      const below = (y + 1) * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        if (!grain[i]) continue;
        const straight = below + x;
        if (!grain[straight]) {
          moveGrain(i, straight);
          continue;
        }
        const first = random.next() < 0.5 ? -1 : 1;
        const candidates = [x + first, x - first];
        for (let k = 0; k < 2; k++) {
          const cx = candidates[k];
          if (cx < 0 || cx >= w) continue;
          const diagonal = below + cx;
          if (!grain[diagonal]) {
            moveGrain(i, diagonal);
            break;
          }
        }
      }
    }

    // Plumes disperse a little each step.
    for (let i = 0; i < plume.length; i++) {
      plume[i] *= PLUME_DECAY;
    }
  }

  // Colour for a cell: water, with its plume of ink, or a grain of settled sand.
  function colourOf(i, y) {
    const t = y / h;
    const waterR = WATER_TOP[0] + (WATER_BOTTOM[0] - WATER_TOP[0]) * t;
    const waterG = WATER_TOP[1] + (WATER_BOTTOM[1] - WATER_TOP[1]) * t;
    const waterB = WATER_TOP[2] + (WATER_BOTTOM[2] - WATER_TOP[2]) * t;
    if (grain[i]) {
      return [colour[i * 3], colour[i * 3 + 1], colour[i * 3 + 2]];
    }
    const p = plume[i] * 0.6;
    return [
      waterR + (plumeColour[i * 3] - waterR) * p,
      waterG + (plumeColour[i * 3 + 1] - waterG) * p,
      waterB + (plumeColour[i * 3 + 2] - waterB) * p,
    ];
  }

  // The pile has reached the top once a grain near the top rests on another
  // grain, so the sand is cleared and the drawing starts again. A grain that is
  // still falling has nothing beneath it, so it does not count.
  function pileIsFull() {
    const limit = Math.floor(h * (1 - RESET_FRACTION));
    for (let y = 0; y < limit && y < h - 1; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (grain[i] && grain[i + w]) return true;
      }
    }
    return false;
  }

  function draw(ctx, size, dt, time) {
    if (frame % STEP_EVERY === 0) {
      if (steps % DROP_EVERY === 0) {
        dropInk();
      }
      step();
      steps++;
      if (pileIsFull()) {
        full = true;
      }
    }
    frame++;

    const data = image.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const c = colourOf(i, y);
        data[i * 4] = c[0];
        data[i * 4 + 1] = c[1];
        data[i * 4 + 2] = c[2];
        data[i * 4 + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);

    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    setup: setup,
    draw: draw,
  });
})();
