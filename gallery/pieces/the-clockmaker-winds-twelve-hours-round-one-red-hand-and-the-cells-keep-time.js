// The Clockmaker Winds Twelve Hours Round One Red Hand and the Cells Keep Time: a cellular automaton, read as a clockmaker at work, in black,
// white and a single red. A cellular automaton is a grid of cells, each holding a state, that all change together by one simple rule that
// looks only at their neighbours. This one is a cyclic automaton with twelve states, the hours of a dial. A cell moves on to the next hour
// only when enough of its eight neighbours already stand at that next hour, so an hour spreads outward from where it begins and the
// hours chase one another into spirals that turn like hands. Hour zero is the red one; the others run from white, just after it, down to
// black, just before it. Nothing else is drawn: the clockwork is the whole picture.
(function () {
  'use strict';

  const DEFAULT_SEED = 1212;
  const CYCLE = 260;
  const HOURS = 12;
  const THRESHOLD = 1; // neighbours at the next hour needed to move on
  const TICKS_PER_SECOND = 7;
  const BUDGET = 52000; // cells
  const RED = [255, 30, 44];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const ticker = Gallery.createTicker(TICKS_PER_SECOND);

  let w = 0;
  let h = 0;
  let cols = 0;
  let rows = 0;
  let now = null;
  let next = null;
  let buffer = null;
  let pixels = null;
  let table = null;
  let front = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    const grid = Gallery.gridForBudget(BUDGET, size, 40);
    cols = grid.width;
    rows = grid.height;
    now = new Uint8Array(cols * rows);
    next = new Uint8Array(cols * rows);
    for (let i = 0; i < now.length; i++) now[i] = (rng.next() * HOURS) | 0;
    buffer = Gallery.createPixelBuffer(cols, rows);
    pixels = new Uint32Array(buffer.image.data.buffer);
    // One colour per hour, as a packed little-endian ABGR word: red at hour 0, then white fading to black.
    table = new Uint32Array(HOURS);
    for (let s = 0; s < HOURS; s++) {
      let r;
      let g;
      let b;
      if (s === 0) {
        r = RED[0]; g = RED[1]; b = RED[2];
      } else {
        const f = 1 - (s - 1) / (HOURS - 1);
        const v = Math.round(18 + 237 * f * f);
        r = g = b = v;
      }
      table[s] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.5)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 22, min: 8000, max: 50000, light: '255, 255, 255', lightAlpha: [0.03, 0.09], dark: '0, 0, 0', darkAlpha: [0.1, 0.22] });
    });
  }

  function step() {
    for (let y = 0; y < rows; y++) {
      const up = ((y + rows - 1) % rows) * cols;
      const mid = y * cols;
      const down = ((y + 1) % rows) * cols;
      for (let x = 0; x < cols; x++) {
        const l = (x + cols - 1) % cols;
        const r = (x + 1) % cols;
        const s = now[mid + x];
        const want = s + 1 === HOURS ? 0 : s + 1;
        let count = 0;
        if (now[up + l] === want) count++;
        if (now[up + x] === want) count++;
        if (now[up + r] === want) count++;
        if (now[mid + l] === want) count++;
        if (now[mid + r] === want) count++;
        if (now[down + l] === want) count++;
        if (now[down + x] === want) count++;
        if (now[down + r] === want) count++;
        next[mid + x] = count >= THRESHOLD ? want : s;
      }
    }
    const swap = now;
    now = next;
    next = swap;
  }

  function draw(ctx, size, dt) {
    for (let n = ticker.ticks(dt); n > 0; n--) step();
    for (let i = 0; i < now.length; i++) pixels[i] = table[now[i]];
    buffer.ctx.putImageData(buffer.image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    Gallery.drawStretched(ctx, buffer.canvas, size, false);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
