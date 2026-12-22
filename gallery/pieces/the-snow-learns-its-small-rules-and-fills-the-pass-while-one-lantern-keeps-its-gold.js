// The Snow Learns Its Small Rules and Fills the Pass While One Lantern Keeps Its Gold: a cellular automaton, read as snow falling on a mountain
// pass, in deep blues with one warm accent. A cellular automaton is a grid of cells that all update by the same few local rules, each looking
// only at its neighbours. Here a cell is empty, rock, or snow. A snow cell falls one cell if the cell below is free, is pushed a little sideways by
// the wind as it falls, slides down a slope if it cannot fall, and otherwise comes to rest; and when a flake first comes to rest the wind
// takes most of them away again, so the snow gathers slowly. At the middle of the pass stands a small hut with a lit window: snow within reach
// of the lantern melts, so a warm clearing is kept round it while the rest of the pass fills. The ridges behind are painted once, in deep blues.
(function () {
  'use strict';

  const DEFAULT_SEED = 9393;
  const CYCLE = 210;
  const STEPS_PER_SECOND = 30;
  const SPAWN = 6; // new flakes per step
  const KEEP = 0.17; // share of landing flakes that stay
  const MELT_RADIUS = 17; // in cells
  const MELT = 0.07; // chance per step that a snow cell in reach of the lantern melts

  const EMPTY = 0;
  const SNOW = 1;
  const ROCK = 2;
  const HUT = 3;
  const WINDOW = 4;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);
  const ticker = Gallery.createTicker(STEPS_PER_SECOND);

  let W = 0;
  let H = 0;
  let cell = 3;
  let grid = null;
  let landed = null;
  let surf = null;
  let off = null;
  let octx = null;
  let img = null;
  let backdrop = null;
  let front = null;
  let lamp = { x: 0, y: 0 };
  let w = 0;
  let h = 0;
  let unit = 1;
  let frame = 0;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cell = Math.max(2, Math.round(3 * unit));
    W = Math.ceil(w / cell);
    H = Math.ceil(h / cell);
    grid = new Uint8Array(W * H);
    landed = new Uint8Array(W * H);
    surf = new Int16Array(W);
    // The pass: high on both sides, low in the middle, with a few slow undulations.
    const ph = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
    for (let x = 0; x < W; x++) {
      const e = Math.abs(x - W / 2) / (W / 2);
      let y = H * 0.8 - H * 0.42 * Math.pow(e, 1.25);
      y += H * (0.018 * Math.sin(x * 0.045 + ph[0]) + 0.01 * Math.sin(x * 0.11 + ph[1]) + 0.005 * Math.sin(x * 0.3 + ph[2]));
      surf[x] = Math.round(Gallery.clamp(y, H * 0.3, H * 0.92));
    }
    // A flat shelf under the hut.
    const hx = Math.round(W / 2);
    const shelf = surf[hx];
    for (let x = hx - 13; x <= hx + 13; x++) surf[x] = Math.max(surf[x], shelf);
    for (let x = 0; x < W; x++) for (let y = surf[x]; y < H; y++) grid[y * W + x] = ROCK;
    // The hut: a body, a pitched roof, and a lit window.
    for (let x = hx - 8; x <= hx + 8; x++) for (let y = shelf - 8; y < shelf; y++) grid[y * W + x] = HUT;
    for (let k = 0; k < 6; k++) for (let x = hx - 10 + k; x <= hx + 10 - k; x++) grid[(shelf - 9 - k) * W + x] = HUT;
    for (let x = hx - 1; x <= hx + 1; x++) for (let y = shelf - 5; y <= shelf - 3; y++) grid[y * W + x] = WINDOW;
    lamp = { x: hx, y: shelf - 4 };
    off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    octx = off.getContext('2d');
    img = octx.createImageData(W, H);
    ticker.reset();
    frame = 0;

    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#040818');
      g.addColorStop(0.55, '#0b1a40');
      g.addColorStop(1, '#13275a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        c.fillStyle = 'rgba(200, 216, 255,' + rng.range(0.15, 0.7).toFixed(2) + ')';
        const s = rng.next() < 0.1 ? 2 : 1;
        c.fillRect(rng.next() * w, rng.next() * h * 0.5, s, s);
      }
      // Two ridges behind the pass, in deep blues, with a pale snowline on top.
      const ridges = [
        { base: 0.46, amp: 0.1, col: '#13265a', edge: 'rgba(150,180,240,0.35)' },
        { base: 0.58, amp: 0.09, col: '#0d1c44', edge: 'rgba(130,160,225,0.3)' },
      ];
      for (let r = 0; r < ridges.length; r++) {
        const R = ridges[r];
        const a1 = rng.range(0, 6.28);
        const a2 = rng.range(0, 6.28);
        const a3 = rng.range(0, 6.28);
        c.fillStyle = R.col;
        c.beginPath();
        c.moveTo(0, h);
        const pts = [];
        for (let x = 0; x <= w; x += 4) {
          const u = x / w;
          const y = h * (R.base - R.amp * (0.5 + 0.5 * Math.cos((u - 0.5) * 6.28)) * 0.6 - R.amp * 0.5 * Math.abs(Math.sin(u * 7 + a1)) - R.amp * 0.12 * Math.sin(u * 23 + a2) - R.amp * 0.05 * Math.sin(u * 61 + a3));
          pts.push([x, y]);
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.closePath();
        c.fill();
        c.strokeStyle = R.edge;
        c.lineWidth = Math.max(1, unit);
        c.beginPath();
        for (let i = 0; i < pts.length; i++) { if (i === 0) c.moveTo(pts[i][0], pts[i][1]); else c.lineTo(pts[i][0], pts[i][1]); }
        c.stroke();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 4, 14, 0)');
      v.addColorStop(1, 'rgba(2, 4, 14, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(210, 225, 255,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 8,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function step() {
    // New flakes at the top.
    for (let s = 0; s < SPAWN; s++) {
      const x = (rng.next() * W) | 0;
      if (grid[x] === EMPTY) grid[x] = SNOW;
    }
    const left = (frame & 1) === 0;
    for (let y = H - 2; y >= 0; y--) {
      const row = y * W;
      for (let xi = 0; xi < W; xi++) {
        const x = left ? xi : W - 1 - xi;
        const i = row + x;
        if (grid[i] !== SNOW) continue;
        const b = i + W;
        // The wind leans the fall to the right, now and then to the left.
        const r = rng.next();
        const dx = r < 0.3 ? 1 : r < 0.4 ? -1 : 0;
        const nx = x + dx;
        if (dx !== 0 && nx >= 0 && nx < W && grid[b + dx] === EMPTY && grid[i + dx] === EMPTY) {
          grid[b + dx] = SNOW; grid[i] = EMPTY; landed[b + dx] = 0; landed[i] = 0;
          continue;
        }
        if (grid[b] === EMPTY) {
          grid[b] = SNOW; grid[i] = EMPTY; landed[b] = 0; landed[i] = 0;
          continue;
        }
        const dir = rng.next() < 0.5 ? -1 : 1;
        let moved = false;
        for (let k = 0; k < 2 && !moved; k++) {
          const d = k === 0 ? dir : -dir;
          const xx = x + d;
          if (xx >= 0 && xx < W && grid[b + d] === EMPTY && grid[i + d] === EMPTY) {
            grid[b + d] = SNOW; grid[i] = EMPTY; landed[b + d] = 0; landed[i] = 0;
            moved = true;
          }
        }
        if (!moved && !landed[i]) {
          landed[i] = 1;
          // The wind takes most flakes away again as they land.
          if (rng.next() > KEEP) grid[i] = EMPTY;
        }
      }
    }
    // The lantern melts the snow within its reach.
    const R = MELT_RADIUS;
    for (let y = Math.max(0, lamp.y - R); y <= Math.min(H - 1, lamp.y + R); y++) {
      for (let x = Math.max(0, lamp.x - R); x <= Math.min(W - 1, lamp.x + R); x++) {
        const i = y * W + x;
        if (grid[i] !== SNOW) continue;
        const dx = x - lamp.x;
        const dy = y - lamp.y;
        if (dx * dx + dy * dy < R * R && rng.next() < MELT) { grid[i] = EMPTY; landed[i] = 0; }
      }
    }
    frame++;
  }

  function render() {
    const d = img.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const o = i * 4;
        const v = grid[i];
        if (v === EMPTY) { d[o + 3] = 0; continue; }
        let r;
        let g;
        let b;
        if (v === SNOW) {
          const falling = grid[i + W] === EMPTY && y < H - 1;
          if (falling) { r = 255; g = 255; b = 255; }
          else {
            const top = y > 0 && grid[i - W] !== SNOW;
            r = top ? 226 : 176; g = top ? 238 : 202; b = top ? 255 : 244;
            // Warmth from the lantern.
            const dx = x - lamp.x;
            const dy = y - lamp.y;
            const f = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / (MELT_RADIUS * 2.4));
            if (f > 0) { r += (255 - r) * f * 0.7; g += (170 - g) * f * 0.7; b += (80 - b) * f * 0.8; }
          }
        } else if (v === ROCK) {
          const depth = Math.min(1, (y - surf[x]) / (H * 0.25));
          const n = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 5 * 2;
          r = 16 + n - depth * 8; g = 30 + n - depth * 14; b = 70 + n * 1.5 - depth * 24;
        } else if (v === HUT) {
          r = 8; g = 14; b = 36;
        } else {
          r = 255; g = 196; b = 96;
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    const steps = ticker.ticks(Math.min(dt, 0.1));
    for (let s = 0; s < steps; s++) step();
    render();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, W * cell, H * cell);
    // The lantern's glow.
    const lx = lamp.x * cell + cell / 2;
    const ly = lamp.y * cell + cell / 2;
    const flick = 0.85 + 0.15 * Math.sin(time * 3.1) * Math.sin(time * 1.7 + 1);
    const rr = 120 * unit;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, rr);
    g.addColorStop(0, 'rgba(255, 176, 80,' + (0.5 * flick).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - rr, ly - rr, rr * 2, rr * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
