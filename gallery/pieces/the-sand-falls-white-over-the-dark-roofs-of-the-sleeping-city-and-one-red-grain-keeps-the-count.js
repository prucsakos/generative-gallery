// The Sand Falls White over the Dark Roofs and One Red Grain Keeps the Count: a sand drawing where grains fall and pile
// up, read as a city seen from above at night, in black, white and a single red. A falling sand simulation divides the window into
// small cells and gives every grain two rules: if the cell below is empty, fall into it; if not, slip down and to one side if that
// cell is empty. Nothing else is needed for grains to pour, to heap into cones at the angle sand really rests at, and to spill over
// edges. Here the city is a staggered field of dark blocks with narrow streets between, lit by a few white windows, and white sand
// pours slowly from a handful of drifting points above. It heaps on the roofs and slips down into the streets, drawing the block
// edges in white. One point pours red instead, and its grains run in a thin red line down through the white.
(function () {
  'use strict';

  const DEFAULT_SEED = 1616;
  const CYCLE = 280;
  const CELL = 3; // css pixels per grid cell
  const EMPTY = 0, WHITE = 1, RED = 2, BLOCK = 3;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let type = null;
  let shade = null;
  let edge = null;
  let small = null;
  let sctx = null;
  let img = null;
  let front = null;
  let emitters = [];
  let red = null;
  let frame = 0;
  let sandCount = 0;
  let freeCells = 1;
  let finished = false;
  let flip = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cell = CELL * unit;
    gw = Math.ceil(w / cell);
    gh = Math.ceil(h / cell);
    type = new Uint8Array(gw * gh);
    shade = new Uint8Array(gw * gh);
    edge = new Uint8Array(gw * gh);
    small = document.createElement('canvas');
    small.width = gw;
    small.height = gh;
    sctx = small.getContext('2d');
    img = sctx.createImageData(gw, gh);
    // The city: a staggered field of blocks with streets between.
    const rowsB = 4;
    const street = 7;
    let blocks = 0;
    for (let j = 0; j < rowsB; j++) {
      const top = Math.round(gh * (0.2 + j * 0.2));
      let x = Math.round(rng.range(2, 14));
      while (x < gw - 10) {
        const bw = Math.round(rng.range(16, 44));
        const bh = Math.round(rng.range(10, 22));
        if (x + bw > gw - 2) break;
        for (let yy = top; yy < Math.min(gh - 1, top + bh); yy++) {
          for (let xx = x; xx < x + bw; xx++) {
            const k = yy * gw + xx;
            type[k] = BLOCK;
            if (yy === top || yy === top + bh - 1 || xx === x || xx === x + bw - 1) edge[k] = 1;
            else if (rng.next() < 0.035) edge[k] = 2; // a lit window
          }
        }
        blocks++;
        x += bw + street + Math.round(rng.range(0, 8));
      }
    }
    freeCells = 0;
    for (let k = 0; k < type.length; k++) if (type[k] === EMPTY) freeCells++;
    sandCount = 0;
    frame = 0;
    finished = false;
    emitters = [];
    const count = 6;
    for (let i = 0; i < count; i++) {
      emitters.push({ x: ((i + 0.5) / count) * gw, f: rng.range(0.015, 0.035), p: rng.range(0, 6.28), a: rng.range(0.06, 0.12) * gw });
    }
    red = { x: gw * rng.range(0.3, 0.7), f: rng.range(0.012, 0.02), p: rng.range(0, 6.28), a: gw * 0.3 };
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(2, 2, 3, 0)');
      v.addColorStop(1, 'rgba(2, 2, 3, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function emit(x, kind) {
    const xi = Gallery.clamp(Math.round(x + rng.range(-1.5, 1.5)), 1, gw - 2);
    const k = 1 * gw + xi;
    if (type[k] === EMPTY) {
      type[k] = kind;
      shade[k] = (140 + rng.next() * 115) | 0;
      sandCount++;
    }
  }

  function step(time) {
    // Pour from the drifting points.
    if ((frame & 1) === 0) {
      for (let i = 0; i < emitters.length; i++) {
        const e = emitters[i];
        emit(e.x + e.a * Math.sin(time * e.f * 6.28 + e.p), WHITE);
      }
    }
    if ((frame & 1) === 1) emit(red.x + red.a * Math.sin(time * red.f * 6.28 + red.p), RED);
    frame++;
    flip ^= 1;
    // Update from the bottom up, alternating the sideways direction.
    for (let y = gh - 2; y >= 0; y--) {
      for (let xi = 0; xi < gw; xi++) {
        const x = flip ? xi : gw - 1 - xi;
        const k = y * gw + x;
        const tp = type[k];
        if (tp !== WHITE && tp !== RED) continue;
        const below = k + gw;
        if (type[below] === EMPTY) {
          type[below] = tp; shade[below] = shade[k]; type[k] = EMPTY;
        } else {
          const dir = rng.next() < 0.5 ? -1 : 1;
          const xa = x + dir;
          const xb = x - dir;
          if (xa >= 0 && xa < gw && type[below + dir] === EMPTY && type[k + dir] === EMPTY) {
            type[below + dir] = tp; shade[below + dir] = shade[k]; type[k] = EMPTY;
          } else if (xb >= 0 && xb < gw && type[below - dir] === EMPTY && type[k - dir] === EMPTY) {
            type[below - dir] = tp; shade[below - dir] = shade[k]; type[k] = EMPTY;
          }
        }
      }
    }
    if (sandCount > freeCells * 0.82) finished = true;
  }

  function draw(ctx, size, dt, time) {
    step(time);
    const data = img.data;
    const n = gw * gh;
    for (let k = 0, p = 0; k < n; k++, p += 4) {
      const tp = type[k];
      let r = 4, g = 4, b = 6;
      if (tp === WHITE) { r = g = b = shade[k]; }
      else if (tp === RED) { r = 255; g = 28; b = 46; }
      else if (tp === BLOCK) {
        const e = edge[k];
        if (e === 1) { r = g = b = 74; }
        else if (e === 2) { r = g = b = 190; }
        else { r = g = b = 18; }
      }
      data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    const cell = CELL * unit;
    ctx.drawImage(small, 0, 0, gw * cell, gh * cell);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    done: function () { return finished; },
    setup: setup,
    draw: draw,
  });
})();
