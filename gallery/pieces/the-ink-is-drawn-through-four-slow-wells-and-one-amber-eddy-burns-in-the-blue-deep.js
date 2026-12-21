// The Ink Is Drawn Through Four Slow Wells and One Amber Eddy Burns in the Blue Deep: a particle system pulled
// by moving gravity wells, read as ink dropped in water, in deep blues with one warm accent. A gravity well is a
// point that pulls every particle toward it, harder the closer the particle is. Here four wells drift slowly
// about the window on loops of their own, each pulling 4,200 particles and also turning them a little to the
// side, the way a whirl in water does. Particles are released from a small drop that itself wanders, so a thin
// cloud of ink is always spreading, being drawn into long filaments, wound round the wells and flung out
// again. Each particle leaves a faint trail that fades slowly. Three wells are blue, and the fourth is the amber
// one: particles that pass near it take on its warm colour and cool back to blue as they leave.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const COUNT = 4200;
  const WELLS = 4;
  const AMBER_WELL = 3;
  const DRAG = 0.4; // per second
  const SWIRL = 0.9; // sideways pull, as a share of the pull toward the well
  const MAX_SPEED = 240;
  const WARMTH_LEVELS = 5;
  const FADE_PER_SECOND = 0.35;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let bg = null;
  let trail = null;
  let trailCtx = null;
  let debt = 0;
  let wells = [];
  let drop = { x: 0, y: 0 };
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

  function gauss() {
    return (rng.next() + rng.next() + rng.next() - 1.5) * 1.6;
  }

  function release(i) {
    px[i] = drop.x + gauss() * 45 * unit;
    py[i] = drop.y + gauss() * 45 * unit;
    vx[i] = gauss() * 8;
    vy[i] = gauss() * 8;
    warmth[i] = 0;
  }

  function moveWells(time) {
    for (let k = 0; k < WELLS; k++) {
      const o = wells[k];
      o.x = w * (0.5 + o.ax * Math.sin(time * o.fx + o.px));
      o.y = h * (0.5 + o.ay * Math.sin(time * o.fy + o.py));
    }
    drop.x = w * (0.5 + 0.36 * Math.sin(time * 0.045 + 1.1));
    drop.y = h * (0.5 + 0.34 * Math.sin(time * 0.037 + 2.3));
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    wells = [];
    for (let k = 0; k < WELLS; k++) {
      wells.push({
        x: 0, y: 0,
        ax: rng.range(0.26, 0.42),
        ay: rng.range(0.24, 0.38),
        fx: rng.range(0.035, 0.075) * (rng.next() < 0.5 ? -1 : 1),
        fy: rng.range(0.035, 0.075),
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        g: (k === AMBER_WELL ? 3.4e5 : 2.8e5) * unit * unit,
      });
    }
    moveWells(0);
    for (let i = 0; i < COUNT; i++) release(i);
    colours.length = 0;
    for (let l = 0; l < WARMTH_LEVELS; l++) {
      const f = l / (WARMTH_LEVELS - 1);
      const r = 60 + 195 * Math.pow(f, 1.2);
      const g = 120 + 56 * f - 20 * (1 - f);
      const b = 230 - 150 * f;
      colours.push('rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (0.2 + 0.2 * f).toFixed(2) + ')');
    }
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';
    debt = 0;
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#0b1e42');
      g.addColorStop(1, '#030813');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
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
    for (let l = 0; l < WARMTH_LEVELS; l++) paths.push(new Path2D());
    const drag = Math.exp(-DRAG * step);
    const soft2 = (70 * unit) * (70 * unit);
    const amber = wells[AMBER_WELL];
    const reach2 = (150 * unit) * (150 * unit);
    for (let i = 0; i < COUNT; i++) {
      const x0 = px[i];
      const y0 = py[i];
      let ax = 0;
      let ay = 0;
      for (let k = 0; k < WELLS; k++) {
        const o = wells[k];
        const dx = o.x - x0;
        const dy = o.y - y0;
        const d2 = dx * dx + dy * dy + soft2;
        const inv = o.g / (d2 * Math.sqrt(d2));
        ax += (dx - dy * SWIRL) * inv;
        ay += (dy + dx * SWIRL) * inv;
      }
      let nvx = (vx[i] + ax * step) * drag;
      let nvy = (vy[i] + ay * step) * drag;
      const sp = Math.sqrt(nvx * nvx + nvy * nvy);
      if (sp > MAX_SPEED * unit) { nvx *= (MAX_SPEED * unit) / sp; nvy *= (MAX_SPEED * unit) / sp; }
      vx[i] = nvx;
      vy[i] = nvy;
      const x1 = x0 + nvx * step;
      const y1 = y0 + nvy * step;
      const adx = x1 - amber.x;
      const ady = y1 - amber.y;
      const near = adx * adx + ady * ady < reach2;
      warmth[i] = near ? Math.min(1, warmth[i] + step * 1.6) : Math.max(0, warmth[i] - step * 0.25);
      const level = Math.min(WARMTH_LEVELS - 1, Math.floor(warmth[i] * WARMTH_LEVELS));
      paths[level].moveTo(x0, y0);
      paths[level].lineTo(x1, y1);
      px[i] = x1;
      py[i] = y1;
      if (x1 < -40 || x1 > w + 40 || y1 < -40 || y1 > h + 40 || rng.next() < 0.0012) release(i);
    }
    trailCtx.globalCompositeOperation = 'source-over';
    trailCtx.lineWidth = Math.max(0.8, 1.1 * unit);
    for (let l = 0; l < WARMTH_LEVELS; l++) {
      trailCtx.strokeStyle = colours[l];
      trailCtx.stroke(paths[l]);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    // The amber well glows softly, the one warm accent.
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(amber.x, amber.y, 0, amber.x, amber.y, 70 * unit);
    g.addColorStop(0, 'rgba(255, 176, 80, 0.4)');
    g.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(amber.x, amber.y, 70 * unit, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
