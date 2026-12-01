// Unopened Volumes Drift Along the Quiet Shelves: boids, a flocking simulation,
// where each bird is a small book spine. Each spine steers by three local
// rules: keep apart from close neighbours, match the average heading of nearby
// spines, and drift toward their average position. The spines turn to face
// where they travel, and they wrap at the window's edges. The palette is soft
// pastel on a pale ground, with faint shelf rules behind them.
(function () {
  'use strict';

  const DEFAULT_SEED = 5656;
  const PAPER_TOP = '#f7f3ec';
  const PAPER_BOTTOM = '#ece5d8';
  const SHELF = 'rgba(120, 108, 92, 0.13)';
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#f5e7a1'];
  const SPINE_LENGTH = 9; // pixels, the long side of each spine
  const SPINE_WIDTH = 4; // pixels, the short side
  const SHELF_COUNT = 9;
  const BOOK_COUNT_MIN = 60;
  const BOOK_COUNT_MAX = 130;
  const BOOKS_PER_AREA = 7000; // pixels of window per book, before the count is clamped

  const MIN_SPEED = 6; // pixels per second, kept low so the shelves stay quiet
  const MAX_SPEED = 13;
  const RULES = {
    neighbourRange: 120, // pixels within which spines notice each other
    separationRange: 22, // pixels within which spines push apart
    align: 0.9, // how quickly a spine matches its neighbours' heading
    cohere: 0.12, // pull toward the neighbours' centre
    separate: 26, // push strength, in pixels per second squared
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };

  // Add ?seed=<number> to the URL for a different arrangement of books.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let books = [];

  // Places the books at random. The count grows with the window's area, within a
  // fixed range, and the seed is recreated here so each size starts the same.
  function setup(ctx, size) {
    const count = Math.min(
      BOOK_COUNT_MAX,
      Math.max(BOOK_COUNT_MIN, Math.round((size.width * size.height) / BOOKS_PER_AREA))
    );
    books = Gallery.createBoids(Gallery.createRandom(seed), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function (rng) {
        return rng.pick(PASTELS);
      },
    });
  }

  // Faint horizontal shelf rules, evenly spaced, drawn behind the books.
  function drawShelves(ctx, size) {
    ctx.strokeStyle = SHELF;
    ctx.lineWidth = 1;
    for (let i = 1; i <= SHELF_COUNT; i++) {
      const y = Math.round((i / (SHELF_COUNT + 1)) * size.height) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size.width, y);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, PAPER_TOP, PAPER_BOTTOM);
    drawShelves(ctx, size);

    Gallery.stepBoids(books, size, dt, RULES);

    // Each spine is a rectangle, turned to the direction it travels.
    for (const book of books) {
      const heading = Math.atan2(book.vy, book.vx);
      ctx.save();
      ctx.translate(book.x, book.y);
      ctx.rotate(heading);
      ctx.fillStyle = book.colour;
      ctx.fillRect(-SPINE_LENGTH / 2, -SPINE_WIDTH / 2, SPINE_LENGTH, SPINE_WIDTH);
      ctx.restore();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
