// Blue Traffic Hums Through the Sleeping Grid: a cellular automaton, read as a city seen from above
// at night, in deep blues with one warm accent. Every street lane is a row of cells, and each
// cell holds a car or is empty. All the cars follow four local rules at every step: speed up if
// the road ahead is clear, never run into the car in front, and now and then, without reason,
// slow down. From these rules alone, jams gather and dissolve as waves that travel backward
// along the lane. The cars are pale blue lights between blocks of dark blue, with a few windows
// glowing in the blocks, and the cars of the one great boulevard, the only warm thing in the
// city, are amber.
(function () {
  'use strict';

  const DEFAULT_SEED = 4488;
  const GROUND = '#040818';
  const BLOCK = '#0a1538';
  const BLOCK_EDGE = 'rgba(46, 78, 160, 0.35)';
  const ROAD = '#070e27';
  const CAR = [138, 176, 255];
  const AMBER = [255, 178, 84];
  const CELL = 6; // pixels per cell along a lane
  const HORIZONTAL_ROADS = 5;
  const VERTICAL_ROADS = 8;
  const BOULEVARD = 2; // which horizontal road is the amber one
  const DENSITY = 0.16; // share of cells holding a car at the start
  const SPEED_LIMIT = 3; // cells per step a car can travel
  const SLOW_CHANCE = 0.3; // chance a car slows for no reason, each step
  const STEP_TIME = 0.2; // seconds per step of the automaton
  const LANE_OFFSET = 4; // pixels each lane lies from the middle of its road
  const WINDOWS = 26; // lit windows in each block

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let lanes = [];
  let blocks = [];
  let windows = [];
  let sinceStep = 0;
  let rows = [];
  let cols = [];

  // A lane is a ring of cells with cars on it: { vertical, at, direction, length, cars }, where each
  // car holds its cell, speed, and the cell it was in at the last step, for smooth drawing.
  function makeLane(vertical, at, direction, length, amber) {
    const cars = [];
    const count = Math.round(length * DENSITY);
    const used = new Set();
    while (cars.length < count) {
      const cell = Math.floor(random.next() * length);
      if (used.has(cell)) continue;
      used.add(cell);
      cars.push({ cell: cell, prev: cell, speed: Math.floor(random.next() * (SPEED_LIMIT + 1)) });
    }
    cars.sort(function (a, b) {
      return a.cell - b.cell;
    });
    return { vertical: vertical, at: at, direction: direction, length: length, cars: cars, amber: amber };
  }

  function setup(ctx, size) {
    rows = [];
    cols = [];
    for (let i = 0; i < HORIZONTAL_ROADS; i++) rows.push(((i + 1) * size.height) / (HORIZONTAL_ROADS + 1));
    for (let j = 0; j < VERTICAL_ROADS; j++) cols.push(((j + 1) * size.width) / (VERTICAL_ROADS + 1));

    lanes = [];
    const across = Math.round(size.width / CELL);
    const down = Math.round(size.height / CELL);
    for (let i = 0; i < HORIZONTAL_ROADS; i++) {
      lanes.push(makeLane(false, rows[i] - LANE_OFFSET, 1, across, i === BOULEVARD));
      lanes.push(makeLane(false, rows[i] + LANE_OFFSET, -1, across, i === BOULEVARD));
    }
    for (let j = 0; j < VERTICAL_ROADS; j++) {
      lanes.push(makeLane(true, cols[j] - LANE_OFFSET, 1, down, false));
      lanes.push(makeLane(true, cols[j] + LANE_OFFSET, -1, down, false));
    }

    // The blocks between the roads, each with a scatter of lit windows.
    const rng = Gallery.createRandom(seed + 9);
    const xs = [0].concat(cols, [size.width]);
    const ys = [0].concat(rows, [size.height]);
    blocks = [];
    windows = [];
    for (let j = 0; j < xs.length - 1; j++) {
      for (let i = 0; i < ys.length - 1; i++) {
        const x0 = xs[j] + 11;
        const x1 = xs[j + 1] - 11;
        const y0 = ys[i] + 11;
        const y1 = ys[i + 1] - 11;
        if (x1 - x0 < 8 || y1 - y0 < 8) continue;
        blocks.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
        for (let k = 0; k < WINDOWS; k++) {
          windows.push({ x: rng.range(x0 + 3, x1 - 3), y: rng.range(y0 + 3, y1 - 3), phase: rng.range(0, 6.28), warm: false });
        }
      }
    }
    // One warm window is the only amber point among the blocks.
    if (windows.length) windows[Math.floor(rng.range(0, windows.length))].warm = true;
    sinceStep = 0;
  }

  // One step of the automaton on a lane: cars speed up, keep clear of the one ahead, and slow at random.
  function stepLane(lane) {
    const cars = lane.cars;
    const n = cars.length;
    for (let i = 0; i < n; i++) {
      const car = cars[i];
      const ahead = cars[(i + 1) % n];
      let gap = ahead.cell - car.cell - 1;
      if (gap < 0) gap += lane.length;
      let v = Math.min(car.speed + 1, SPEED_LIMIT);
      v = Math.min(v, gap);
      if (v > 0 && random.next() < SLOW_CHANCE) v -= 1;
      car.speed = v;
    }
    for (let i = 0; i < n; i++) {
      const car = cars[i];
      car.prev = car.cell;
      car.cell = (car.cell + car.speed) % lane.length;
    }
    // Cars may have passed the end of the ring, so keep them in order.
    cars.sort(function (a, b) {
      return a.cell - b.cell;
    });
  }

  function rgba(c, alpha) {
    return 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    sinceStep += dt;
    while (sinceStep >= STEP_TIME) {
      for (const lane of lanes) stepLane(lane);
      sinceStep -= STEP_TIME;
    }
    const blend = sinceStep / STEP_TIME;

    Gallery.fillBackground(ctx, size, GROUND);

    // Roads, then the blocks between them.
    ctx.fillStyle = ROAD;
    for (const y of rows) ctx.fillRect(0, y - 10, size.width, 20);
    for (const x of cols) ctx.fillRect(x - 10, 0, 20, size.height);
    ctx.fillStyle = BLOCK;
    ctx.strokeStyle = BLOCK_EDGE;
    ctx.lineWidth = 1;
    for (const b of blocks) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    }

    // Windows lit in the blocks, each brightening and dimming slowly.
    for (const w of windows) {
      const glow = 0.25 + 0.2 * Math.sin(time * 0.4 + w.phase);
      ctx.fillStyle = w.warm ? rgba(AMBER, 0.95) : rgba(CAR, glow * 0.6);
      ctx.fillRect(w.x, w.y, w.warm ? 2.4 : 1.4, w.warm ? 2.4 : 1.4);
    }

    // The cars: a small bright head with a soft tail, drawn between where the car was and where it is.
    ctx.lineCap = 'round';
    for (const lane of lanes) {
      const colour = lane.amber ? AMBER : CAR;
      for (const car of lane.cars) {
        let from = car.prev;
        let to = car.cell;
        if (to < from) to += lane.length; // it crossed the end of the ring
        const at = (from + (to - from) * blend) % lane.length;
        const along = at * CELL;
        const dx = lane.vertical ? 0 : -lane.direction * CELL * 1.6;
        const dy = lane.vertical ? -lane.direction * CELL * 1.6 : 0;
        // Lanes that run the other way count their cells from the far end of the road.
        const run = lane.direction < 0 ? (lane.vertical ? size.height : size.width) - along : along;
        const px = lane.vertical ? lane.at : run;
        const py = lane.vertical ? run : lane.at;
        ctx.strokeStyle = rgba(colour, 0.22);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + dx, py + dy);
        ctx.stroke();
        ctx.strokeStyle = rgba(colour, 0.95);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + dx * 0.4, py + dy * 0.4);
        ctx.stroke();
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
