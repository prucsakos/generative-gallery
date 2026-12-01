// White-Hot Veins Run Through the Black Glass: a slime mold simulation, where agents
// follow and reinforce fading trails, read as molten glass, in black, white and one
// red. Thousands of agents crawl across a grid. Each one senses the trail ahead,
// ahead-left and ahead-right, turns toward the strongest, and lays down more as it
// moves. The trail spreads a little and fades, so paths that many agents share grow
// strong and the rest disappear. Three slow heat sources drift across the glass and
// give off a steady scent, so the agents are drawn to them and the veins run between
// them. Veins are drawn white-hot on black, and the hottest point of all is red.
(function () {
  'use strict';

  const DEFAULT_SEED = 1414;
  const CELL_BUDGET = 20000; // grid cells, shared across the window's shape
  const AGENTS = 2000;
  const SPEED = 0.9; // cells an agent moves per step
  const SENSE_DISTANCE = 7; // cells ahead that an agent reads the trail
  const SENSE_ANGLE = 0.55; // radians to either side
  const TURN = 0.32; // radians an agent turns toward the stronger trail
  const JITTER = 0.22; // random wobble in an agent's heading, in radians
  const DEPOSIT = 0.16; // trail an agent lays down each step
  const DECAY = 0.86; // share of the trail left after each step
  const SOURCES = 3; // heat sources drifting across the glass
  const SOURCE_RADIUS = 0.035; // of the shorter side
  const SOURCE_SCENT = 0.05; // trail a source adds each step to the cells it covers; more collapses the web into blobs
  const DRIFT_SPEED = 0.05; // radians per second the sources travel their paths
  const BLACK = [8, 8, 9];
  const RED = [220, 36, 28];
  const RED_REGION = 0.9; // cells at this share of the brightest value or more can show red
  const RED_RADIUS = 6; // grid cells around the hottest cell where red may show

  // Add ?seed=<number> to the URL for different glass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const sources = [];
  for (let i = 0; i < SOURCES; i++) {
    sources.push({
      u: random.range(0.3, 0.7),
      v: random.range(0.3, 0.7),
      swingU: random.range(0.14, 0.3),
      swingV: random.range(0.1, 0.24),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.7, 1.3),
    });
  }

  let w = 0;
  let h = 0;
  let trail = null;
  let spread = null;
  let agents = null; // x, y, heading for each agent, three numbers each
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(CELL_BUDGET, size, 40);
    w = grid.width;
    h = grid.height;
    trail = new Float32Array(w * h);
    spread = new Float32Array(w * h);
    agents = new Float32Array(AGENTS * 3);
    for (let i = 0; i < AGENTS; i++) {
      agents[i * 3] = random.range(0, w);
      agents[i * 3 + 1] = random.range(0, h);
      agents[i * 3 + 2] = random.range(0, Math.PI * 2);
    }
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    // Black, through grey, to white-hot.
    lut = [];
    for (let i = 0; i <= 255; i++) {
      const v = Math.pow(i / 255, 0.8);
      lut.push([BLACK[0] + (250 - BLACK[0]) * v, BLACK[1] + (248 - BLACK[1]) * v, BLACK[2] + (244 - BLACK[2]) * v]);
    }
  }

  // The trail at a point ahead of an agent, with the grid wrapping at its edges.
  function sample(x, y) {
    const ix = Math.min(w - 1, Math.max(0, Math.floor(x)));
    const iy = Math.min(h - 1, Math.max(0, Math.floor(y)));
    return trail[iy * w + ix];
  }

  // Where a heat source is at a time, in grid cells.
  function sourceAt(s, time) {
    const a = s.phase + DRIFT_SPEED * s.rate * time;
    return { x: (s.u + s.swingU * Math.cos(a)) * w, y: (s.v + s.swingV * Math.sin(2 * a)) * h };
  }

  // One step: every agent reads the trail ahead, turns toward the strongest, moves on,
  // and lays down trail. The sources add scent, and the trail spreads and fades.
  function step(time) {
    for (let i = 0; i < AGENTS; i++) {
      let x = agents[i * 3];
      let y = agents[i * 3 + 1];
      let heading = agents[i * 3 + 2];
      const ahead = sample(x + Math.cos(heading) * SENSE_DISTANCE, y + Math.sin(heading) * SENSE_DISTANCE);
      const left = sample(x + Math.cos(heading - SENSE_ANGLE) * SENSE_DISTANCE, y + Math.sin(heading - SENSE_ANGLE) * SENSE_DISTANCE);
      const right = sample(x + Math.cos(heading + SENSE_ANGLE) * SENSE_DISTANCE, y + Math.sin(heading + SENSE_ANGLE) * SENSE_DISTANCE);
      if (ahead >= left && ahead >= right) {
        // Keep going straight.
      } else if (left > right) {
        heading -= TURN;
      } else {
        heading += TURN;
      }
      heading += (random.next() - 0.5) * JITTER * 2;
      // Agents bounce off the edges. If the grid wrapped, agents could circle the whole
      // grid and reinforce a ring around it, which collapses the web into one line.
      x += Math.cos(heading) * SPEED;
      y += Math.sin(heading) * SPEED;
      if (x < 0 || x >= w) {
        heading = Math.PI - heading;
        x = Math.min(w - 0.01, Math.max(0, x));
      }
      if (y < 0 || y >= h) {
        heading = -heading;
        y = Math.min(h - 0.01, Math.max(0, y));
      }
      agents[i * 3] = x;
      agents[i * 3 + 1] = y;
      agents[i * 3 + 2] = heading;
      trail[Math.floor(y) * w + Math.floor(x)] += DEPOSIT;
    }

    // The heat sources: a disc of scent around each.
    const radius = SOURCE_RADIUS * Math.min(w, h) * 2;
    for (const s of sources) {
      const c = sourceAt(s, time);
      for (let dy = -Math.ceil(radius); dy <= Math.ceil(radius); dy++) {
        for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
          if (dx * dx + dy * dy > radius * radius) continue;
          const ix = (Math.floor(c.x) + dx + w) % w;
          const iy = (Math.floor(c.y) + dy + h) % h;
          trail[iy * w + ix] += SOURCE_SCENT;
        }
      }
    }

    // Spread each cell over its neighbours and fade it.
    for (let y = 0; y < h; y++) {
      const up = ((y - 1 + h) % h) * w;
      const row = y * w;
      const down = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const left = (x - 1 + w) % w;
        const right = (x + 1) % w;
        const sum =
          trail[up + left] + trail[up + x] + trail[up + right] +
          trail[row + left] + trail[row + x] * 2 + trail[row + right] +
          trail[down + left] + trail[down + x] + trail[down + right];
        const value = (sum / 10) * DECAY;
        spread[row + x] = value > 6 ? 6 : value;
      }
    }
    const swap = trail;
    trail = spread;
    spread = swap;
  }

  function draw(ctx, size, dt, time) {
    step(time);

    // Find the hottest cell, so red marks one place only.
    let hottest = 0;
    let at = 0;
    for (let i = 0; i < w * h; i++) {
      if (trail[i] > hottest) {
        hottest = trail[i];
        at = i;
      }
    }
    const hotX = at % w;
    const hotY = Math.floor(at / w);
    const redAbove = hottest * RED_REGION;

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const dx = (i % w) - hotX;
      const dy = Math.floor(i / w) - hotY;
      let c;
      if (hottest > 1.5 && trail[i] > redAbove && dx * dx + dy * dy < RED_RADIUS * RED_RADIUS) {
        c = RED;
      } else {
        c = lut[Math.floor(Math.min(1, trail[i] * 0.55) * 255)];
      }
      data[i * 4] = c[0];
      data[i * 4 + 1] = c[1];
      data[i * 4 + 2] = c[2];
      data[i * 4 + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
