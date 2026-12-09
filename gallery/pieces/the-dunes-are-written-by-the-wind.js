// The Dunes Are Written by the Wind: marching squares over a noise field that
// is stretched sideways, so its contour lines read as the ridges of desert
// dunes. The field drifts slowly with the wind, and each ridge moves across the
// window as the dunes migrate. Each contour is one neon line on near-black, with
// a soft glow beneath it. Marching squares traces where the field crosses a
// set of levels, so each line is a true contour of the land.
(function () {
  'use strict';

  const DEFAULT_SEED = 4444;
  const BACKGROUND = '#07080c';
  const NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000'];
  const CELLS_ACROSS = 72; // grid cells across the shorter side
  const LEVEL_START = 0.3;
  const LEVEL_STEP = 0.05;
  const LEVEL_COUNT = 9;
  const OCTAVES = 3;
  const STRETCH_X = 0.0022; // small x frequency, so the ridges run long and sideways
  const STRETCH_Y = 0.0075; // larger y frequency, so the ridges are closely spaced
  const WIND_SPEED = 0.012; // how fast the dunes drift across the window, per second

  // Add ?seed=<number> to the URL for a different sea of dunes.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;

  // Marching squares, with the little segments joined into long lines. The
  // shared helper strokes every cell's segment as its own piece, each with two
  // round caps, which is slow to draw at full screen. Here each crossing is keyed
  // by the grid edge it lies on, so the two segments that meet at an edge are
  // joined, and each contour is one polyline. With round caps and joins the
  // stroke covers the same pixels.
  const EDGES_BY_CASE = [
    [], [[3, 2]], [[2, 1]], [[3, 1]],
    [[0, 1]], null, [[0, 2]], [[0, 3]],
    [[0, 3]], [[0, 2]], null, [[0, 1]],
    [[3, 1]], [[1, 2]], [[3, 2]], [],
  ];
  let edgeX = null; // crossing point on each grid edge
  let edgeY = null;
  let linkA = null; // the up to two segments that touch each grid edge
  let linkB = null;
  let segFrom = null; // each segment's two grid edges
  let segTo = null;
  let segUsed = null;

  function sizeContourBuffers(cols, rows) {
    const edges = 2 * (cols + 1) * (rows + 1);
    edgeX = new Float32Array(edges);
    edgeY = new Float32Array(edges);
    linkA = new Int32Array(edges);
    linkB = new Int32Array(edges);
    segFrom = new Int32Array(cols * rows * 2);
    segTo = new Int32Array(cols * rows * 2);
    segUsed = new Uint8Array(cols * rows * 2);
  }

  // Grid edge id of edge `e` (0 top, 1 right, 2 bottom, 3 left) of the cell whose
  // top-left corner is corner k. Edge 2k is the top edge of corner k's cell, and
  // 2k + 1 its left edge.
  function edgeId(e, k, cols) {
    if (e === 0) return 2 * k;
    if (e === 1) return 2 * (k + 1) + 1;
    if (e === 2) return 2 * (k + cols + 1);
    return 2 * k + 1;
  }

  function crossing(e, x0, y0, a, b, c, d, level, cell, id) {
    if (e === 0) {
      edgeX[id] = x0 + ((level - a) / (b - a)) * cell;
      edgeY[id] = y0;
    } else if (e === 1) {
      edgeX[id] = x0 + cell;
      edgeY[id] = y0 + ((level - b) / (c - b)) * cell;
    } else if (e === 2) {
      edgeX[id] = x0 + ((level - d) / (c - d)) * cell;
      edgeY[id] = y0 + cell;
    } else {
      edgeX[id] = x0;
      edgeY[id] = y0 + ((level - a) / (d - a)) * cell;
    }
  }

  function link(id, s) {
    if (linkA[id] < 0) linkA[id] = s;
    else linkB[id] = s;
  }

  // Follows segments from grid edge `id`, starting along segment s, adding the
  // points to the path until the line ends or closes.
  function follow(path, id, s) {
    while (s >= 0 && !segUsed[s]) {
      segUsed[s] = 1;
      id = segFrom[s] === id ? segTo[s] : segFrom[s];
      path.lineTo(edgeX[id], edgeY[id]);
      s = linkA[id] === s ? linkB[id] : linkA[id];
    }
  }

  // Builds one level's contour as a path of joined polylines.
  function contourPath(corners, cols, rows, cell, level) {
    linkA.fill(-1);
    linkB.fill(-1);
    let count = 0;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * (cols + 1) + i;
        const a = corners[k];
        const b = corners[k + 1];
        const c = corners[k + cols + 2];
        const d = corners[k + cols + 1];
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
        for (let p = 0; p < pairs.length; p++) {
          const from = edgeId(pairs[p][0], k, cols);
          const to = edgeId(pairs[p][1], k, cols);
          crossing(pairs[p][0], i * cell, j * cell, a, b, c, d, level, cell, from);
          crossing(pairs[p][1], i * cell, j * cell, a, b, c, d, level, cell, to);
          segFrom[count] = from;
          segTo[count] = to;
          segUsed[count] = 0;
          link(from, count);
          link(to, count);
          count++;
        }
      }
    }

    const path = new Path2D();
    // Open lines first, from an end that touches only one segment, then the closed loops.
    for (let s = 0; s < count; s++) {
      if (segUsed[s]) continue;
      const from = segFrom[s];
      const to = segTo[s];
      if (linkB[from] < 0) {
        path.moveTo(edgeX[from], edgeY[from]);
        follow(path, from, s);
      } else if (linkB[to] < 0) {
        path.moveTo(edgeX[to], edgeY[to]);
        follow(path, to, s);
      }
    }
    for (let s = 0; s < count; s++) {
      if (segUsed[s]) continue;
      path.moveTo(edgeX[segFrom[s]], edgeY[segFrom[s]]);
      follow(path, segFrom[s], s);
    }
    return path;
  }

  // The soft glow under the lines is drawn into its own layer at half the resolution, then laid
  // over the background: a 6 pixel glow loses nothing at half resolution, and stroking it at
  // full size was most of the cost on a 2560x1440 screen (30 instead of 60 frames a second).
  let glow = null;

  function setup(ctx, size) {
    glow = Gallery.createPixelBuffer(Math.max(1, Math.ceil(size.width / 2)), Math.max(1, Math.ceil(size.height / 2)));
    glow.ctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    sizeContourBuffers(cols, rows);
  }

  // Samples the field at every grid point. The wind shifts it sideways over time.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = field(
          i * cell * STRETCH_X + time * WIND_SPEED,
          j * cell * STRETCH_Y
        );
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    sampleField(time);

    const g = glow.ctx;
    g.clearRect(0, 0, size.width, size.height);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const paths = [];
    for (let k = 0; k < LEVEL_COUNT; k++) {
      const level = LEVEL_START + k * LEVEL_STEP;
      paths.push(contourPath(corners, cols, rows, cell, level));
      // A soft glow beneath every other line, twice as strong to make up.
      if (k % 2 === 0) {
        g.strokeStyle = NEON[k % NEON.length];
        g.globalAlpha = 0.3;
        g.lineWidth = 6;
        g.stroke(paths[k]);
      }
    }
    ctx.drawImage(glow.canvas, 0, 0, size.width, size.height);

    // Then the lines themselves, at full resolution, over the glow.
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.3;
    for (let k = 0; k < LEVEL_COUNT; k++) {
      ctx.strokeStyle = NEON[k % NEON.length];
      ctx.stroke(paths[k]);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
