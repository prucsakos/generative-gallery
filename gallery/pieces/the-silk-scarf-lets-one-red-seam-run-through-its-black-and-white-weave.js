// The Silk Scarf Lets One Red Seam Run Through Its Black and White Weave: a cellular automaton, read as
// a silk scarf in slow air, in black, white and a single red. A cellular automaton is a row of cells, each
// either on or off, that is rewritten again and again by one rule about every cell and its two neighbours.
// The rule here is rule 90: a cell is on in the next row if exactly one of its two neighbours is on now. From
// one cell it draws the nested triangles of a Sierpinski gasket, and every seventy-two rows the weave is cleared to
// a few fresh cells, so clean triangles are always being born. A new row is made five times a second and the rows slide down the cloth, so the
// pattern pours slowly across it like a weave being made. The cloth is a ribbon that rolls in a slow
// swell and turns over on itself: it is drawn in thin strips, each one stretched, sheared and shaded to
// follow the fold, so a woven grid of cells reads as silk. A single red thread of cells is born now and then
// and spreads down through the weave for a while as a red triangle before it fades back to white.
(function () {
  'use strict';

  const DEFAULT_SEED = 9001;
  const COLUMNS = 192; // cells across the cloth
  const ROWS = 64; // cells down the cloth
  const GENERATIONS_PER_SECOND = 5;
  const RESET_EVERY = 72; // the weave is cleared to a few fresh seed cells once in this many generations
  const RED_LIFE = 66; // how many generations a red lineage lasts

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let alive = new Uint8Array(COLUMNS);
  let red = new Uint8Array(COLUMNS); // generations of red left in each cell
  let next = new Uint8Array(COLUMNS);
  let nextRed = new Uint8Array(COLUMNS);
  let generation = 0;
  let owed = 0;
  let texture = null;
  let textureCtx = null;
  let image = null;
  let w = 0;
  let h = 0;
  let unit = 1;

  // Makes the next row of cells from the current one by rule 90, and keeps the red lineage going.
  function advance() {
    for (let i = 0; i < COLUMNS; i++) {
      const l = (i + COLUMNS - 1) % COLUMNS;
      const r = (i + 1) % COLUMNS;
      const a = alive[l] ^ alive[r];
      next[i] = a;
      // A red lineage is passed down from a parent to the cell it helps to turn on.
      const parentRed = Math.max(alive[l] ? red[l] : 0, alive[r] ? red[r] : 0);
      nextRed[i] = a && parentRed > 1 ? parentRed - 1 : 0;
    }
    generation++;
    // Left alone, the triangles would overlap into noise. So every so often the weave is cleared to a
    // few fresh seed cells, and each seed grows a clean nested triangle; the first of them is red.
    if (generation % RESET_EVERY === 0) {
      next.fill(0);
      nextRed.fill(0);
      for (let k = 0; k < 3; k++) {
        const i = Math.floor(rng.next() * COLUMNS);
        next[i] = 1;
        if (k === 0) nextRed[i] = RED_LIFE;
      }
    }
    let t = alive;
    alive = next;
    next = t;
    t = red;
    red = nextRed;
    nextRed = t;
  }

  // The texture holds the latest ROWS rows: the newest at the bottom, the rest slid up.
  function pushRow() {
    const d = image.data;
    d.copyWithin(0, COLUMNS * 4, COLUMNS * ROWS * 4);
    const base = COLUMNS * (ROWS - 1) * 4;
    for (let i = 0; i < COLUMNS; i++) {
      const o = base + i * 4;
      if (alive[i] && red[i] > 0) {
        d[o] = 214;
        d[o + 1] = 26;
        d[o + 2] = 30;
      } else if (alive[i]) {
        d[o] = 242;
        d[o + 1] = 240;
        d[o + 2] = 234;
      } else {
        d[o] = 34; // charcoal, so the cloth reads against the black ground
        d[o + 1] = 34;
        d[o + 2] = 37;
      }
      d[o + 3] = 255;
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    alive = new Uint8Array(COLUMNS);
    red = new Uint8Array(COLUMNS);
    next = new Uint8Array(COLUMNS);
    nextRed = new Uint8Array(COLUMNS);
    generation = 0;
    owed = 0;
    for (let k = 0; k < 3; k++) alive[Math.floor(rng.next() * COLUMNS)] = 1;
    const pixels = Gallery.createPixelBuffer(COLUMNS, ROWS);
    texture = pixels.canvas;
    textureCtx = pixels.ctx;
    image = pixels.image;
    // Run the weave forward so the cloth is full from the first frame.
    for (let g = 0; g < ROWS + 60; g++) {
      advance();
      pushRow();
    }
    textureCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    owed += Math.min(dt, 0.1) * GENERATIONS_PER_SECOND;
    let changed = false;
    while (owed >= 1) {
      advance();
      pushRow();
      owed -= 1;
      changed = true;
    }
    if (changed) textureCtx.putImageData(image, 0, 0);

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#040404';
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = false;

    const strip = Math.max(2, 3 * unit);
    const t = time;
    const centre = function (x) {
      return h * 0.5 + h * 0.13 * Math.sin(x * 0.0058 - t * 0.33) + h * 0.05 * Math.sin(x * 0.0125 + t * 0.21);
    };
    const facing = function (x) {
      // 1 when the cloth faces the eye, toward 0 where it turns edge-on and folds.
      return 0.5 + 0.5 * Math.cos(x * 0.0046 - t * 0.24 + 1.0);
    };
    const span = (strip / w) * COLUMNS;
    for (let x = -strip; x < w + strip; x += strip) {
      const f = facing(x);
      const half = h * 0.33 * (0.34 + 0.66 * f);
      const yc = centre(x);
      const slope = (centre(x + 1) - centre(x - 1)) / 2;
      const top = yc - half;
      const column = Math.max(0, Math.min(COLUMNS - span, (x / w) * COLUMNS));
      ctx.save();
      ctx.translate(x, top);
      ctx.transform(1, slope, 0, 1, 0, 0);
      ctx.drawImage(texture, column, 0, span, ROWS, 0, 0, strip + 0.9, half * 2);
      // Shade the fold: dark where the cloth turns away, a slow pale sheen where it catches the light.
      const dark = 0.5 * Math.pow(1 - f, 1.5);
      if (dark > 0.01) {
        ctx.fillStyle = 'rgba(0, 0, 0, ' + dark.toFixed(3) + ')';
        ctx.fillRect(0, 0, strip + 0.9, half * 2);
      }
      const sheen = 0.13 * f * (0.5 + 0.5 * Math.sin(x * 0.0105 - t * 0.37));
      if (sheen > 0.01) {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + sheen.toFixed(3) + ')';
        ctx.fillRect(0, 0, strip + 0.9, half * 2);
      }
      ctx.restore();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
