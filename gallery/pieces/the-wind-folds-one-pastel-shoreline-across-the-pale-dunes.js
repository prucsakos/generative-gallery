// The Wind Folds One Pastel Shoreline Across the Pale Dunes: differential growth of a closed line, read as
// desert dunes in the wind, in pastel colours on a pale ground. Differential growth is how a leaf edge or a
// coral frills: a closed line is made of points joined to their neighbours, the points push away from any
// other point that comes close, and wherever two points are drawn far apart a new one is added between
// them. The line has to grow, but it cannot cross itself, so it has to fold, and it buckles into ridges
// and bays. Here it starts as a small ring near the middle and a soft wall in the shape of the window keeps it
// inside, so it spreads to fill the whole window in many folds. A steady wind, stronger in some bands
// than others, slides every point sideways, so the folds lean and drag like the crests of dunes. The line is
// coloured along its length in pastel peach, sand, sage, sky, lilac and rose, and every few seconds its
// outline is left behind as a faint contour, so the growth is kept as rings, the way a dune field keeps its
// older crests.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2929;
  const MAX_POINTS = 3600;
  const REST = 0.0125; // the length of an edge to aim for, as a share of the shorter side
  const REACH = 3.4; // how far a point pushes on others, in edge lengths
  const PUSH = 150; // how hard points push apart, in px a second at point blank
  const PULL = 3.2; // how hard an edge pulls back to its rest length, per second
  const SMOOTH = 3.4; // how hard a point is drawn to the middle of its neighbours, per second
  const WIND = 11; // px a second
  const GROWTH = 0.04; // chance per second that an edge gains a point, so the line grows about 4% a second
  const CONTOUR_EVERY = 6; // seconds between the contours left behind

  const PALETTE = [
    [246, 184, 168], // peach
    [243, 217, 160], // sand
    [190, 222, 196], // sage
    [166, 205, 230], // sky
    [204, 184, 232], // lilac
    [242, 182, 206], // rose
  ];
  const BUCKETS = 36;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let rest = 1;
  let reach = 1;
  let xs = [];
  let ys = [];
  let heads = null;
  let links = null;
  let cols = 1;
  let rows = 1;
  let bg = null;
  let contours = null;
  let contoursCtx = null;
  let nextContour = 0;
  let fx = new Float32Array(MAX_POINTS + 8);
  let fy = new Float32Array(MAX_POINTS + 8);

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return { canvas: canvas, ctx: c };
  }

  function colourAt(t) {
    const p = (((t % 1) + 1) % 1) * PALETTE.length;
    const i = Math.floor(p);
    const f = p - i;
    const a = PALETTE[i % PALETTE.length];
    const b = PALETTE[(i + 1) % PALETTE.length];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    rest = Math.min(w, h) * REST;
    reach = rest * REACH;
    cols = Math.ceil(w / reach) + 2;
    rows = Math.ceil(h / reach) + 2;
    heads = new Int32Array(cols * rows);
    links = new Int32Array(MAX_POINTS + 8);

    // A small, slightly uneven ring near the middle.
    xs = [];
    ys = [];
    const r0 = Math.min(w, h) * 0.1;
    const count = Math.round((TAU * r0) / rest);
    const a1 = rng.range(0, TAU);
    const a2 = rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const r = r0 * (1 + 0.07 * Math.sin(a * 3 + a1) + 0.05 * Math.sin(a * 5 + a2));
      xs.push(w / 2 + Math.cos(a) * r);
      ys.push(h / 2 + Math.sin(a) * r);
    }

    bg = layer(ctx, function (c) {
      c.fillStyle = '#f5efe3';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(120, 90, 60, 0)');
      g.addColorStop(1, 'rgba(120, 90, 60, 0.22)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }).canvas;

    const l = layer(ctx, function () {});
    contours = l.canvas;
    contoursCtx = l.ctx;
    nextContour = CONTOUR_EVERY;
    fullAt = null;
    clock = 0;
  }

  function step(dt, time) {
    const n = xs.length;
    // Put every point into a grid, so near neighbours can be found quickly.
    heads.fill(-1);
    for (let i = 0; i < n; i++) {
      const cx = Math.max(0, Math.min(cols - 1, Math.floor(xs[i] / reach)));
      const cy = Math.max(0, Math.min(rows - 1, Math.floor(ys[i] / reach)));
      links[i] = heads[cy * cols + cx];
      heads[cy * cols + cx] = i;
    }
    const reachSq = reach * reach;
    const a = w * 0.47;
    const b = h * 0.46;
    for (let i = 0; i < n; i++) {
      const x = xs[i];
      const y = ys[i];
      const p = (i + n - 1) % n;
      const q = (i + 1) % n;
      let ox = 0;
      let oy = 0;

      // Draw the point to the middle of its neighbours, and keep each edge near its rest length.
      ox += ((xs[p] + xs[q]) / 2 - x) * SMOOTH;
      oy += ((ys[p] + ys[q]) / 2 - y) * SMOOTH;
      const dpx = xs[p] - x;
      const dpy = ys[p] - y;
      const dp = Math.hypot(dpx, dpy) || 1;
      ox += (dpx / dp) * (dp - rest) * PULL;
      oy += (dpy / dp) * (dp - rest) * PULL;
      const dqx = xs[q] - x;
      const dqy = ys[q] - y;
      const dq = Math.hypot(dqx, dqy) || 1;
      ox += (dqx / dq) * (dq - rest) * PULL;
      oy += (dqy / dq) * (dq - rest) * PULL;

      // Push away from every other point that is near, except the ones close along the line.
      const cx = Math.max(0, Math.min(cols - 1, Math.floor(x / reach)));
      const cy = Math.max(0, Math.min(rows - 1, Math.floor(y / reach)));
      for (let gy = Math.max(0, cy - 1); gy <= Math.min(rows - 1, cy + 1); gy++) {
        for (let gx = Math.max(0, cx - 1); gx <= Math.min(cols - 1, cx + 1); gx++) {
          for (let j = heads[gy * cols + gx]; j >= 0; j = links[j]) {
            if (j === i) continue;
            let gap = Math.abs(j - i);
            gap = Math.min(gap, n - gap);
            if (gap < 3) continue;
            const dx = x - xs[j];
            const dy = y - ys[j];
            const d2 = dx * dx + dy * dy;
            if (d2 >= reachSq || d2 < 0.01) continue;
            const d = Math.sqrt(d2);
            const k = (1 - d / reach) * PUSH;
            ox += (dx / d) * k;
            oy += (dy / d) * k;
          }
        }
      }

      // A soft wall in the shape of the window.
      const ex = (x - w / 2) / a;
      const ey = (y - h / 2) / b;
      const e = ex * ex + ey * ey;
      if (e > 1) {
        const push = (e - 1) * 260;
        const len = Math.hypot(ex, ey) || 1;
        ox -= (ex / len) * push;
        oy -= (ey / len) * push;
      }

      // The wind, stronger in some bands than others.
      ox += WIND * unit * (0.65 + 0.35 * Math.sin(y * 0.007 + time * 0.12));
      oy += WIND * unit * 0.2 * Math.sin(x * 0.005 - time * 0.09);

      fx[i] = ox;
      fy[i] = oy;
    }
    // The wind shears the line but must not carry the whole of it away, so the average push is taken out.
    let mx = 0;
    let my = 0;
    for (let i = 0; i < n; i++) {
      mx += fx[i];
      my += fy[i];
    }
    mx /= n;
    my /= n;
    for (let i = 0; i < n; i++) {
      xs[i] += (fx[i] - mx) * dt;
      ys[i] += (fy[i] - my) * dt;
    }

    // The line grows: now and then an edge gains a point in the middle. The new point is squeezed in
    // between its neighbours, the edges around it are too short, and they push the line outward and fold it.
    if (n < MAX_POINTS) {
      for (let i = n - 1; i >= 0; i--) {
        if (Math.random() < GROWTH * dt) {
          const q = (i + 1) % n;
          const mx = (xs[i] + xs[q]) / 2 + (Math.random() - 0.5) * 0.6;
          const my = (ys[i] + ys[q]) / 2 + (Math.random() - 0.5) * 0.6;
          xs.splice(i + 1, 0, mx);
          ys.splice(i + 1, 0, my);
          if (xs.length >= MAX_POINTS) break;
        }
      }
    }
  }

  // Strokes the closed line in pastel colour, a bucket of its length at a time.
  function strokeLine(c, width, alpha) {
    const n = xs.length;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (let k = 0; k < BUCKETS; k++) {
      const i0 = Math.floor((k / BUCKETS) * n);
      const i1 = Math.floor(((k + 1) / BUCKETS) * n);
      if (i1 <= i0) continue;
      const col = colourAt((k + 0.5) / BUCKETS);
      c.strokeStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',' + alpha + ')';
      c.beginPath();
      c.moveTo(xs[i0], ys[i0]);
      for (let i = i0 + 1; i <= i1; i++) c.lineTo(xs[i % n], ys[i % n]);
      c.stroke();
    }
  }

  let clock = 0;
  let fullAt = null; // the time the line reached its largest size

  function draw(ctx, size, dt, time) {
    clock = time;
    step(Math.min(dt, 0.05), time);
    if (fullAt === null && xs.length >= MAX_POINTS - 4) fullAt = time;
    if (time >= nextContour) {
      strokeLine(contoursCtx, Math.max(0.8, 1.0 * unit), 0.32);
      nextContour = time + CONTOUR_EVERY;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(contours, 0, 0, size.width, size.height);
    strokeLine(ctx, Math.max(1.6, 2.4 * unit), 0.95);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    // The line stops growing once it has all the points it may have; the folds keep shifting for a few
    // seconds, then the piece fades and restarts, so it never lingers overfilled.
    done: function () {
      return fullAt !== null && clock - fullAt > 12;
    },
    setup: setup,
    draw: draw,
  });
})();
