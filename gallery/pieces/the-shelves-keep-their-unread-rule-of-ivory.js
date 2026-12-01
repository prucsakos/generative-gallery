// The Shelves Keep Their Unread Rule of Ivory: a cellular automaton, read as a library
// of unread books, in ivory lines on deep indigo. A single row of cells follows
// Rule 110: each cell is alive or dead in the next generation depending only on
// itself and its two neighbours. Every generation is one shelf, and every live cell
// is a book standing on it, drawn as an ivory spine, while a dead cell is a gap. The
// shelves stack into a wall of books whose gaps and clusters run in slanting
// triangles, the way a rule makes order out of chance. Slowly a new shelf appears at
// the top and the wall settles down by one shelf, so the library goes on being filled,
// and the older shelves dim like books nobody has taken down.
(function () {
  'use strict';

  const DEFAULT_SEED = 1810;
  const RULE = 110; // the rule: bit n of this number is the new state for neighbourhood n
  const SHELVES = 12; // shelves in the window
  const BOOK_WIDTH = 7; // target width of a cell, in pixels
  const PERIOD = 3.5; // seconds between one generation and the next
  const INDIGO_TOP = '#171248';
  const INDIGO_BOTTOM = '#0a0732';
  const IVORY = [244, 236, 214];
  const SPINE_ALPHA_NEW = 0.92; // brightness of the newest shelf
  const SPINE_ALPHA_OLD = 0.5; // brightness of the oldest shelf

  // Add ?seed=<number> to the URL for a different first shelf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let cols = 0;
  let shelfHeight = 1;
  let rows = []; // rows[0] is the newest shelf: Uint8Array of cells
  let heights = []; // for each shelf, the height of each book, as a share of the shelf
  let generation = 0; // generations made so far
  let rng = null;

  function newHeights() {
    const row = new Float32Array(cols);
    for (let c = 0; c < cols; c++) row[c] = rng.range(0.6, 0.9);
    return row;
  }

  // The next generation from the one above it, with the edges wrapping.
  function nextRow(prev) {
    const row = new Uint8Array(cols);
    for (let c = 0; c < cols; c++) {
      const left = prev[(c + cols - 1) % cols];
      const mid = prev[c];
      const right = prev[(c + 1) % cols];
      row[c] = (RULE >> (left * 4 + mid * 2 + right)) & 1;
    }
    return row;
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    cols = Math.max(24, Math.round(size.width / BOOK_WIDTH));
    shelfHeight = size.height / SHELVES;

    // The first shelf is chance; every shelf after it follows the rule. The shelves
    // are made oldest first, so the window starts full.
    const total = SHELVES + 2;
    let row = new Uint8Array(cols);
    for (let c = 0; c < cols; c++) row[c] = rng.next() < 0.5 ? 1 : 0;
    rows = [row];
    heights = [newHeights()];
    for (let i = 1; i < total; i++) {
      row = nextRow(row);
      rows.unshift(row);
      heights.unshift(newHeights());
    }
    generation = 0;
  }

  // Adds one shelf at the top and drops the oldest.
  function advance() {
    rows.unshift(nextRow(rows[0]));
    heights.unshift(newHeights());
    rows.pop();
    heights.pop();
    generation++;
  }

  function ivory(alpha) {
    return 'rgba(' + IVORY[0] + ', ' + IVORY[1] + ', ' + IVORY[2] + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, INDIGO_TOP, INDIGO_BOTTOM);

    while (generation < Math.floor(time / PERIOD)) advance();
    // How far through the current generation: the wall slides down by this much.
    const slide = (time / PERIOD - Math.floor(time / PERIOD)) * shelfHeight;
    const cell = size.width / cols;
    const spine = Math.max(1.4, cell * 0.62);

    for (let k = 0; k < rows.length; k++) {
      const base = (k - 1) * shelfHeight + slide; // top of this shelf; the newest starts above the window
      const floor = base + shelfHeight; // the board the books stand on
      if (floor < 0 || base > size.height) continue;
      const age = k / (rows.length - 1);
      const alpha = SPINE_ALPHA_NEW + (SPINE_ALPHA_OLD - SPINE_ALPHA_NEW) * age;

      const row = rows[k];
      const tall = heights[k];
      ctx.fillStyle = ivory(alpha);
      ctx.beginPath();
      for (let c = 0; c < cols; c++) {
        if (!row[c]) continue;
        const bookHeight = shelfHeight * tall[c];
        ctx.rect(c * cell + (cell - spine) / 2, floor - 2 - bookHeight, spine, bookHeight);
      }
      ctx.fill();

      // A thin indigo band across each spine, so the strokes read as books.
      ctx.fillStyle = 'rgba(16, 12, 58, ' + (0.55 * alpha) + ')';
      ctx.beginPath();
      for (let c = 0; c < cols; c++) {
        if (!row[c]) continue;
        const bookHeight = shelfHeight * tall[c];
        ctx.rect(c * cell + (cell - spine) / 2, floor - 2 - bookHeight * 0.78, spine, 1.5);
      }
      ctx.fill();

      // The shelf board.
      ctx.strokeStyle = ivory(0.55 * alpha);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, floor);
      ctx.lineTo(size.width, floor);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
