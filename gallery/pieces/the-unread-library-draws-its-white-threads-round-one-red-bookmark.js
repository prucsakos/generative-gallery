// The Unread Library Draws Its White Threads Round One Red Bookmark: string art of straight chords
// around a circle with a slowly changing multiplier, read as a library of unread books, in off white
// and one vivid red on near black. Three hundred and sixty pins stand round the window like the spines
// of books on a round shelf, each a different height. A thread runs from every pin i to the point
// m times as far round the circle, and the multiplier m drifts slowly, so the envelope of the threads
// swells from a single heart into a nephroid, a many-petalled rose and a web of cusps, all spun from
// straight lines. One short run of neighbouring pins is threaded in red, the bookmark, and it travels
// slowly round the shelf from book to book. When the multiplier has run its course, the piece fades
// and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3109;
  const PINS = 360;
  const M_START = 1.5;
  const M_END = 4.1;
  const M_SECONDS = 170; // time the multiplier takes to travel from start to end
  const BOOKMARK = 16; // neighbouring pins threaded in red
  const BOOKMARK_SPEED = 0.7; // pins per second round the shelf
  const WHITE = '239, 230, 210';
  const RED = '255, 28, 44';

  // Add ?seed=<number> to the URL for a different shelf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let shelf = null;
  let veil = null;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let rx = 0;
  let ry = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    cx = w / 2;
    cy = h / 2;
    rx = w * 0.43;
    ry = h * 0.42;
    const rng = Gallery.createRandom(seed);

    shelf = layer(ctx, function (c) {
      const bg = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.55);
      bg.addColorStop(0, '#0d0a0c');
      bg.addColorStop(1, '#040305');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      // The round shelf: a fine ring, and a book standing at every pin, each a different height.
      c.strokeStyle = 'rgba(' + WHITE + ', 0.35)';
      c.lineWidth = Math.max(1, unit);
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, TAU);
      c.stroke();
      c.lineCap = 'butt';
      for (let i = 0; i < PINS; i++) {
        const a = (i / PINS) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const tall = rng.range(8, 30) * unit;
        const thick = rng.range(1.4, 3.2) * unit;
        // The spine stands outwards from the ring; a few are paler, as if just taken down.
        c.strokeStyle = 'rgba(' + WHITE + ',' + rng.range(0.14, 0.5).toFixed(2) + ')';
        c.lineWidth = thick;
        c.beginPath();
        c.moveTo(cx + ca * rx, cy + sa * ry);
        c.lineTo(cx + ca * (rx + tall * 0.9), cy + sa * (ry + tall));
        c.stroke();
      }
    });

    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.45, cx, cy, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 1, 3, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function ease(t) {
    t = Math.min(1, Math.max(0, t));
    return t * t * (3 - 2 * t);
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(shelf, 0, 0, size.width, size.height);

    const m = M_START + (M_END - M_START) * ease(time / M_SECONDS);
    const first = Math.floor(time * BOOKMARK_SPEED) % PINS;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // The white threads, in one path.
    ctx.strokeStyle = 'rgba(' + WHITE + ', 0.1)';
    ctx.lineWidth = Math.max(1, 0.9 * unit);
    ctx.beginPath();
    for (let i = 0; i < PINS; i++) {
      const a = (i / PINS) * TAU;
      const b = a * m;
      ctx.moveTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
      ctx.lineTo(cx + Math.cos(b) * rx, cy + Math.sin(b) * ry);
    }
    ctx.stroke();

    // The red bookmark: a soft wide stroke and a bright thin one over the same run of threads.
    for (let pass = 0; pass < 2; pass++) {
      // The glow adds light; the thin line is laid over the white so it stays a true red.
      ctx.globalCompositeOperation = pass === 0 ? 'lighter' : 'source-over';
      ctx.strokeStyle = 'rgba(' + RED + ',' + (pass === 0 ? 0.12 : 0.95) + ')';
      ctx.lineWidth = Math.max(1, (pass === 0 ? 4.5 : 1.3) * unit);
      ctx.beginPath();
      for (let k = 0; k < BOOKMARK; k++) {
        const a = (((first + k) % PINS) / PINS) * TAU;
        const b = a * m;
        ctx.moveTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
        ctx.lineTo(cx + Math.cos(b) * rx, cy + Math.sin(b) * ry);
      }
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
