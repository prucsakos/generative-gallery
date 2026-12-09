// The Scarf Folds Its Copper Light in Slow Air: marching squares over a noise field, read
// as a silk scarf in slow air, in burgundy and plum with brushed copper. The field is
// sampled on a grid and marching squares traces the lines where it crosses each of many
// levels, so the lines lie close together like the folds of cloth. The coordinates are
// stretched and turned along a slow diagonal and warped by a second noise, so the folds
// run in long drapes, and the field drifts so the drapes slide and ripple. The low
// folds are broad plum and burgundy lines, and the high folds are fine brushed copper.
(function () {
  'use strict';

  const DEFAULT_SEED = 3318;
  const GROUND_TOP = '#2a0f22';
  const GROUND_BOTTOM = '#140812';
  const CELLS_ACROSS = 80; // grid cells across the shorter side of the window
  const LEVELS = 16; // contour lines
  const LOW = 0.2; // the field's range that carries the lines
  const HIGH = 0.8;
  const STRETCH_ALONG = 1 / 640; // noise per pixel along the drape: long folds
  const STRETCH_ACROSS = 1 / 175; // noise per pixel across the drape: folds close together
  const TURN = (-24 * Math.PI) / 180; // the direction of the drape
  const WARP_SCALE = 1 / 520;
  const WARP_STRENGTH = 0.9; // how far the second noise bends the folds, in noise units
  const DRIFT = 0.012; // how fast the field moves, per second
  const OCTAVES = 3;
  // From the low folds to the high ones: burgundy, plum, rose, then copper.
  const SILK = ['#4a0f27', '#6d1a3a', '#7b2c63', '#9a4366', '#c0745a', '#e0a06a', '#f2c68c'];
  const COPPER_FROM = 0.62; // levels above this share are drawn as fine copper

  // Add ?seed=<number> to the URL for a different scarf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);
  const warp = Gallery.createLayeredNoise(random, 2);
  const turnCos = Math.cos(TURN);
  const turnSin = Math.sin(TURN);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;
  let colours = [];
  let ground = null; // the dark ground, painted once per size

  // Paints `paint` once into a canvas the size of the window's pixels. Copying that canvas
  // each frame costs far less than filling a gradient over the whole window every frame.
  function paintOnce(ctx, size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c, size);
    return canvas;
  }

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    ground = paintOnce(ctx, size, function (c) {
      Gallery.fillLinearSky(c, size, GROUND_TOP, GROUND_BOTTOM);
    });
    colours = [];
    for (let k = 0; k < LEVELS; k++) {
      colours.push(Gallery.paletteAt(SILK, k / (LEVELS - 1)));
    }
  }

  // Samples the field: the position is turned and stretched along the drape, bent by a
  // second noise, and moved slowly through the noise by the time.
  function sampleField(time) {
    const drift = time * DRIFT;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const px = i * cell;
        const py = j * cell;
        const along = (px * turnCos - py * turnSin) * STRETCH_ALONG;
        const across = (px * turnSin + py * turnCos) * STRETCH_ACROSS;
        const bend = (warp(px * WARP_SCALE + drift * 1.7, py * WARP_SCALE) - 0.5) * WARP_STRENGTH;
        corners[j * (cols + 1) + i] = noise(along + drift, across + bend + drift * 0.6);
      }
    }
  }

  // Contour lines joined into long paths. Gallery.strokeContourLevel strokes every cell's
  // piece of line as its own short path, and a round cap on each piece costs a great deal
  // at this many lines. Here the pieces are linked end to end through the cell edges they
  // share, so each line is one path with round joins: the same shape, for far less work.
  // Edges are numbered: the horizontal edge on grid line j between corners i and i + 1 is
  // j * cols + i, and the vertical edge on grid line i between rows j and j + 1 comes after
  // all of those, at horizontalEdges + j * (cols + 1) + i.
  const contour = { size: 0, x: null, y: null, a: null, b: null, seen: null, used: null, count: 0 };

  function contourStorage(cols, rows) {
    const size = (rows + 1) * cols + rows * (cols + 1);
    if (contour.size !== size) {
      contour.size = size;
      contour.x = new Float64Array(size);
      contour.y = new Float64Array(size);
      contour.a = new Int32Array(size).fill(-1);
      contour.b = new Int32Array(size).fill(-1);
      contour.seen = new Uint8Array(size);
      contour.used = new Int32Array(size);
    }
    contour.count = 0;
  }

  // The cases of marching squares: which edges (0 top, 1 right, 2 bottom, 3 left) each
  // corner pattern joins. The two saddle cases (null) are settled by the centre value.
  const EDGES_BY_CASE = [
    [], [[3, 2]], [[2, 1]], [[3, 1]],
    [[0, 1]], null, [[0, 2]], [[0, 3]],
    [[0, 3]], [[0, 2]], null, [[0, 1]],
    [[3, 1]], [[1, 2]], [[3, 2]], [],
  ];

  // Records where the level crosses one edge of a cell, the first time that edge is met.
  function cross(id, edge, x0, y0, a, b, c, d, level, cell) {
    if (contour.a[id] !== -1 || contour.b[id] !== -1) return;
    if (edge === 0) {
      contour.x[id] = x0 + ((level - a) / (b - a)) * cell;
      contour.y[id] = y0;
    } else if (edge === 1) {
      contour.x[id] = x0 + cell;
      contour.y[id] = y0 + ((level - b) / (c - b)) * cell;
    } else if (edge === 2) {
      contour.x[id] = x0 + ((level - d) / (c - d)) * cell;
      contour.y[id] = y0 + cell;
    } else {
      contour.x[id] = x0;
      contour.y[id] = y0 + ((level - a) / (d - a)) * cell;
    }
    contour.used[contour.count++] = id;
  }

  function link(from, to) {
    if (contour.a[from] === -1) contour.a[from] = to;
    else contour.b[from] = to;
  }

  // Follows one line from edge `start` along its links, adding it to the path.
  function follow(ctx, start) {
    ctx.moveTo(contour.x[start], contour.y[start]);
    contour.seen[start] = 1;
    let previous = -1;
    let current = start;
    for (;;) {
      const next = contour.a[current] !== previous ? contour.a[current] : contour.b[current];
      if (next < 0) return;
      if (contour.seen[next]) {
        if (next === start) ctx.closePath();
        return;
      }
      ctx.lineTo(contour.x[next], contour.y[next]);
      contour.seen[next] = 1;
      previous = current;
      current = next;
    }
  }

  function strokeContour(ctx, corners, cols, rows, cell, level) {
    contourStorage(cols, rows);
    const horizontal = (rows + 1) * cols;
    for (let j = 0; j < rows; j++) {
      const top = j * (cols + 1);
      const bottom = (j + 1) * (cols + 1);
      for (let i = 0; i < cols; i++) {
        const a = corners[top + i];
        const b = corners[top + i + 1];
        const c = corners[bottom + i + 1];
        const d = corners[bottom + i];
        const caseIndex = (a >= level ? 8 : 0) + (b >= level ? 4 : 0) + (c >= level ? 2 : 0) + (d >= level ? 1 : 0);
        let pairs = EDGES_BY_CASE[caseIndex];
        if (pairs === null) {
          const joined = (a + b + c + d) / 4 >= level;
          if (caseIndex === 5) {
            pairs = joined ? [[0, 3], [1, 2]] : [[0, 1], [2, 3]];
          } else {
            pairs = joined ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
          }
        }
        if (pairs.length === 0) continue;
        const x0 = i * cell;
        const y0 = j * cell;
        for (let k = 0; k < pairs.length; k++) {
          const e0 = pairs[k][0];
          const e1 = pairs[k][1];
          const id0 = edgeId(e0, i, j, cols, horizontal);
          const id1 = edgeId(e1, i, j, cols, horizontal);
          cross(id0, e0, x0, y0, a, b, c, d, level, cell);
          cross(id1, e1, x0, y0, a, b, c, d, level, cell);
          link(id0, id1);
          link(id1, id0);
        }
      }
    }

    ctx.beginPath();
    // Open lines first, from their ends at the window's edge, then the closed loops.
    for (let n = 0; n < contour.count; n++) {
      const id = contour.used[n];
      if (!contour.seen[id] && contour.b[id] === -1) follow(ctx, id);
    }
    for (let n = 0; n < contour.count; n++) {
      const id = contour.used[n];
      if (!contour.seen[id]) follow(ctx, id);
    }
    ctx.stroke();

    // Clear only the edges this level touched, ready for the next.
    for (let n = 0; n < contour.count; n++) {
      const id = contour.used[n];
      contour.a[id] = -1;
      contour.b[id] = -1;
      contour.seen[id] = 0;
    }
  }

  function edgeId(edge, i, j, cols, horizontal) {
    if (edge === 0) return j * cols + i;
    if (edge === 2) return (j + 1) * cols + i;
    if (edge === 1) return horizontal + j * (cols + 1) + i + 1;
    return horizontal + j * (cols + 1) + i;
  }

  function draw(ctx, size, dt, time) {
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVELS; k++) {
      const share = k / (LEVELS - 1);
      const level = LOW + (HIGH - LOW) * share;
      const copper = share >= COPPER_FROM;
      ctx.strokeStyle = colours[k];
      if (copper) {
        // Brushed copper: a soft warm glow under a fine bright line. Every other line
        // has the glow, which keeps the cost down.
        if (k % 2 === 0) {
          ctx.globalAlpha = 0.14;
          ctx.lineWidth = 4.5;
          strokeContour(ctx, corners, cols, rows, cell, level);
        }
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 0.9;
      } else {
        // Silk: a broad soft line with a darker shadow beside it.
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.2 - 0.8 * share;
      }
      strokeContour(ctx, corners, cols, rows, cell, level);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
