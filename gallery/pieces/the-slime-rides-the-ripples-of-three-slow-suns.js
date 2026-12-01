// The Slime Rides the Ripples of Three Slow Suns: two techniques from the gallery,
// joined. From the slime mold pieces, agents that follow and reinforce fading
// trails. From the wave interference pieces, ripples from several moving sources
// that add and cancel into bands. Here three slow suns send out ripples, and the
// bright bands of their interference give off a scent. The agents are drawn up the
// bands, so their veins grow along the wavefronts and slide with them as the suns
// drift. Neither technique does this alone: the slime has no field to follow, and
// the ripples are not drawn by anything alive. The trail is shaded from deep green
// to gold.
(function () {
  'use strict';

  const DEFAULT_SEED = 7272;
  const CELL_BUDGET = 20000; // grid cells, shared across the window's shape
  const AGENTS = 1900;
  const SPEED = 0.9; // cells an agent moves per step
  const SENSE_DISTANCE = 7; // cells ahead that an agent reads the trail
  const SENSE_ANGLE = 0.8; // radians to either side
  const TURN = 0.5; // radians an agent turns toward the stronger trail
  const JITTER = 0.14; // random wobble in an agent's heading, in radians
  const DEPOSIT = 0.4; // trail an agent lays down each step
  const DECAY = 0.9; // share of the trail left after each step
  const SUNS = 3; // moving sources of ripples
  const WAVELENGTH = 0.11; // of the shorter side
  const WAVE_SPEED = 0.25; // how fast the ripples travel, in wavelengths per second
  const BAND_SCENT = 0.22; // trail each bright band adds per step to the cells it covers
  const BAND_EDGE = 0.55; // the sum of the ripples above this share of its range counts as a bright band
  const DRIFT_SPEED = 0.04; // radians per second the suns travel their paths
  const GROUND = [12, 22, 15];
  const PALETTE = ['#0c160f', '#1f3b2c', '#3d5a3e', '#6f8b4e', '#c9a24a', '#f3dd9a'];

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const suns = [];
  for (let i = 0; i < SUNS; i++) {
    suns.push({
      u: random.range(0.25, 0.75),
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
  let bands = null; // the scent of the bright bands, recomputed as the suns move
  let agents = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;
  let frame = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(CELL_BUDGET, size, 40);
    w = grid.width;
    h = grid.height;
    trail = new Float32Array(w * h);
    spread = new Float32Array(w * h);
    bands = new Float32Array(w * h);
    agents = new Float32Array(AGENTS * 3);
    for (let i = 0; i < AGENTS; i++) {
      agents[i * 3] = random.range(0, w);
      agents[i * 3 + 1] = random.range(0, h);
      agents[i * 3 + 2] = random.range(0, Math.PI * 2);
    }
    frame = 0;
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = Gallery.paletteTable(PALETTE, 256);
  }

  function sample(x, y) {
    const ix = Math.min(w - 1, Math.max(0, Math.floor(x)));
    const iy = Math.min(h - 1, Math.max(0, Math.floor(y)));
    return trail[iy * w + ix];
  }

  // Recomputes the scent of the bright bands: the sum of every sun's ripple, kept only
  // where it is strong. This is the wave interference.
  function updateBands(time) {
    const short = Math.min(w, h);
    const k = (2 * Math.PI) / (WAVELENGTH * short);
    const phase = WAVE_SPEED * 2 * Math.PI * time;
    const centres = suns.map(function (s) {
      const a = s.phase + DRIFT_SPEED * s.rate * time;
      return { x: (s.u + s.swingU * Math.cos(a)) * w, y: (s.v + s.swingV * Math.sin(2 * a)) * h };
    });
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let total = 0;
        for (let s = 0; s < centres.length; s++) {
          const dx = x - centres[s].x;
          const dy = y - centres[s].y;
          const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          total += Math.cos(k * dist - phase) / Math.sqrt(dist / short + 0.1);
        }
        const level = 0.5 + 0.5 * Math.tanh((total / SUNS) * 3);
        bands[y * w + x] = level > BAND_EDGE ? (level - BAND_EDGE) / (1 - BAND_EDGE) : 0;
      }
    }
  }

  function step() {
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

    // Spread each cell over its neighbours, fade it, and let the bright bands give off scent.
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
        const value = (sum / 10) * DECAY + bands[row + x] * BAND_SCENT;
        spread[row + x] = value > 6 ? 6 : value;
      }
    }
    const swap = trail;
    trail = spread;
    spread = swap;
  }

  function draw(ctx, size, dt, time) {
    // The bands move slowly, so they are recomputed every few frames.
    if (frame % 4 === 0) updateBands(time);
    frame++;
    step();

    const data = image.data;
    for (let i = 0; i < w * h; i++) {
      const c = lut[Math.floor(Math.min(1, trail[i] * 0.45) * 255)];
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
