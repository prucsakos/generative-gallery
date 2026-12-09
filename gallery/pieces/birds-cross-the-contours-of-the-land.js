// Birds Cross the Contours of the Land: marching squares over a drifting noise
// field, read as the contours of a land seen from above, with birds migrating
// across it. The contour lines are warm earth tones. A flock of small birds
// glides over the land, each steered by the field itself, so the flock follows
// the grain of the terrain as it travels.
(function () {
  'use strict';

  const DEFAULT_SEED = 3030;
  const BACKGROUND = '#f1e7d2';
  const EARTH = ['#8c4a32', '#b5793f', '#c8674a', '#e0a46b', '#6b5a3a'];
  const BIRD = '#3f3328';
  const CELLS_ACROSS = 72;
  const LEVELS = [0.36, 0.44, 0.52, 0.6, 0.68];
  const NOISE_SCALE = 1 / 240;
  const DRIFT_SPEED = 0.02; // how fast the land changes, per second
  const OCTAVES = 3;
  const BIRD_COUNT = 40;
  const BIRD_SPEED = 26; // pixels per second
  const BIRD_SIZE = 4.5;

  // Add ?seed=<number> to the URL for a different land and flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;
  let birds = [];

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

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    sizeContourBuffers(cols, rows);
    birds = [];
    for (let i = 0; i < BIRD_COUNT; i++) {
      birds.push({
        u: random.next(),
        v: random.next(),
        size: BIRD_SIZE * random.range(0.8, 1.2),
      });
    }
  }

  // Samples the land at every grid point, drifting slowly over time.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = noise(
          i * cell * NOISE_SCALE,
          j * cell * NOISE_SCALE + time * DRIFT_SPEED
        );
      }
    }
  }

  // The direction a bird travels at a point: along the land's contours, which
  // the field's own value sets.
  function headingAt(x, y, time) {
    return noise(x * NOISE_SCALE, y * NOISE_SCALE + time * DRIFT_SPEED) * Math.PI * 4;
  }

  const drawBird = (ctx, x, y, heading, size) => Gallery.drawChevron(ctx, x, y, heading, size);

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVELS.length; k++) {
      const path = contourPath(corners, cols, rows, cell, LEVELS[k]);
      ctx.strokeStyle = EARTH[k % EARTH.length];
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 4;
      ctx.stroke(path);
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.2;
      ctx.stroke(path);
    }

    // The birds fly along the land, and wrap at the edges of the window.
    ctx.strokeStyle = BIRD;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.9;
    for (const bird of birds) {
      const x = bird.u * size.width;
      const y = bird.v * size.height;
      const heading = headingAt(x, y, time);
      bird.u = (bird.u + (Math.cos(heading) * BIRD_SPEED * dt) / size.width + 1) % 1;
      bird.v = (bird.v + (Math.sin(heading) * BIRD_SPEED * dt) / size.height + 1) % 1;
      drawBird(ctx, x, y, heading, bird.size);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
