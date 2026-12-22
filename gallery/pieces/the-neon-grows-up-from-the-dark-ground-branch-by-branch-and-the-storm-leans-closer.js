// The Neon Grows Up from the Dark Ground Branch by Branch and the Storm Leans Closer: diffusion limited aggregation, where wandering
// particles stick and grow a branching crystal, read as a storm gathering, in neon colours on near black. Diffusion limited aggregation
// is a growth process with one rule: a particle wanders at random until it touches the crystal, and then it sticks. Because a wandering
// particle is far likelier to touch a tip than to reach the deep gaps between branches, the tips win, grow longer, and split, and the
// crystal feathers into branches that look like lightning, frost or coral. Here the ground along the bottom of the window is the
// first crystal, and particles drift down from above and settle on it, so a forest of forked trunks climbs slowly toward the
// top. Each grain is coloured by when it stuck, so the colour runs from violet and magenta at the roots through blue and cyan to lime
// and white at the newest tips. Now and then the storm flashes and the whole crystal lights up.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1414;
  const CYCLE = 300;
  const CELL = 3; // css pixels per grid cell
  const STEPS_PER_FRAME = 28000;
  const RAMP = Gallery.createRamp([[120, 40, 255], [255, 40, 190], [255, 60, 110], [50, 150, 255], [40, 240, 255], [170, 255, 90], [255, 255, 235], [120, 40, 255]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let occ = null;
  let topY = 0;
  let count = 0;
  let crystal = null;
  let cctx = null;
  let backdrop = null;
  let front = null;
  let flash = 0;
  let nextFlash = 8;
  let cell = 3;
  let finished = false;
  let spawned = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cell = CELL * unit;
    gw = Math.ceil(w / cell);
    gh = Math.ceil(h / cell);
    occ = new Uint8Array(gw * gh);
    // The ground: the bottom row is the first crystal.
    for (let x = 0; x < gw; x++) occ[(gh - 1) * gw + x] = 1;
    topY = gh - 1;
    count = 0;
    spawned = 0;
    flash = 0;
    nextFlash = 8;
    finished = false;
    backdrop = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#04030a';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        const x = rng.range(-0.05, 1.05) * w;
        const y = rng.range(0, 0.6) * h;
        const r = rng.range(0.15, 0.35) * Math.min(w, h) * 1.4;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(60, 28, 120, 0.22)');
        g.addColorStop(1, 'rgba(60, 28, 120, 0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    crystal = Gallery.layer(ctx, function () {});
    cctx = crystal.getContext('2d');
    // The ground line, drawn once.
    cctx.fillStyle = 'rgb(120, 40, 255)';
    cctx.fillRect(0, (gh - 1) * cell, gw * cell, cell);
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(2, 1, 6, 0)');
      v.addColorStop(1, 'rgba(2, 1, 6, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function grow() {
    let steps = 0;
    const toColour = 1 / 3200; // colour advances about once round the ramp every 3,200 grains
    while (steps < STEPS_PER_FRAME) {
      // A particle starts above the crystal, at a random place along it.
      let x = (rng.next() * gw) | 0;
      let y = Math.max(1, topY - 18);
      const killTop = Math.max(0, topY - 50);
      for (;;) {
        steps++;
        const r = rng.next();
        if (r < 0.26) x++;
        else if (r < 0.52) x--;
        else if (r < 0.76) y++;
        else y--;
        if (x < 0) x = gw - 1;
        else if (x >= gw) x = 0;
        if (y < killTop || y >= gh) break;
        // Sticks if it touches the crystal.
        const xl = x > 0 ? x - 1 : gw - 1;
        const xr = x < gw - 1 ? x + 1 : 0;
        const yu = y > 0 ? y - 1 : 0;
        const yd = y < gh - 1 ? y + 1 : gh - 1;
        if (occ[y * gw + x] === 0 && (occ[y * gw + xl] || occ[y * gw + xr] || occ[yu * gw + x] || occ[yd * gw + x])) {
          occ[y * gw + x] = 1;
          let f = count * toColour;
          f -= Math.floor(f);
          const ci = ((f * 255) | 0) * 3;
          cctx.fillStyle = 'rgb(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ')';
          cctx.fillRect(x * cell, y * cell, cell, cell);
          count++;
          spawned++;
          if (y < topY) topY = y;
          break;
        }
        if (steps >= STEPS_PER_FRAME) break;
      }
    }
    if (topY <= 4) finished = true;
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    grow();
    // The storm flashes now and then; a flash dies away in about a second.
    if (time >= nextFlash) { flash = 1; nextFlash = time + rng.range(7, 16); }
    flash = Math.max(0, flash - d * 1.1);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    if (flash > 0) {
      ctx.fillStyle = 'rgba(110, 70, 255,' + (0.14 * flash * flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, size.width, size.height);
    }
    ctx.drawImage(crystal, 0, 0, size.width, size.height);
    // A soft glow: the crystal drawn again, offset, added on top.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 + 0.4 * flash;
    const o = 2.2 * unit;
    ctx.drawImage(crystal, o, 0, size.width, size.height);
    ctx.drawImage(crystal, -o, 0, size.width, size.height);
    ctx.drawImage(crystal, 0, o, size.width, size.height);
    ctx.drawImage(crystal, 0, -o, size.width, size.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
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
