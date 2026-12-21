// The Loom Passes One Amber Shuttle Through the Blue Warp and the Cloth Writes Itself: a cellular automaton, read as a loom weaving
// cloth, in deep blues with one warm accent. A cellular automaton is a row of cells, each on or off, that is rewritten again and
// again by one fixed rule: each cell's next state depends only on itself and its two neighbours. Here every row is one pass of
// the loom. A cell that is on is a warp thread lying over, a pale vertical stitch, and a cell that is off is a weft thread lying
// over, a dark horizontal one, so the rule is the pattern the weaver follows. New rows are written at the foot of the window and
// the cloth moves slowly up and away as it grows, fading into the dark above. The rule changes now and then, through three that
// make textile patterns (the rules numbered 90, 150 and 105), and an occasional stitch is dropped at random so no stretch of cloth
// repeats exactly. One warp thread in the cloth is amber, and a small amber shuttle crosses the foot of the cloth with each pass.
(function () {
  'use strict';

  const DEFAULT_SEED = 2727;
  const ROWS_PER_SECOND = 4.5;
  const RULES = [90, 150, 105];
  const RULE_SECONDS = 45;
  const DROP_CHANCE = 0.0008; // chance per cell, per row, that a stitch is dropped
  const CYCLE = 240;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let cw = 8;
  let ch = 6;
  let cells = null;
  let next = null;
  let layerA = null;
  let layerB = null;
  let backdrop = null;
  let veil = null;
  let amberCol = 0;
  let rowDebt = 0;
  let rowNumber = 0;
  let shuttleX = 0;
  let shades = null;

  function hash(x, y) {
    let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967296;
  }

  function stepRow(rule) {
    for (let x = 0; x < cols; x++) {
      const l = cells[(x + cols - 1) % cols];
      const c = cells[x];
      const r = cells[(x + 1) % cols];
      next[x] = (rule >> ((l << 2) | (c << 1) | r)) & 1;
    }
    for (let x = 0; x < cols; x++) {
      cells[x] = next[x];
      if (rng.next() < DROP_CHANCE) cells[x] ^= 1;
    }
  }

  // One stitch of cloth at column x, in the row whose top edge is y.
  function stitch(c, x, y, on, col) {
    const px = x * cw;
    const j = hash(x, rowNumber);
    if (on) {
      // A warp thread lying over: a pale vertical bar, lit along its middle.
      const amber = col === amberCol;
      const k = 0.55 + 0.45 * j;
      c.fillStyle = amber ? 'rgb(' + Math.round(200 * k + 40) + ',' + Math.round(120 * k + 30) + ',' + Math.round(34 * k) + ')' : 'rgb(' + Math.round(36 + 28 * k) + ',' + Math.round(76 + 52 * k) + ',' + Math.round(150 + 60 * k) + ')';
      c.fillRect(px + cw * 0.14, y, cw * 0.72, ch + 0.5);
      c.fillStyle = amber ? 'rgba(255, 214, 150, 0.55)' : 'rgba(170, 208, 255, 0.4)';
      c.fillRect(px + cw * 0.42, y + ch * 0.1, Math.max(1, cw * 0.14), ch * 0.8);
    } else {
      // A weft thread lying over: a dark horizontal bar.
      const k = 0.5 + 0.5 * j;
      c.fillStyle = 'rgb(' + Math.round(8 + 8 * k) + ',' + Math.round(22 + 16 * k) + ',' + Math.round(54 + 30 * k) + ')';
      c.fillRect(px, y + ch * 0.12, cw + 0.5, ch * 0.76);
      c.fillStyle = 'rgba(70, 110, 190, 0.18)';
      c.fillRect(px, y + ch * 0.12, cw + 0.5, Math.max(0.8, ch * 0.12));
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cols = Math.max(24, Math.round(w / (9 * unit)));
    cw = w / cols;
    ch = cw * 0.78;
    rows = Math.ceil(h / ch) + 1;
    cells = new Uint8Array(cols);
    next = new Uint8Array(cols);
    for (let x = 0; x < cols; x++) cells[x] = rng.next() < 0.08 ? 1 : 0;
    cells[Math.floor(cols / 2)] = 1;
    amberCol = Math.floor(cols * rng.range(0.3, 0.7));
    rowDebt = 0;
    rowNumber = 0;
    shuttleX = 0;
    layerA = Gallery.layer(ctx, function () {});
    layerB = Gallery.layer(ctx, function () {});
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#040916');
      g.addColorStop(1, '#0a1630');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = Gallery.layer(ctx, function (c) {
      // The cloth fades into the dark above it, and the corners fall away.
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(4, 9, 22, 0.97)');
      g.addColorStop(0.45, 'rgba(4, 9, 22, 0.35)');
      g.addColorStop(1, 'rgba(4, 9, 22, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h * 0.6, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 5, 14, 0)');
      v.addColorStop(1, 'rgba(2, 5, 14, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function weave(time) {
    const rule = RULES[Math.floor(time / RULE_SECONDS) % RULES.length];
    stepRow(rule);
    rowNumber++;
    // Move the cloth up one row, then write the new row at the foot.
    const src = layerA;
    const dst = layerB;
    const dc = dst.getContext('2d');
    dc.clearRect(0, 0, w, h);
    dc.drawImage(src, 0, -ch, w, h);
    const y = h - ch;
    for (let x = 0; x < cols; x++) stitch(dc, x, y, cells[x] === 1, x);
    layerA = dst;
    layerB = src;
  }

  function draw(ctx, size, dt, time) {
    rowDebt += Math.min(dt, 0.1) * ROWS_PER_SECOND;
    while (rowDebt >= 1) {
      rowDebt -= 1;
      weave(time);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(layerA, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);

    // The shuttle: a small amber bar crossing the foot of the cloth once for every ten rows.
    const pass = (rowNumber % 10 + rowDebt) / 10;
    const x = (rowNumber % 20 < 10 ? pass : 1 - pass) * w;
    const y = h - ch * 0.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 26 * unit);
    g.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
    g.addColorStop(1, 'rgba(255, 150, 40, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(x - 26 * unit, y - 26 * unit, 52 * unit, 52 * unit);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffc060';
    ctx.fillRect(x - 11 * unit, y - 2 * unit, 22 * unit, 4 * unit);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
