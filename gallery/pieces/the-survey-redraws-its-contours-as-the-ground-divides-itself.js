// The Survey Redraws Its Contours as the Ground Divides Itself: reaction diffusion read through
// marching squares. Two earlier pieces of the gallery each hold half of this one. The Plum Orchard
// runs a Gray-Scott reaction-diffusion simulation, two chemicals that feed and consume one another
// until spots swell, pinch in two and fill the sheet; but it only shades the field. The Deep Keeps
// Its Amber Shoals runs marching squares, which traces the contour lines of a field at chosen
// levels; but its field is passive noise. Here the live chemical field is surveyed as if it were
// ground. Every frame, marching squares walks the grid and traces six contour lines through the
// concentration of the chemical, so the map is never fixed: hills of chemical swell into rings,
// the rings pinch and divide as the spots do, and new drops open new nests of contours. Terracotta
// and sand lines on deep umber, inside a surveyor's border with ticks.
//
// New drops of chemical fall at intervals; the piece fades and restarts every 170 seconds.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 9150;
  const CELL_BUDGET = 90000;
  const THUMB_BUDGET = 30000;
  const STEPS_PER_FRAME = 2;
  const FEED = 0.039; // the rates at which spots grow, pinch and divide
  const KILL = 0.058;
  const DROP_EVERY = 5; // seconds between new drops, on average
  const LEVELS = [0.05, 0.1, 0.16, 0.22, 0.28, 0.34]; // the contour levels of the chemical

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const thumb = document.documentElement.classList.contains('is-thumb');
  const simulation = Gallery.createGrayScott({ feed: FEED, kill: KILL, seedRadiusMin: 2, seedRadiusMax: 4 });

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let glow = null;
  let glowCtx = null;
  let glowImage = null;
  let ground = null;
  let frame = null;
  let veil = null;
  let haloCanvas = null;
  let haloCtx = null;
  let nextDrop = 0;



  // Contour colour for a level: dark rust, terracotta, then sand.
  const STOPS = [
    [0.0, [128, 56, 40]],
    [0.5, [204, 104, 64]],
    [1.0, [242, 212, 156]],
  ];
  function levelColour(t) {
    const k = t < 0.5 ? 0 : 1;
    const a = STOPS[k];
    const b = STOPS[k + 1];
    const f = (t - a[0]) / (b[0] - a[0]);
    return [Gallery.lerp(a[1][0], b[1][0], f), Gallery.lerp(a[1][1], b[1][1], f), Gallery.lerp(a[1][2], b[1][2], f)];
  }

  function dropChemical(cx, cy, radius) {
    const dims = simulation.size();
    const u = simulation.u;
    const v = simulation.v;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = Gallery.wrap(y, dims.height) * dims.width + Gallery.wrap(x, dims.width);
        v[i] = 1;
        u[i] = 0.5;
      }
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Gallery.clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const grid = Gallery.gridForBudgetBySides(thumb ? THUMB_BUDGET : CELL_BUDGET, size, 2);
    gw = grid.width;
    gh = grid.height;
    const rng = Gallery.createRandom(seed);
    simulation.reset(gw, gh, rng, 0);
    for (let i = 0; i < 9; i++) {
      dropChemical(gw * rng.range(0.08, 0.92), gh * rng.range(0.1, 0.9), rng.range(2.5, 4.5));
    }
    nextDrop = DROP_EVERY * 0.6;

    const points = 2 * gw * gh;
    pointX = new Float32Array(points);
    pointY = new Float32Array(points);
    linkA = new Int32Array(points);
    linkB = new Int32Array(points);
    seenAt = new Int32Array(points);
    doneAt = new Int32Array(points);
    touched = new Int32Array(points);
    chain = new Int32Array(points);
    pass = 0;

    const pix = Gallery.createPixelBuffer(gw, gh);
    glow = pix.canvas;
    glowCtx = pix.ctx;
    glowImage = pix.image;

    haloCanvas = document.createElement('canvas');
    haloCanvas.width = Math.max(1, Math.round(ctx.canvas.width / 2));
    haloCanvas.height = Math.max(1, Math.round(ctx.canvas.height / 2));
    haloCtx = haloCanvas.getContext('2d');
    haloCtx.setTransform(haloCanvas.width / gw, 0, 0, haloCanvas.height / gh, 0, 0);

    ground = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      g.addColorStop(0, '#2a1812');
      g.addColorStop(0.6, '#170d0a');
      g.addColorStop(1, '#0a0605');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });

    // The surveyor's border: a neat line with ticks, and crosses at the corners.
    frame = Gallery.layer(ctx, function (c) {
      const m = 26 * unit;
      c.strokeStyle = 'rgba(232, 196, 142, 0.55)';
      c.lineWidth = 1.2 * unit;
      c.strokeRect(m, m, w - 2 * m, h - 2 * m);
      c.strokeRect(m - 6 * unit, m - 6 * unit, w - 2 * m + 12 * unit, h - 2 * m + 12 * unit);
      c.lineWidth = 1 * unit;
      const step = 40 * unit;
      for (let x = m + step; x < w - m; x += step) {
        const major = Math.round((x - m) / step) % 5 === 0;
        const t = (major ? 12 : 6) * unit;
        c.beginPath();
        c.moveTo(x, m);
        c.lineTo(x, m + t);
        c.moveTo(x, h - m);
        c.lineTo(x, h - m - t);
        c.stroke();
      }
      for (let y = m + step; y < h - m; y += step) {
        const major = Math.round((y - m) / step) % 5 === 0;
        const t = (major ? 12 : 6) * unit;
        c.beginPath();
        c.moveTo(m, y);
        c.lineTo(m + t, y);
        c.moveTo(w - m, y);
        c.lineTo(w - m - t, y);
        c.stroke();
      }
      c.strokeStyle = 'rgba(232, 196, 142, 0.8)';
      for (const [x, y] of [[m, m], [w - m, m], [m, h - m], [w - m, h - m]]) {
        c.beginPath();
        c.moveTo(x - 10 * unit, y);
        c.lineTo(x + 10 * unit, y);
        c.moveTo(x, y - 10 * unit);
        c.lineTo(x, y + 10 * unit);
        c.stroke();
      }
    });
    veil = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.4, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(6, 3, 2, 0.66)', w, h);
    });
  }

  // Marching squares over the chemical field. Corners in cell order tl, tr, br, bl; edges are
  // 0 top, 1 right, 2 bottom, 3 left. Points are in grid units.
  const SEGMENTS = [
    [], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], null, [[0, 2]], [[0, 3]],
    [[0, 3]], [[0, 2]], null, [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], [],
  ];
  const pa = { x: 0, y: 0 };
  const pb = { x: 0, y: 0 };

  function edgePoint(edge, level, x0, y0, tl, tr, br, bl, out) {
    let t;
    if (edge === 0) {
      t = (level - tl) / (tr - tl);
      out.x = x0 + t;
      out.y = y0;
    } else if (edge === 1) {
      t = (level - tr) / (br - tr);
      out.x = x0 + 1;
      out.y = y0 + t;
    } else if (edge === 2) {
      t = (level - bl) / (br - bl);
      out.x = x0 + t;
      out.y = y0 + 1;
    } else {
      t = (level - tl) / (bl - tl);
      out.x = x0;
      out.y = y0 + t;
    }
  }

  // The crossings of one level are joined into whole polylines before they are stroked. Every crossing
  // sits on a cell edge, so it has a number: 2 * (row * gw + column) for the edge running right from a
  // grid point, and one more for the edge running down. Each crossing has at most two neighbours, and
  // following them gives the contour line from end to end. One long line is far cheaper to stroke than
  // thousands of one-cell pieces, and covers exactly the same pixels.
  let pointX = null;
  let pointY = null;
  let linkA = null;
  let linkB = null;
  let seenAt = null;
  let doneAt = null;
  let touched = null;
  let chain = null;
  let touchedCount = 0;
  let pass = 0;

  function pointId(edge, i, j) {
    if (edge === 0) return 2 * (j * gw + i);
    if (edge === 1) return 2 * (j * gw + i + 1) + 1;
    if (edge === 2) return 2 * ((j + 1) * gw + i);
    return 2 * (j * gw + i) + 1;
  }

  function touch(id, edge, level, i, j, tl, tr, br, bl) {
    if (seenAt[id] === pass) return;
    seenAt[id] = pass;
    linkA[id] = -1;
    linkB[id] = -1;
    edgePoint(edge, level, i, j, tl, tr, br, bl, pa);
    pointX[id] = pa.x;
    pointY[id] = pa.y;
    touched[touchedCount++] = id;
  }

  function join(a, b) {
    if (linkA[a] === -1) linkA[a] = b;
    else linkB[a] = b;
    if (linkA[b] === -1) linkA[b] = a;
    else linkB[b] = a;
  }

  // Lays one line into `path`, and a coarser copy of it into `halo`, whose strokes are 4 to 6 px wide.
  // A cell is about 2.6 px, so a long line keeps every second point (a chord of 5 px on a curve that
  // bends over tens of pixels) and its halo every fourth; short lines, which are the first rings of a
  // new drop, keep every point so they stay round.
  function walk(path, halo, start) {
    let prev = -1;
    let cur = start;
    let length = 0;
    let closed = false;
    for (;;) {
      doneAt[cur] = pass;
      chain[length++] = cur;
      let next = linkA[cur];
      if (next === prev) next = linkB[cur];
      if (next === -1) break;
      if (next === start && prev !== -1) {
        closed = true;
        break;
      }
      if (doneAt[next] === pass) break;
      prev = cur;
      cur = next;
    }
    const long = length > 24;
    lay(path, length, long ? 2 : 1, closed);
    lay(halo, length, long ? 4 : 1, closed);
  }

  function lay(target, length, stride, closed) {
    target.moveTo(pointX[chain[0]], pointY[chain[0]]);
    let i = stride;
    for (; i < length; i += stride) target.lineTo(pointX[chain[i]], pointY[chain[i]]);
    if (closed) target.closePath();
    else if (i - stride !== length - 1) target.lineTo(pointX[chain[length - 1]], pointY[chain[length - 1]]);
  }

  function contour(path, halo, field, level) {
    pass++;
    touchedCount = 0;
    for (let j = 0; j < gh - 1; j++) {
      for (let i = 0; i < gw - 1; i++) {
        const k = j * gw + i;
        const tl = field[k];
        const tr = field[k + 1];
        const bl = field[k + gw];
        const br = field[k + gw + 1];
        const idx = (tl > level ? 8 : 0) | (tr > level ? 4 : 0) | (br > level ? 2 : 0) | (bl > level ? 1 : 0);
        if (idx === 0 || idx === 15) continue;
        let segs = SEGMENTS[idx];
        if (segs === null) {
          const centre = (tl + tr + br + bl) * 0.25 > level;
          if (idx === 5) segs = centre ? [[0, 3], [1, 2]] : [[0, 1], [2, 3]];
          else segs = centre ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
        }
        for (let s = 0; s < segs.length; s++) {
          const ea = segs[s][0];
          const eb = segs[s][1];
          const ida = pointId(ea, i, j);
          const idb = pointId(eb, i, j);
          touch(ida, ea, level, i, j, tl, tr, br, bl);
          touch(idb, eb, level, i, j, tl, tr, br, bl);
          join(ida, idb);
        }
      }
    }
    // Open lines first, from one of their two ends; what is left are closed loops.
    for (let t = 0; t < touchedCount; t++) {
      const id = touched[t];
      if (doneAt[id] !== pass && linkB[id] === -1) walk(path, halo, id);
    }
    for (let t = 0; t < touchedCount; t++) {
      const id = touched[t];
      if (doneAt[id] !== pass) walk(path, halo, id);
    }
  }

  function draw(ctx, size, dt, time) {
    if (time >= nextDrop) {
      dropChemical(random.range(0.06, 0.94) * gw, random.range(0.08, 0.92) * gh, random.range(2.5, 4.5));
      nextDrop = time + random.range(0.6, 1.4) * DROP_EVERY;
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) simulation.step();
    const v = simulation.v;

    // The ground beneath: the field itself, as a faint warm wash.
    const data = glowImage.data;
    for (let k = 0; k < gw * gh; k++) {
      const a = Gallery.smoothstep(0.04, 0.4, v[k]) * 0.5;
      const o = k * 4;
      data[o] = Gallery.lerp(8, 112, a);
      data[o + 1] = Gallery.lerp(4, 52, a);
      data[o + 2] = Gallery.lerp(3, 34, a);
      data[o + 3] = 255;
    }
    glowCtx.putImageData(glowImage, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(glow, 0, 0, size.width, size.height);

    // The survey: six contour lines, traced fresh every frame.
    const sx = size.width / gw;
    const sy = size.height / gh;
    // The wide faint halos are laid on a canvas of half the size and added over the window; the thin
    // bright lines are drawn on the window itself.
    haloCtx.clearRect(0, 0, gw, gh);
    haloCtx.lineCap = 'round';
    haloCtx.lineJoin = 'round';
    haloCtx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.scale(sx, sy);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';
    for (let L = 0; L < LEVELS.length; L++) {
      const path = new Path2D();
      const halo = new Path2D();
      contour(path, halo, v, LEVELS[L]);
      const c = levelColour(L / (LEVELS.length - 1));
      const major = L % 2 === 1;
      haloCtx.strokeStyle = 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',0.1)';
      haloCtx.lineWidth = (major ? 6 : 4.4) * unit / sx;
      haloCtx.stroke(halo);
      ctx.strokeStyle = 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (major ? 0.95 : 0.7) + ')';
      ctx.lineWidth = (major ? 1.6 : 0.95) * unit / sx;
      ctx.stroke(path);
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(haloCanvas, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
    ctx.drawImage(frame, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 170, // seconds before the survey fades and the ground seeds itself again
  });
})();
