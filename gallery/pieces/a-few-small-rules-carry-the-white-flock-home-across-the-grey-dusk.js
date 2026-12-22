// A Few Small Rules Carry the White Flock Home Across the Grey Dusk: a cellular automaton, read as migrating birds, in monochrome with fine
// grain. A cellular automaton is a grid of cells, each alive or dead, that all update together by one local rule. This is Conway's Game of
// Life: a live cell with two or three live neighbours survives, a dead cell with exactly three comes alive, and everything else dies. The
// smallest travelling shape in it is the glider, five cells that cycle through four poses and move one cell diagonally every four steps,
// so it looks like a small bird beating its wings as it flies. Here the grid is seeded with V-shaped flocks of gliders, all flying the
// same way. Gliders that move alike never meet, so the flocks keep their shape and drift across the dusk, wrapping round the edges of the
// grid, forever. Each cell leaves a soft grey trail as it fades, which turns the steps of the automaton into the streak of a wing.
(function () {
  'use strict';

  const DEFAULT_SEED = 4747;
  const CYCLE = 260;
  const GENS_PER_SECOND = 16;
  const DECAY = 0.955; // how much of a cell's light remains each frame

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let W = 0;
  let H = 0;
  let cell = 4;
  let cur = null;
  let nxt = null;
  let trail = null;
  let off = null;
  let octx = null;
  let img = null;
  let backdrop = null;
  let front = null;
  let acc = 0;
  let w = 0;
  let h = 0;

  const GLIDER = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];

  function lifeStep(a, b, cols, rows) {
    for (let y = 0; y < rows; y++) {
      const ym = ((y + rows - 1) % rows) * cols;
      const y0 = y * cols;
      const yp = ((y + 1) % rows) * cols;
      for (let x = 0; x < cols; x++) {
        const xm = (x + cols - 1) % cols;
        const xp = (x + 1) % cols;
        const n = a[ym + xm] + a[ym + x] + a[ym + xp] + a[y0 + xm] + a[y0 + xp] + a[yp + xm] + a[yp + x] + a[yp + xp];
        b[y0 + x] = n === 3 || (n === 2 && a[y0 + x] === 1) ? 1 : 0;
      }
    }
  }

  // The glider in each of its four poses, found by running Life on it alone in a box big enough that its wrap-around never matters.
  function poses() {
    const N = 9;
    const out = [];
    let a = new Uint8Array(N * N);
    let b = new Uint8Array(N * N);
    for (const c of GLIDER) a[(c[1] + 2) * N + c[0] + 2] = 1;
    for (let k = 0; k < 4; k++) {
      const cells = [];
      for (let i = 0; i < N * N; i++) if (a[i]) cells.push([(i % N) - 2, ((i / N) | 0) - 2]);
      out.push(cells);
      lifeStep(a, b, N, N);
      const t = a; a = b; b = t;
    }
    return out;
  }
  const POSES = poses();

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    cell = Math.max(3, Math.round(4 * Math.max(0.8, Math.min(w, h) / 800)));
    W = Math.ceil(w / cell);
    H = Math.ceil(h / cell);
    cur = new Uint8Array(W * H);
    nxt = new Uint8Array(W * H);
    trail = new Float32Array(W * H);
    const rng = Gallery.createRandom(seed);
    const taken = new Uint8Array(W * H);

    function free(x, y) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (taken[((y + dy + H) % H) * W + ((x + dx + W) % W)]) return false;
        }
      }
      return true;
    }
    function place(x, y, pose) {
      x = ((x % W) + W) % W;
      y = ((y % H) + H) % H;
      if (!free(x, y)) return false;
      const cells = POSES[pose];
      for (let i = 0; i < cells.length; i++) {
        cur[((y + cells[i][1] + H) % H) * W + ((x + cells[i][0] + W) % W)] = 1;
      }
      taken[y * W + x] = 1;
      return true;
    }

    // V-shaped flocks, all pointing the way the gliders fly (down and to the right): a leader, and two arms trailing behind it.
    const flocks = Math.max(5, Math.round((W * H) / 3800));
    for (let f = 0; f < flocks; f++) {
      const cx = (rng.next() * W) | 0;
      const cy = (rng.next() * H) | 0;
      const arm = 2 + ((rng.next() * 6) | 0);
      const s1 = 8 + ((rng.next() * 3) | 0);
      const s2 = 8 + ((rng.next() * 3) | 0);
      place(cx, cy, (rng.next() * 4) | 0);
      for (let k = 1; k <= arm; k++) {
        place(cx - k * s1, cy, (rng.next() * 4) | 0);
        place(cx, cy - k * s2, (rng.next() * 4) | 0);
      }
    }
    // A few stragglers.
    const lone = Math.round((W * H) / 2500);
    for (let i = 0; i < lone; i++) place((rng.next() * W) | 0, (rng.next() * H) | 0, (rng.next() * 4) | 0);

    off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    octx = off.getContext('2d');
    img = octx.createImageData(W, H);
    acc = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b0b0c');
      g.addColorStop(0.55, '#1a1a1c');
      g.addColorStop(1, '#0e0e0f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Faint bands of mist.
      for (let i = 0; i < 6; i++) {
        const y = rng.range(0.1, 0.95) * h;
        const m = c.createLinearGradient(0, y - 70, 0, y + 70);
        m.addColorStop(0, 'rgba(255,255,255,0)');
        m.addColorStop(0.5, 'rgba(255,255,255,' + rng.range(0.012, 0.03).toFixed(3) + ')');
        m.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = m;
        c.fillRect(0, y - 70, w, 140);
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 18, 8000, 60000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255,255,255,' + rng.range(0.03, 0.09) + ')' : 'rgba(0,0,0,' + rng.range(0.1, 0.25) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt) {
    acc += Math.min(dt, 0.1) * GENS_PER_SECOND;
    while (acc >= 1) {
      lifeStep(cur, nxt, W, H);
      const t = cur; cur = nxt; nxt = t;
      acc -= 1;
    }
    const d = img.data;
    for (let i = 0; i < cur.length; i++) {
      let v = trail[i] * DECAY;
      if (cur[i]) v = 1;
      trail[i] = v;
      const o = i * 4;
      const g = v < 0.02 ? 0 : Math.min(255, Math.pow(v, 1.15) * 255);
      d[o] = d[o + 1] = d[o + 2] = 255;
      d[o + 3] = g;
    }
    octx.putImageData(img, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, W * cell, H * cell);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
