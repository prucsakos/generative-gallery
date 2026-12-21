// The Wind Lifts a Neon Curtain Along the Black Pass as the Snow Goes By: a hanging cloth of points and
// springs that sways in a soft wind, read as snow falling on a mountain pass, in neon colours on near black.
// A cloth is simulated as a grid of points joined by springs: each point is pulled by gravity, held to
// its neighbours by springs that keep their distance, and pushed by the wind, and nothing else. The cloth here
// is hung from a row of pins along the top of the window and cut at the foot along a jagged skyline, so its lower
// edge is a range of mountains. It is hung with slack, wider than the gap between its pins, so it falls
// into pleats, and a soft wind that gusts in time sways it toward and away from the viewer. Only the threads
// are drawn, in cyan, violet and magenta across the width and one lime thread in nine, and each thread is
// brighter where the cloth faces the light and fades where a fold turns away. Snow flakes fall through the
// scene on the same wind, bright neon white, and the hem of the cloth is traced in a brighter line.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6464;
  const COLS = 64;
  const ROWS = 38;
  const SLACK = 1.4; // how much wider the cloth is than the gap between its pins
  const GRAVITY = 460;
  const DAMPING = 0.993;
  const ITERATIONS = 6;
  const FLAKES = 300;
  const HUES = [
    [0, 255, 226], // cyan
    [40, 170, 255], // azure
    [118, 92, 255], // violet
    [208, 70, 255], // orchid
    [255, 46, 188], // magenta
    [255, 70, 120], // hot rose
  ];
  const LIME = [190, 255, 60];
  const LEVEL_ALPHA = [0.2, 0.36, 0.58, 0.88];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  // The mouse, or a finger while it touches: `position` is where it is over the canvas, or null.
  const pointer = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'), true);

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = COLS * ROWS;
  let px = null;
  let py = null;
  let pz = null;
  let ox = null;
  let oy = null;
  let oz = null;
  let pinned = null;
  let ca = null; // constraint ends
  let cb = null;
  let cr = null; // rest lengths
  let cs = null; // stiffness
  let lastRow = null; // the lowest visible row in each column
  let flakes = [];
  let bg = null;
  let clock = 0;
  let accumulator = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A rough mountain skyline by midpoint displacement, one height for each column, as a share of the height.
  function skyline() {
    let pts = [rng.range(0.3, 0.7), rng.range(0.3, 0.7)];
    let spread = 0.9;
    while (pts.length < COLS) {
      const next = [];
      for (let i = 0; i < pts.length - 1; i++) {
        next.push(pts[i]);
        next.push((pts[i] + pts[i + 1]) / 2 + (rng.next() - 0.5) * spread);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
      spread *= 0.58;
    }
    const out = [];
    for (let i = 0; i < COLS; i++) out.push(0.46 + 0.46 * Math.min(1, Math.max(0, pts[Math.round((i / (COLS - 1)) * (pts.length - 1))])));
    return out;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    clock = 0;
    accumulator = 0;
    n = COLS * ROWS;
    px = new Float32Array(n);
    py = new Float32Array(n);
    pz = new Float32Array(n);
    ox = new Float32Array(n);
    oy = new Float32Array(n);
    oz = new Float32Array(n);
    pinned = new Uint8Array(n);

    const margin = w * 0.03;
    const pinSpan = w - 2 * margin;
    const restX = (pinSpan * SLACK) / (COLS - 1);
    const top = h * 0.025;
    const restY = (h * 0.97 - top) / (ROWS - 1);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        px[k] = margin + (i / (COLS - 1)) * pinSpan;
        py[k] = top + j * restY;
        // Pleats are started with a slow ripple in depth, so the slack buckles into folds, not a wrinkle.
        pz[k] = 90 * unit * Math.sin(i * 0.62 + 0.3) * (1 - 0.35 * (j / ROWS));
        ox[k] = px[k];
        oy[k] = py[k];
        oz[k] = pz[k];
        pinned[k] = j === 0 ? 1 : 0;
      }
    }

    // Springs: along the threads, across them, and a weaker one over two points to keep folds from crumpling.
    const a = [];
    const b = [];
    const r = [];
    const s = [];
    function add(i0, j0, i1, j1, rest, stiff) {
      a.push(j0 * COLS + i0);
      b.push(j1 * COLS + i1);
      r.push(rest);
      s.push(stiff);
    }
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        if (i + 1 < COLS) add(i, j, i + 1, j, restX, 1);
        if (j + 1 < ROWS) add(i, j, i, j + 1, restY, 1);
        if (i + 2 < COLS) add(i, j, i + 2, j, restX * 2, 0.25);
        if (j + 2 < ROWS) add(i, j, i, j + 2, restY * 2, 0.25);
      }
    }
    ca = Int32Array.from(a);
    cb = Int32Array.from(b);
    cr = Float32Array.from(r);
    cs = Float32Array.from(s);

    // Which rows of each column are kept: the cloth is cut along a skyline.
    const sky = skyline();
    lastRow = new Int32Array(COLS);
    for (let i = 0; i < COLS; i++) {
      let row = 0;
      for (let j = 0; j < ROWS; j++) if (top + j * restY <= sky[i] * h) row = j;
      lastRow[i] = Math.max(3, row);
    }

    flakes = [];
    for (let i = 0; i < FLAKES; i++) {
      flakes.push({
        x: rng.range(0, w),
        y: rng.range(0, h),
        v: rng.range(14, 34) * unit,
        r: rng.range(0.7, 2.1) * unit,
        ph: rng.range(0, TAU),
        near: rng.next() < 0.3,
      });
    }

    bg = layer(ctx, function (c) {
      c.fillStyle = '#030308';
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 6, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // The soft wind at a place and time: toward the viewer and sideways.
  function windZ(x, y, t) {
    return 230 * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.42 + x * 0.006 + y * 0.003))) * (0.7 + 0.3 * Math.sin(t * 0.17 + 1.3));
  }
  function windX(x, y, t) {
    return 85 * Math.sin(t * 0.27 + y * 0.004) + 35 * Math.sin(t * 0.61 + x * 0.005);
  }

  function simulate(dt, time) {
    const dt2 = dt * dt;
    const touch = pointer.position;
    const reach = 170 * unit;
    const reach2 = reach * reach;
    for (let k = 0; k < n; k++) {
      if (pinned[k]) continue;
      const vx = (px[k] - ox[k]) * DAMPING;
      const vy = (py[k] - oy[k]) * DAMPING;
      const vz = (pz[k] - oz[k]) * DAMPING;
      ox[k] = px[k];
      oy[k] = py[k];
      oz[k] = pz[k];
      let ax = windX(px[k], py[k], time);
      let ay = GRAVITY;
      let az = windZ(px[k], py[k], time) - 0.5 * pz[k]; // the cloth also falls back toward its hanging place
      // A mouse or finger over the cloth presses gently into it, so the cloth dimples round the pointer and
      // sways a little away from it. The push is strongest at the pointer and fades to nothing at its reach.
      if (touch) {
        const dx = sx(k) - touch.x;
        const dy = py[k] - touch.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < reach2) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / reach) * (1 - d / reach);
          az -= 1500 * f;
          ax += (dx / d) * 520 * f;
          ay += (dy / d) * 260 * f;
        }
      }
      px[k] += vx + ax * dt2;
      py[k] += vy + ay * dt2;
      pz[k] += vz + az * dt2;
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (let c = 0; c < ca.length; c++) {
        const a = ca[c];
        const b = cb[c];
        const dx = px[b] - px[a];
        const dy = py[b] - py[a];
        const dz = pz[b] - pz[a];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
        const diff = ((d - cr[c]) / d) * 0.5 * cs[c];
        const mx = dx * diff;
        const my = dy * diff;
        const mz = dz * diff;
        if (!pinned[a]) {
          px[a] += mx;
          py[a] += my;
          pz[a] += mz;
        }
        if (!pinned[b]) {
          px[b] -= mx;
          py[b] -= my;
          pz[b] -= mz;
        }
      }
    }
  }

  // Screen x of a point: a little of its depth is shifted in, as if seen slightly from the side.
  function sx(k) {
    return px[k] + pz[k] * 0.42;
  }

  const L = (function () {
    const v = [-0.45, -0.35, 0.82];
    const m = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / m, v[1] / m, v[2] / m];
  })();
  const lit = new Float32Array(COLS * ROWS);

  function shade() {
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const i0 = Math.max(0, i - 1);
        const i1 = Math.min(COLS - 1, i + 1);
        const j0 = Math.max(0, j - 1);
        const j1 = Math.min(ROWS - 1, j + 1);
        const a = j * COLS + i0;
        const b = j * COLS + i1;
        const c = j0 * COLS + i;
        const d = j1 * COLS + i;
        const tx = px[b] - px[a];
        const ty = py[b] - py[a];
        const tz = pz[b] - pz[a];
        const ux = px[d] - px[c];
        const uy = py[d] - py[c];
        const uz = pz[d] - pz[c];
        let nx = ty * uz - tz * uy;
        let ny = tz * ux - tx * uz;
        let nz = tx * uy - ty * ux;
        const m = Math.hypot(nx, ny, nz) || 1;
        nx /= m;
        ny /= m;
        nz /= m;
        if (nz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        lit[j * COLS + i] = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      }
    }
  }

  function levelOf(value) {
    const v = Math.pow(Math.min(1, Math.max(0, (value - 0.25) / 0.75)), 1.3);
    return Math.min(3, Math.floor(v * 4.2));
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    accumulator += Math.min(dt, 0.05);
    const step = 1 / 60;
    let steps = 0;
    while (accumulator >= step && steps < 3) {
      simulate(step, time);
      accumulator -= step;
      steps++;
    }
    shade();

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    // The threads, gathered into buckets of one hue and one brightness, so each bucket is a single path.
    const bucketCount = (HUES.length + 1) * 4;
    const paths = [];
    for (let k = 0; k < bucketCount; k++) paths.push(new Path2D());

    function seg(i0, j0, i1, j1, hue) {
      const a = j0 * COLS + i0;
      const b = j1 * COLS + i1;
      const level = levelOf((lit[a] + lit[b]) * 0.5);
      const p = paths[hue * 4 + level];
      p.moveTo(sx(a), py[a]);
      p.lineTo(sx(b), py[b]);
    }
    for (let j = 0; j < ROWS; j++) {
      const accent = j % 9 === 4;
      for (let i = 0; i < COLS; i++) {
        if (j > lastRow[i]) continue;
        const hueCol = Math.min(HUES.length - 1, Math.floor((i / COLS) * HUES.length));
        if (i + 1 < COLS && j <= lastRow[i + 1]) seg(i, j, i + 1, j, accent ? HUES.length : hueCol);
        if (j + 1 <= lastRow[i]) seg(i, j, i, j + 1, hueCol);
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      for (let hue = 0; hue <= HUES.length; hue++) {
        const col = hue === HUES.length ? LIME : HUES[hue];
        for (let level = 0; level < 4; level++) {
          if (pass === 0 && level < 2) continue;
          const alpha = pass === 0 ? LEVEL_ALPHA[level] * 0.2 : LEVEL_ALPHA[level];
          ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + alpha + ')';
          ctx.lineWidth = pass === 0 ? 3.4 * unit : Math.max(0.8, 1.05 * unit);
          ctx.stroke(paths[hue * 4 + level]);
        }
      }
    }

    // The hem: the cut edge along the skyline, traced in a brighter line.
    ctx.beginPath();
    for (let i = 0; i < COLS; i++) {
      const k = lastRow[i] * COLS + i;
      if (i === 0) ctx.moveTo(sx(k), py[k]);
      else ctx.lineTo(sx(k), py[k]);
    }
    ctx.strokeStyle = 'rgba(255, 120, 220, 0.5)';
    ctx.lineWidth = 3.2 * unit;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 236, 250, 0.9)';
    ctx.lineWidth = Math.max(1, 1.3 * unit);
    ctx.stroke();

    // Snow: neon-white flakes on the same wind, drifting down and wrapping round the window.
    const dts = Math.min(dt, 0.05);
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.v * dts;
      f.x += (windX(f.x, f.y, time) * 0.2 + 6 * Math.sin(time * 0.8 + f.ph)) * dts * unit * 0.25;
      // Flakes near the pointer are swept gently aside.
      if (pointer.position) {
        const dx = f.x - pointer.position.x;
        const dy = f.y - pointer.position.y;
        const d2 = dx * dx + dy * dy;
        const r = 120 * unit;
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 1;
          const push = (1 - d / r) * 90 * unit * dts;
          f.x += (dx / d) * push;
          f.y += (dy / d) * push;
        }
      }
      if (f.y > h + 4) {
        f.y = -4;
        f.x = rng.range(0, w);
      }
      if (f.x < -4) f.x = w + 4;
      else if (f.x > w + 4) f.x = -4;
      const tw = 0.6 + 0.4 * Math.sin(time * 1.3 + f.ph);
      ctx.fillStyle = 'rgba(210, 255, 252,' + ((f.near ? 0.9 : 0.55) * tw).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.near ? f.r * 1.5 : f.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
