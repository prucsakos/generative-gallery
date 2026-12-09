// Ivory Ridges March Before the Indigo Wind: a cellular automaton, read as desert dunes in
// the wind, in ivory lines on deep indigo. The ground is a grid of cells, and each cell holds
// a stack of sand slabs. On every step a slab is picked at random, lifted off its stack and
// carried a few cells downwind, where it drops onto a stack with a chance that grows with
// that stack's height, so heaps gather more sand. A slab in the lee of a taller stack is
// sheltered and stays put, and a stack that grows too steep over its neighbour sheds a slab
// down the slope. From these local rules, ripples and dunes form and march slowly downwind.
// The height of the sand is drawn as ivory contour lines on deep indigo, like a survey map.
// Slabs move at a fixed rate per second rather than per frame, so the dunes march at the
// same pace at any refresh rate, in finer steps the faster the screen.
(function () {
  'use strict';

  const DEFAULT_SEED = 2718;
  const INDIGO_TOP = '#171046';
  const INDIGO_BOTTOM = '#0a0630';
  const IVORY = [244, 236, 214];
  const COLUMNS = 150; // cells across the longer side of the window
  const HOP = 4; // cells a slab is carried each hop, downwind (to the right)
  const EVENTS_PER_SECOND = 0.35 * 60; // slab moves per second, as a share of the cells: 0.35 a frame at 60 Hz, as tuned
  const START_HEIGHT = 8; // slabs in each stack at the start
  const START_SPREAD = 1; // how much the first stacks differ at random
  const WAVES = 4; // ripples across the window at the start
  const WAVE_HEIGHT = 3; // how tall those first ripples are
  const STEEP = 2; // a stack this much higher than a neighbour sheds a slab to it
  const LEVEL_STEP = 1.1; // height between neighbouring contour lines
  const LEVELS_EACH_SIDE = 8;
  const BOLD_EVERY = 4; // every this many lines is drawn bolder, like an index contour

  // Add ?seed=<number> to the URL for a different stretch of desert.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let cols = 0;
  let rows = 0;
  let cell = 1;
  let height = null; // slabs in each stack
  let smooth = null; // the height field at the grid corners, softened for the contours
  let mean = START_HEIGHT;
  const eventTicker = Gallery.createTicker(60);
  let ground = null; // the indigo ground, painted once per size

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
    cell = Math.max(size.width, size.height) / COLUMNS;
    cols = Math.max(24, Math.round(size.width / cell));
    rows = Math.max(24, Math.round(size.height / cell));
    height = new Int16Array(cols * rows);
    for (let i = 0; i < height.length; i++) {
      const x = i % cols;
      const y = Math.floor(i / cols);
      // Gentle ripples to begin with, bent a little along their length, plus a little chance.
      const ripple = Math.sin(((x + 6 * Math.sin(y * 0.21)) / cols) * Math.PI * 2 * WAVES);
      height[i] = START_HEIGHT + Math.round(WAVE_HEIGHT * ripple + random.range(-START_SPREAD, START_SPREAD));
    }
    smooth = new Float32Array((cols + 1) * (rows + 1));
    mean = START_HEIGHT;
    eventTicker.reset();
    ground = paintOnce(ctx, size, function (c) {
      Gallery.fillLinearSky(c, size, INDIGO_TOP, INDIGO_BOTTOM);
    });
  }

  function at(x, y) {
    return height[Gallery.wrap(y, rows) * cols + Gallery.wrap(x, cols)];
  }

  // Lets a stack shed a slab to a lower neighbour when it stands too steeply above it.
  function relax(x, y) {
    for (let pass = 0; pass < 3; pass++) {
      const here = at(x, y);
      let lowest = -1;
      let drop = STEEP;
      const nx = [x - 1, x + 1, x, x];
      const ny = [y, y, y - 1, y + 1];
      for (let k = 0; k < 4; k++) {
        const d = here - at(nx[k], ny[k]);
        if (d > drop) {
          drop = d;
          lowest = k;
        }
      }
      if (lowest < 0) return;
      height[Gallery.wrap(y, rows) * cols + Gallery.wrap(x, cols)]--;
      height[Gallery.wrap(ny[lowest], rows) * cols + Gallery.wrap(nx[lowest], cols)]++;
      x = nx[lowest];
      y = ny[lowest];
    }
  }

  // One slab moves: lifted from a random stack unless it is sheltered, carried downwind,
  // and dropped where the chance is highest on tall stacks.
  function moveSlab() {
    let x = Math.floor(random.next() * cols);
    let y = Math.floor(random.next() * rows);
    const here = at(x, y);
    if (here <= 0) return;
    // In the lee of a taller stack the wind does not reach.
    for (let k = 1; k <= 3; k++) {
      if (at(x - k, y) - here > k + 1) return;
    }
    height[y * cols + x]--;

    let px = x;
    let py = y;
    for (let hop = 0; hop < 12; hop++) {
      px += HOP;
      if (random.next() < 0.6) py += random.next() < 0.5 ? -1 : 1;
      const there = at(px, py);
      // Taller stacks hold more, so heaps gather sand; the chance runs from 0.35 to 0.8.
      const chance = Math.min(0.8, Math.max(0.35, 0.5 + 0.025 * (there - mean)));
      if (random.next() < chance) break;
    }
    height[Gallery.wrap(py, rows) * cols + Gallery.wrap(px, cols)]++;
    relax(x, y);
    relax(px, py);
  }

  // Softens the heights into a field at the grid corners, which the contours are traced on.
  function soften() {
    let total = 0;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const v = (at(i - 1, j - 1) + at(i, j - 1) + at(i - 1, j) + at(i, j)) * 0.25;
        smooth[j * (cols + 1) + i] = v;
        total += v;
      }
    }
    mean = total / smooth.length;
    // A few more passes of averaging, so single stray slabs do not draw tiny loops.
    for (let pass = 0; pass < 3; pass++) {
      for (let j = 1; j < rows; j++) {
        for (let i = 1; i < cols; i++) {
          const k = j * (cols + 1) + i;
          smooth[k] = smooth[k] * 0.5 + (smooth[k - 1] + smooth[k + 1] + smooth[k - cols - 1] + smooth[k + cols + 1]) * 0.125;
        }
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
    // The moves due this frame, with the remainder carried to the next.
    const events = eventTicker.count(cols * rows * EVENTS_PER_SECOND, dt);
    for (let e = 0; e < events; e++) moveSlab();
    soften();

    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = -LEVELS_EACH_SIDE; k <= LEVELS_EACH_SIDE; k++) {
      const bold = k % BOLD_EVERY === 0;
      ctx.strokeStyle = 'rgba(' + IVORY[0] + ', ' + IVORY[1] + ', ' + IVORY[2] + ', ' + (bold ? 0.95 : 0.6) + ')';
      ctx.lineWidth = bold ? 1.6 : 0.9;
      strokeContour(ctx, smooth, cols, rows, cell, mean + k * LEVEL_STEP);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
