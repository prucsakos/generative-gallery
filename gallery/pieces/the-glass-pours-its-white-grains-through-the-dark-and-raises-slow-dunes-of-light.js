// The Glass Pours Its White Grains Through the Dark and Raises Slow Dunes of Light: a falling-sand drawing, read as molten glass, in
// monochrome with fine grain. A falling-sand simulation is a grid of cells, each empty or holding a grain; every step a grain drops
// one cell if the cell below is empty, otherwise slides down a diagonal if that is free, otherwise rests. Three nozzles swing slowly
// along the top and pour grains, which pile into dunes. Each grain is given a grey tone from a slow wave in time, so the dune is built
// of strata like a section through poured glass; a grain in the air burns white, and the top surface of every layer catches the
// light. The grid is drawn small and scaled up smoothly, so the layers run together like melt. The piece restarts when the dunes
// reach near the top.
(function () {
  'use strict';

  const DEFAULT_SEED = 5151;
  const NOZZLES = 3;
  const RATE = 5; // grains per nozzle per frame
  const TOP_FRACTION = 0.16; // the run ends when settled sand reaches this far from the top

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let W = 0;
  let H = 0;
  let cell = 3;
  let grid = null;
  let noise = null;
  let img = null;
  let off = null;
  let octx = null;
  let phases = [];
  let backdrop = null;
  let front = null;
  let frame = 0;
  let finished = false;
  let w = 0;
  let h = 0;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    cell = Math.max(2, Math.round(3 * Math.max(0.8, Math.min(w, h) / 800)));
    W = Math.ceil(w / cell);
    H = Math.ceil(h / cell);
    grid = new Uint8Array(W * H);
    noise = new Int8Array(W * H);
    for (let i = 0; i < noise.length; i++) noise[i] = ((rng.next() - 0.5) * 26) | 0;
    off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    octx = off.getContext('2d');
    img = octx.createImageData(W, H);
    phases = [];
    for (let k = 0; k < NOZZLES; k++) phases.push({ f: rng.range(0.05, 0.11), p: rng.range(0, 6.28), a: rng.range(0.28, 0.42), c: rng.range(0.3, 0.7) });
    frame = 0;
    finished = false;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0a0a');
      g.addColorStop(1, '#161616');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 18, 8000, 60000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255,255,255,' + rng.range(0.03, 0.09) + ')' : 'rgba(0,0,0,' + rng.range(0.1, 0.25) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function step(time) {
    // Pour.
    for (let k = 0; k < NOZZLES; k++) {
      const ph = phases[k];
      const x = Math.floor(W * (ph.c + ph.a * Math.sin(time * ph.f * 6.28 + ph.p)));
      const tone = 60 + 150 * (0.5 + 0.5 * Math.sin(time * 0.33 + k * 2.1));
      for (let r = 0; r < RATE; r++) {
        const xx = Gallery.clamp(x + ((rng.next() * 5) | 0) - 2, 1, W - 2);
        if (grid[xx] === 0) grid[xx] = Math.max(1, Math.min(250, (tone + (rng.next() - 0.5) * 20) | 0));
      }
    }
    // Fall, bottom up; alternate sides so piles stay even.
    const left = (frame & 1) === 0;
    for (let y = H - 2; y >= 0; y--) {
      const row = y * W;
      for (let xi = 0; xi < W; xi++) {
        const x = left ? xi : W - 1 - xi;
        const i = row + x;
        const v = grid[i];
        if (v === 0) continue;
        const b = i + W;
        if (grid[b] === 0) {
          grid[b] = v;
          grid[i] = 0;
          continue;
        }
        const dir = rng.next() < 0.5 ? -1 : 1;
        const nx = x + dir;
        if (nx >= 0 && nx < W && grid[b + dir] === 0 && grid[i + dir] === 0) {
          grid[b + dir] = v;
          grid[i] = 0;
        } else {
          const nx2 = x - dir;
          if (nx2 >= 0 && nx2 < W && grid[b - dir] === 0 && grid[i - dir] === 0) {
            grid[b - dir] = v;
            grid[i] = 0;
          }
        }
      }
    }
    frame++;
    // Done when a pile, counted as unbroken sand up from the floor, reaches the top band.
    if ((frame & 15) === 0) {
      const limit = Math.floor(H * (1 - TOP_FRACTION));
      for (let x = 0; x < W && !finished; x++) {
        let n = 0;
        for (let y = H - 1; y >= 0 && grid[y * W + x] !== 0; y--) n++;
        if (n >= limit) finished = true;
      }
    }
  }

  function render() {
    const d = img.data;
    for (let i = 0; i < grid.length; i++) {
      const v = grid[i];
      const o = i * 4;
      if (v === 0) {
        d[o + 3] = 0;
        continue;
      }
      let t = v + noise[i];
      if (i + W < grid.length && grid[i + W] === 0) t = 255; // a grain in the air burns white
      else if (i >= W && grid[i - W] === 0) t += 70; // the top surface catches the light
      else if (i >= 2 * W && grid[i - 2 * W] === 0) t += 28;
      if (t > 255) t = 255;
      if (t < 8) t = 8;
      d[o] = d[o + 1] = d[o + 2] = t;
      d[o + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    step(time);
    render();
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, W * cell, H * cell);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () { return finished; },
  });
})();
