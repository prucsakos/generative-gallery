// The Wind Drags One White Road Across the Dunes and Lets One Stretch Burn Red: a space filling Hilbert
// curve traced slowly, with colour shifting along its length, read as desert dunes in the wind, in black,
// white and a single red. The Hilbert curve is one unbroken line that folds itself, by repeating a
// single turn at smaller and smaller scales, until it has passed through every cell of a 64 by 64 grid. Here
// the line is traced from one end, a stretch at a time, and then the wind takes hold of it: every point of
// the line is lifted and slid by slow travelling waves, so the rigid grid of the curve swells into long
// ridges like dunes seen from above. Each stretch of line is white where the wave faces the light and falls
// toward grey in its lee, as a dune face does. One short stretch of the road is red, and it travels along the
// curve from its start to its end and round again, so the colour shifts along the length and there is always
// exactly one red.
(function () {
  'use strict';

  const DEFAULT_SEED = 2323;
  const ORDER = 6;
  const SIDE = 1 << ORDER; // 64 cells a side
  const TOTAL = SIDE * SIDE; // 4096 points
  const SPEED = 62; // how many points are traced each second
  const BANDS = 128;
  const PER_BAND = TOTAL / BANDS;
  const RED_SPEED = 38; // how fast the red stretch travels along the curve, in points a second
  const RED_WIDTH = 150; // how long the red stretch is, in points

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  // The seed picks which way the road is laid on the window (one of eight turns and flips of the curve) and where the red stretch begins.
  const ORIENT = Math.floor(rng.next() * 8);
  const RED_START = Math.floor(rng.next() * 4096);

  const xs = new Float32Array(TOTAL);
  const ys = new Float32Array(TOTAL);

  // The classic conversion from a distance d along the curve to a cell x, y.
  function d2xy(d) {
    let rx;
    let ry;
    let t = d;
    let x = 0;
    let y = 0;
    for (let s = 1; s < SIDE; s *= 2) {
      rx = 1 & (t / 2);
      ry = 1 & (t ^ rx);
      if (ry === 0) {
        if (rx === 1) {
          x = s - 1 - x;
          y = s - 1 - y;
        }
        const tmp = x;
        x = y;
        y = tmp;
      }
      x += s * rx;
      y += s * ry;
      t = Math.floor(t / 4);
    }
    return [x, y];
  }
  for (let d = 0; d < TOTAL; d++) {
    const p = d2xy(d);
    let x = p[0];
    let y = p[1];
    if (ORIENT & 4) { const t = x; x = y; y = t; }
    if (ORIENT & 1) x = SIDE - 1 - x;
    if (ORIENT & 2) y = SIDE - 1 - y;
    xs[d] = x;
    ys[d] = y;
  }

  let w = 0;
  let h = 0;
  let unit = 1;
  const px = new Float32Array(TOTAL);
  const py = new Float32Array(TOTAL);
  let backdrop = null;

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
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    backdrop = layer(ctx, function (c) {
      c.fillStyle = '#030303';
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // The wave that lifts the line, as a height and the slope that sets how the light falls on it.
  function wave(u, v, t) {
    const a = u * Math.PI * 2 * 1.5 + t * 0.13 + Math.sin(v * 5.0 + t * 0.05) * 0.9;
    const b = u * Math.PI * 2 * 3.1 - t * 0.09 + v * 4.0;
    return { height: Math.sin(a) + 0.35 * Math.sin(b), slope: Math.cos(a) + 0.35 * Math.cos(b) };
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const mx = w * 0.05;
    const my = h * 0.1;
    const lift = h * 0.055;
    // The wind lifts every point of the line by the wave, and drifts it sideways a little.
    for (let d = 0; d < TOTAL; d++) {
      const u = (xs[d] + 0.5) / SIDE;
      const v = (ys[d] + 0.5) / SIDE;
      const wv = wave(u, v, time);
      px[d] = mx + u * (w - 2 * mx) + Math.sin(v * 7 + time * 0.2) * w * 0.006;
      py[d] = my + v * (h - 2 * my) - wv.height * lift;
    }

    const traced = Math.min(TOTAL - 1, time * SPEED);
    const redAt = (RED_START + time * RED_SPEED) % TOTAL;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let b = 0; b < BANDS; b++) {
      const i0 = b * PER_BAND;
      if (i0 > traced) break;
      const i1 = Math.min(Math.floor(traced), (b + 1) * PER_BAND);
      const mid = i0 + PER_BAND / 2;
      const u = (xs[mid | 0] + 0.5) / SIDE;
      const v = (ys[mid | 0] + 0.5) / SIDE;
      // White on the faces turned to the light, grey in the lee.
      const lit = 0.5 + 0.5 * wave(u, v, time).slope;
      const tone = 0.22 + 0.78 * lit;
      // The single red stretch: nearest to redAt, going round the ends of the curve.
      let dist = Math.abs(mid - redAt);
      dist = Math.min(dist, TOTAL - dist);
      const red = Math.exp(-(dist * dist) / (2 * (RED_WIDTH / 2.4) * (RED_WIDTH / 2.4)));
      const r = 255 * tone + (222 - 255 * tone) * red;
      const g = 255 * tone + (22 - 255 * tone) * red;
      const bl = 255 * tone + (30 - 255 * tone) * red;
      const css = (r | 0) + ',' + (g | 0) + ',' + (bl | 0);
      ctx.beginPath();
      ctx.moveTo(px[i0], py[i0]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(px[i], py[i]);
      ctx.strokeStyle = 'rgba(' + css + ',0.9)';
      ctx.lineWidth = Math.max(1.1, (1.6 + 1.0 * red) * unit);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
