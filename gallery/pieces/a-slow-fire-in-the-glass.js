// A Slow Fire in the Glass: a cyclic cellular automaton. Each cell holds one
// of several states, arranged in a cycle. A cell advances to the next state
// when enough of its neighbours already hold that state. Spirals of colour
// then travel across the grid, like heat moving through molten glass. Colour
// is blended from the neon palette, on a near-black ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 4411;
  const GRID_WIDTH = 150; // cells across; the height follows the window's shape
  const STATES = 12; // states in the cycle
  const THRESHOLD = 2; // neighbours in the next state needed to advance
  const FRAMES_PER_STEP = 6; // slow evolution: one step every few frames
  const NOISE_SCALE = 0.04; // size of the starting regions, in cells
  const OCTAVES = 2;
  const BACKGROUND = [8, 8, 12];

  // Add ?seed=<number> to the URL for a different glass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const palette = Gallery.palettes.neon;

  let w = 0;
  let h = 0;
  let state = null;
  let nextState = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let frame = 0;

  const wrap = Gallery.wrap;

  // Colour for a state: a cyclic blend through the palette, so the last state
  // flows smoothly back into the first.
  // The glow rises with the state, so most of the glass stays near black and
  // only the hottest states burn bright.
  function colourOf(s) {
    const position = (s / STATES) * palette.length;
    const index = Math.floor(position) % palette.length;
    const t = position - Math.floor(position);
    const a = hexToRgb(palette[index]);
    const b = hexToRgb(palette[(index + 1) % palette.length]);
    const glow = Math.pow(s / (STATES - 1), 2.5);
    return [
      BACKGROUND[0] + (a[0] + (b[0] - a[0]) * t - BACKGROUND[0]) * glow,
      BACKGROUND[1] + (a[1] + (b[1] - a[1]) * t - BACKGROUND[1]) * glow,
      BACKGROUND[2] + (a[2] + (b[2] - a[2]) * t - BACKGROUND[2]) * glow,
    ];
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // Each state's colour, computed once rather than for every cell each frame.
  const stateColours = [];
  for (let s = 0; s < STATES; s++) {
    stateColours.push(colourOf(s));
  }

  // Starts with a scatter of random states, the rest at zero.
  function setup(ctx, size) {
    w = GRID_WIDTH;
    h = Math.max(2, Math.round((GRID_WIDTH * size.height) / size.width));
    const count = w * h;
    state = new Uint8Array(count);
    nextState = new Uint8Array(count);

    // Starting states follow smooth layered noise, so the glass begins in
    // coherent regions and the waves travel between them.
    const noise = Gallery.createLayeredNoise(Gallery.createRandom(seed), OCTAVES);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const value = noise(x * NOISE_SCALE, y * NOISE_SCALE);
        state[y * w + x] = Math.min(STATES - 1, Math.floor(value * STATES));
      }
    }

    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    frame = 0;
  }

  // One step of the automaton. Every cell reads the previous step's states,
  // so the update is the same for every cell regardless of order.
  function step() {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const current = state[i];
        const ahead = (current + 1) % STATES;

        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = wrap(x + dx, w);
            const ny = wrap(y + dy, h);
            if (state[ny * w + nx] === ahead) count++;
          }
        }

        nextState[i] = count >= THRESHOLD ? ahead : current;
      }
    }

    const swap = state;
    state = nextState;
    nextState = swap;
  }

  function draw(ctx, size, dt, time) {
    if (frame % FRAMES_PER_STEP === 0) {
      step();
    }
    frame++;

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const colour = stateColours[state[i]];
      data[i * 4] = colour[0];
      data[i * 4 + 1] = colour[1];
      data[i * 4 + 2] = colour[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);

    // Stretched with smoothing on, so the edges between states melt softly.
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 120, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
