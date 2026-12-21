// The Fireflies Rise Through the Dusk Wood and Circle the Last Gold Light: a particle system pulled by moving
// gravity wells, read as a forest at dusk, in muted greens and gold. A gravity well is a point that pulls every
// particle toward it, harder the closer the particle is. Here five wells drift slowly through the upper air of
// the window, each pulling 3,600 motes and also turning them a little to the side, so the motes spiral. The
// motes are let go near the forest floor and rise, are drawn up into slow green whirls among the wells, wheel
// round them and drift off, each leaving a faint trail that fades. Two of the wells are gold: the motes that pass
// near them take on the gold of the last light and cool back to green as they leave. Black trunks stand in the
// front of the picture, hiding part of the whirls, so the wood has depth, and the sky behind glows green to gold
// toward the horizon.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4343;
  const COUNT = 3600;
  const WELLS = 5;
  const GOLD_WELLS = 2;
  const DRAG = 0.5;
  const SWIRL = 0.8;
  const MAX_SPEED = 200;
  const LEVELS = 5;
  const FADE_PER_SECOND = 0.3;
  const TRUNKS = 13;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let bg = null;
  let trunks = null;
  let trail = null;
  let trailCtx = null;
  let debt = 0;
  let wells = [];
  const px = new Float32Array(COUNT);
  const py = new Float32Array(COUNT);
  const vx = new Float32Array(COUNT);
  const vy = new Float32Array(COUNT);
  const warmth = new Float32Array(COUNT);
  const colours = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function release(i, anywhere) {
    px[i] = rng.range(0, w);
    py[i] = anywhere ? rng.range(h * 0.1, h) : h * rng.range(0.8, 1.02);
    vx[i] = rng.range(-6, 6);
    vy[i] = -rng.range(10, 40) * unit;
    warmth[i] = 0;
  }

  function moveWells(time) {
    for (let k = 0; k < WELLS; k++) {
      const o = wells[k];
      o.x = w * (0.5 + o.ax * Math.sin(time * o.fx + o.px));
      o.y = h * (0.12 + o.ay * (0.5 + 0.5 * Math.sin(time * o.fy + o.py)));
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    wells = [];
    for (let k = 0; k < WELLS; k++) {
      wells.push({
        x: 0, y: 0, gold: k < GOLD_WELLS,
        ax: rng.range(0.22, 0.42), ay: rng.range(0.36, 0.6),
        fx: rng.range(0.03, 0.07) * (rng.next() < 0.5 ? -1 : 1), fy: rng.range(0.03, 0.065),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        g: 2.8e5 * unit * unit,
      });
    }
    moveWells(0);
    for (let i = 0; i < COUNT; i++) release(i, true);
    colours.length = 0;
    for (let l = 0; l < LEVELS; l++) {
      const f = l / (LEVELS - 1);
      const r = 84 + 154 * f;
      const g = 128 + 70 * f;
      const b = 84 + 16 * f - 20 * f * f;
      colours.push('rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (0.2 + 0.1 * f).toFixed(2) + ')');
    }
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';
    debt = 0;

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#050a07');
      g.addColorStop(0.65, '#0d1a10');
      g.addColorStop(1, '#2d3216');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const sun = c.createRadialGradient(w * 0.55, h * 1.02, 0, w * 0.55, h * 1.02, Math.max(w, h) * 0.55);
      sun.addColorStop(0, 'rgba(232, 188, 92, 0.4)');
      sun.addColorStop(1, 'rgba(232, 188, 92, 0)');
      c.fillStyle = sun;
      c.fillRect(0, 0, w, h);
    });
    trunks = layer(ctx, function (c) {
      for (let k = 0; k < TRUNKS; k++) {
        const x = ((k + rng.range(0.1, 0.9)) / TRUNKS) * w;
        const wd = rng.range(10, 40) * unit * (0.6 + 0.8 * rng.next());
        const lean = rng.range(-0.04, 0.04) * h;
        c.fillStyle = 'rgba(4, 8, 5, 0.94)';
        c.beginPath();
        c.moveTo(x - wd / 2, h + 4);
        c.lineTo(x - wd * 0.34 + lean, -4);
        c.lineTo(x + wd * 0.34 + lean, -4);
        c.lineTo(x + wd / 2, h + 4);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(226, 184, 96, 0.18)';
        c.lineWidth = Math.max(1, unit);
        c.beginPath();
        c.moveTo(x + wd / 2, h + 4);
        c.lineTo(x + wd * 0.34 + lean, -4);
        c.stroke();
      }
    });
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.05);
    moveWells(time);
    debt += FADE_PER_SECOND * step;
    if (debt >= 0.05) {
      trailCtx.save();
      trailCtx.setTransform(1, 0, 0, 1, 0, 0);
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.globalAlpha = Math.min(0.5, debt);
      trailCtx.fillStyle = '#000';
      trailCtx.fillRect(0, 0, trail.width, trail.height);
      trailCtx.restore();
      debt = 0;
    }

    const paths = [];
    for (let l = 0; l < LEVELS; l++) paths.push(new Path2D());
    const drag = Math.exp(-DRAG * step);
    const soft2 = (60 * unit) * (60 * unit);
    const reach2 = (200 * unit) * (200 * unit);
    const cap = MAX_SPEED * unit;
    for (let i = 0; i < COUNT; i++) {
      const x0 = px[i];
      const y0 = py[i];
      let ax = 0;
      let ay = 0;
      let closest = 1e12;
      for (let k = 0; k < WELLS; k++) {
        const o = wells[k];
        const dx = o.x - x0;
        const dy = o.y - y0;
        const d2 = dx * dx + dy * dy;
        if (o.gold && d2 < closest) closest = d2;
        const inv = o.g / ((d2 + soft2) * Math.sqrt(d2 + soft2));
        ax += (dx - dy * SWIRL) * inv;
        ay += (dy + dx * SWIRL) * inv;
      }
      let nvx = (vx[i] + ax * step) * drag;
      let nvy = (vy[i] + ay * step) * drag;
      const sp = Math.sqrt(nvx * nvx + nvy * nvy);
      if (sp > cap) { nvx *= cap / sp; nvy *= cap / sp; }
      vx[i] = nvx;
      vy[i] = nvy;
      const x1 = x0 + nvx * step;
      const y1 = y0 + nvy * step;
      const aim = closest < reach2 ? Math.pow(1 - Math.sqrt(closest / reach2), 1.2) : 0;
      warmth[i] = aim > warmth[i] ? Math.min(aim, warmth[i] + step * 1.2) : Math.max(aim, warmth[i] - step * 0.3);
      const level = Math.min(LEVELS - 1, Math.floor(warmth[i] * LEVELS));
      paths[level].moveTo(x0, y0);
      paths[level].lineTo(x1, y1);
      px[i] = x1;
      py[i] = y1;
      if (x1 < -40 || x1 > w + 40 || y1 < -40 || y1 > h + 40 || rng.next() < 0.0008) release(i, false);
    }
    trailCtx.globalCompositeOperation = 'source-over';
    trailCtx.lineWidth = Math.max(0.8, 1.1 * unit);
    for (let l = 0; l < LEVELS; l++) {
      trailCtx.strokeStyle = colours[l];
      trailCtx.stroke(paths[l]);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.drawImage(trunks, 0, 0, size.width, size.height);
    // The gold wells glow faintly.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < GOLD_WELLS; k++) {
      const o = wells[k];
      const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 60 * unit);
      g.addColorStop(0, 'rgba(240, 192, 96, 0.3)');
      g.addColorStop(1, 'rgba(240, 192, 96, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 60 * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
