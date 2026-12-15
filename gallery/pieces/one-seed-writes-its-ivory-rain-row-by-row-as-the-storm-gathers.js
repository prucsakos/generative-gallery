// One Seed Writes Its Ivory Rain Row by Row as the Storm Gathers: a cellular automaton, read as
// a storm gathering. A one-dimensional cellular automaton is a row of cells, each on or off.
// Each new row is made from the one before: a cell's new state depends only on itself and its
// two neighbours, by a fixed rule. Stacked, the rows make a space-time diagram. Here each new
// row appears at the top of the window and the older rows fall away below it, and each live
// cell is drawn as a short ivory stroke, so the diagram reads as rain falling on deep indigo.
// The rule changes as the storm gathers. It begins with rule 90, which grows from a few seeds
// into calm, regular lattices of nested triangles, like the first, even rain. Rule 18 breaks
// the lattice, rule 22 thickens it into drifting, uneven sheets, rule 30 fills the sky with
// chaos, and rule 110 sets lasting structures moving through it, like squalls. Near the peak the
// sky flashes. The rows wrap around the window's edges, so the rain has no side to run out of.
//
// The rows are kept in a short history and redrawn each frame as a few merged paths, with a
// fractional offset so the fall is smooth between rows. The piece fades and restarts every
// 190 seconds, back to the first calm rule.
(function () {
  'use strict';

  const DEFAULT_SEED = 6104;
  const CELL_W = 5; // pixels per cell across
  const ROW_H = 7; // pixels per row down
  const ROWS_PER_SECOND = 6;
  const BANDS = 10; // groups of rows drawn in the same fade
  const CYCLE_SECONDS = 190;
  // From this many seconds on, this rule makes the new rows.
  const RULES = [
    { from: 0, rule: 90 },
    { from: 36, rule: 18 },
    { from: 72, rule: 22 },
    { from: 108, rule: 30 },
    { from: 144, rule: 110 },
  ];
  const FLASHES = [118, 131, 142, 157]; // seconds at which the sky flashes
  const FLASH_SECONDS = 0.8;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let cols = 0;
  let rows = 0;
  let history = [];
  let acc = 0; // rows owed, as a fraction
  let sky = null;
  let hills = null;
  let veil = null;
  let lastRule = 90;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function ruleAt(time) {
    let r = RULES[0].rule;
    for (const step of RULES) if (time >= step.from) r = step.rule;
    return r;
  }

  function nextRow(prev, rule) {
    const out = new Uint8Array(cols);
    for (let i = 0; i < cols; i++) {
      const l = prev[(i + cols - 1) % cols];
      const c = prev[i];
      const r = prev[(i + 1) % cols];
      out[i] = (rule >> ((l << 2) | (c << 1) | r)) & 1;
    }
    return out;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    cols = Math.ceil(w / CELL_W);
    rows = Math.ceil(h / ROW_H) + 2;
    acc = 0;
    lastRule = 90;
    // The first row: a few seeds, unevenly placed. Rule 90 grows each into a lattice.
    const first = new Uint8Array(cols);
    const seeds = 3;
    for (let i = 0; i < seeds; i++) first[Math.floor(cols * (0.18 + 0.64 * random.next()))] = 1;
    first[Math.floor(cols / 2)] = 1;
    history = [first];
    for (let i = 1; i < rows; i++) history.push(new Uint8Array(cols));

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#060820');
      g.addColorStop(0.6, '#0b1036');
      g.addColorStop(1, '#161c52');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    hills = layer(ctx, function (c) {
      // A low dark ridge at the foot of the window, where the rain lands.
      for (let k = 0; k < 2; k++) {
        c.fillStyle = k === 0 ? '#0a0e2e' : '#04051a';
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) {
          const u = x / w;
          const y = h * (k === 0 ? 0.9 : 0.94) - h * (k === 0 ? 0.035 : 0.025) * (Math.sin(u * 5.3 + k * 2) + 0.5 * Math.sin(u * 13 + k));
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.fill();
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 2, 12, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function flashAt(time) {
    let f = 0;
    for (const t of FLASHES) {
      const d = time - t;
      if (d >= 0 && d < FLASH_SECONDS) f = Math.max(f, Math.pow(1 - d / FLASH_SECONDS, 2) * (d < 0.08 ? d / 0.08 : 1));
    }
    return f;
  }

  function draw(ctx, size, dt, time) {
    // New rows, at a steady pace, by the rule for this moment.
    acc += dt * ROWS_PER_SECOND;
    const rule = ruleAt(time);
    while (acc >= 1) {
      acc -= 1;
      if (rule !== lastRule) {
        lastRule = rule;
        // A rule that needs something to grow from is given a few seeds if the sky is empty.
        let live = 0;
        for (let i = 0; i < cols; i++) live += history[0][i];
        if (live < 3) history[0][Math.floor(random.next() * cols)] = 1;
      }
      history.unshift(nextRow(history[0], rule));
      history.pop();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The rain: each live cell is a short vertical stroke. Rows are grouped into bands, and each
    // band is one path with its own strength, strongest a little below the top, faint at the foot.
    const storm = smooth(0, 150, time);
    const base = 0.62 + 0.28 * storm;
    ctx.lineCap = 'butt';
    ctx.lineWidth = 1.3;
    for (let b = 0; b < BANDS; b++) {
      const path = new Path2D();
      const r0 = Math.floor((b / BANDS) * rows);
      const r1 = Math.floor(((b + 1) / BANDS) * rows);
      for (let r = r0; r < r1; r++) {
        const row = history[r];
        const y = (r + acc) * ROW_H;
        for (let i = 0; i < cols; i++) {
          if (!row[i]) continue;
          const x = i * CELL_W + CELL_W / 2;
          path.moveTo(x, y);
          path.lineTo(x, y + ROW_H * 0.85);
        }
      }
      const mid = (b + 0.5) / BANDS;
      const a = base * smooth(0, 0.1, mid) * (1 - 0.7 * mid);
      ctx.strokeStyle = 'rgba(242, 234, 208, ' + a + ')';
      ctx.stroke(path);
    }

    ctx.drawImage(hills, 0, 0, size.width, size.height);

    const f = flashAt(time);
    if (f > 0) {
      ctx.fillStyle = 'rgba(190, 200, 255, ' + 0.2 * f + ')';
      ctx.fillRect(0, 0, size.width, size.height);
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
