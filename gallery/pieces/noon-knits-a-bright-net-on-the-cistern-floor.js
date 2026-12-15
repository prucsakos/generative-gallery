// Noon Knits a Bright Net on the Cistern Floor.
//
// The view is straight down at the stone floor of a flooded cistern. The water surface is a sum
// of travelling wave trains. One ray enters at each point of a lattice, is bent by the slope of the
// surface there, and lands on the floor at p = u - F * grad h(u, t). Nothing is drawn as a line:
// each ray adds a little light to a floor buffer where it lands, and the caustic net is simply
// where the rays crowd together. The light is cast twice, a little further for the cool part and a
// little nearer for the warm part, so each fold carries a thin brass and cobalt fringe.
//
// The water barely moves (T = 0.38) and the floor remembers the light for 1.6 s, so each fold
// drags a soft wake behind it and the net turns from wire into silk.
(function () {
  'use strict';

  const CONFIG = {
    seed: 7101, // default seed; ?seed=<number> replaces it
    wavelengths: [0.52, 0.41, 0.33, 0.27, 0.22, 0.18, 0.15], // one plane wave train each, as fractions of the short side
    spreadDeg: 150, // total width of the fan of travel directions
    bearingDeg: null, // prevailing bearing; null takes it from the seed
    swayDeg: 12, // the bearing sways this far to either side
    swayPeriod: 90, // seconds for one sway
    longPeriod: 9, // seconds for one period of the longest train
    planeAmp: 1, // amplitude of the plane trains, 1 is full
    tempo: 0.38, // T, the speed of the water
    focus: 1.15, // f = F * K; folds first appear near 0.6
    breath: 0.06, // f breathes by this fraction
    breathPeriod: 80, // seconds for one breath
    margin: 0.08, // the ray lattice extends this far beyond the window
    raysPerCell: 2, // rays per floor buffer cell
    dispersion: 0.035, // d: cool light is cast with F * (1 + d), warm with F * (1 - d)
    persistence: 1.6, // TAU_P, seconds the floor remembers the light
    exposure: 0.16, // E in L = 1 - exp(-E * v^1.7)
    ramp: ['#020b10', '#0b4a52', '#6fe0d0', '#f1fff8'], // ground, deep, light, crest
    fringe: 0.9, // gain of the brass and cobalt fringe
    cornerLight: 0.35, // the vignette falls to this at the corners; 1 is no vignette
    bloom: 0.22, // alpha of the quarter size bloom
    aperture: null, // optional, off in this piece: one round opening in the vault
    drips: null, // optional, off in this piece: circular ripple sources
    silt: null, // optional, off in this piece: a second receiving plane above the floor
  };

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  // The fringe: brass #e0a44a where the warm light leads, cobalt #2878c8 where the cool light leads.
  const BRASS_R = 224;
  const BRASS_G = 164;
  const BRASS_B = 74;
  const COBALT_R = 40;
  const COBALT_G = 120;
  const COBALT_B = 200;
  // Pixels are written as whole words, so the byte order of the machine matters.
  const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const CELL_BUDGET = 200000; // floor buffer cells in a full window
  const MIN_RAYS_PER_CELL = 1.2; // the ray count never steps down past this
  const SLOW_FRAME_MS = 24; // mean frame time above which the ray count steps down
  const WATCH_FRAMES = 30; // frames averaged before the ray count is judged
  const SETTLE_FRAMES = 10; // frames ignored after the lattice is rebuilt
  const TONE_PER_UNIT = 256; // tone table entries per unit of brightness
  const TONE_TOP = 16 * TONE_PER_UNIT - 1;
  const RING_GRID = 2; // buffer cells between the points where the drip ripples are evaluated
  const FRINGE_COVER = 0.7; // how much of the ramp colour a full fringe pushes back
  const FAINT = 1e-6; // light below this is dropped to zero
  const TRAINS = 7; // the ray loop is written out for seven wave trains; spare ones stay at zero

  const root = document.documentElement;
  const isPreview = root.classList.contains('is-preview');
  const isThumb = root.classList.contains('is-thumb');
  const seed = Gallery.seedFromUrl(CONFIG.seed);

  function hexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // Light from brightness: L = 1 - exp(-E * v^1.7). Flat water has v = 1.
  function toneTable(exposure) {
    const table = new Float32Array(TONE_TOP + 1);
    for (let i = 0; i <= TONE_TOP; i++) {
      table[i] = 1 - Math.exp(-exposure * Math.pow(i / TONE_PER_UNIT, 1.7));
    }
    return table;
  }

  // The low-discrepancy sequence that shifts the ray lattice a little each frame.
  function halton(index, base) {
    let fraction = 1;
    let result = 0;
    while (index > 0) {
      fraction /= base;
      result += fraction * (index % base);
      index = Math.floor(index / base);
    }
    return result;
  }

  const tone = toneTable(CONFIG.exposure);
  const rampR = new Uint8Array(256);
  const rampG = new Uint8Array(256);
  const rampB = new Uint8Array(256);
  Gallery.paletteTable(CONFIG.ramp, 256).forEach(function (colour, i) {
    rampR[i] = colour[0];
    rampG[i] = colour[1];
    rampB[i] = colour[2];
  });
  const split = CONFIG.dispersion > 0; // false: the warm and cool light coincide, one cast is enough
  const coolReach = 1 + CONFIG.dispersion;
  const warmReach = 1 - CONFIG.dispersion;
  // The silt plane is lit before the light has focused, so it has its own, stronger exposure.
  const siltTone = CONFIG.silt ? toneTable(CONFIG.silt.exposure) : null;
  const siltLow = CONFIG.silt ? hexRgb(CONFIG.silt.low) : null;
  const siltHigh = CONFIG.silt ? hexRgb(CONFIG.silt.high) : null;

  // The window and the floor buffer.
  let short = 1;
  let bw = 0;
  let bh = 0;
  let cells = 0;
  let cellW = 1;
  let cellH = 1;
  let centreX = 0;
  let centreY = 0;
  let marginX = 0;
  let marginY = 0;

  // The water surface.
  let waves = [];
  let bearing = 0;
  let curvature = 1; // rms curvature of the surface, K
  let kxCell = null;
  let kyCell = null;
  let pushX = null;
  let pushY = null;
  let phaseNow = null;
  let rowCX = null;
  let rowSX = null;
  let rowCY = null;
  let rowSY = null;

  // The ray lattice. It keeps its reduced level across resizes.
  let rayScale = 1;
  let raysPerCell = CONFIG.raysPerCell;
  let cols = 0;
  let rows = 0;
  let colTables = [null, null];
  let rowPush = null; // the push of each ray of the current row, x then y
  let rowLight = null; // the light each ray of the current row carries
  let frameIndex = 0;

  // The light: what this frame's rays delivered, and the blend over time.
  let frameCool = null;
  let frameWarm = null;
  let frameSilt = null;
  let accCool = null;
  let accWarm = null;
  let accSilt = null;
  let floorMap = null;
  let veilMap = null;
  let pixel = null;
  let bloom = null;
  let siltPixel = null;
  let fresh = true;
  let everDrawn = false;

  // The round opening, used when CONFIG.aperture is set.
  let apertureX = 0;
  let apertureY = 0;
  let apertureInner = 0;
  let apertureOuter = 0;

  // The drips, used when CONFIG.drips is set: each ripple is P * cos(w t) + Q * sin(w t), with P and Q fixed fields.
  let drips = [];
  let gridCols = 0;
  let gridRows = 0;
  let gridU0 = 0;
  let gridV0 = 0;
  let ringX = null;
  let ringY = null;
  let ringRowX = null;
  let ringRowY = null;

  // The silt veil, used when CONFIG.silt is set.
  let motes = [];
  let siltPhaseX = 0;
  let siltPhaseY = 0;

  // The frame time watch.
  let settle = SETTLE_FRAMES;
  let watched = 0;
  let watchedBody = 0;
  let watchedFrame = 0;

  function buildWaves(rng) {
    const lengths = CONFIG.wavelengths;
    const n = lengths.length;
    // Each train takes one slot of the fan, in a seeded order, so the directions are well spread.
    const slots = [];
    for (let i = 0; i < n; i++) slots.push(i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const kept = slots[i];
      slots[i] = slots[j];
      slots[j] = kept;
    }
    waves = [];
    let longest = 0;
    for (let i = 0; i < n; i++) {
      const lambda = lengths[i] * (1 + rng.range(-0.08, 0.08)) * short;
      longest = Math.max(longest, lambda);
      waves.push({
        lambda: lambda,
        k: TAU / lambda,
        // Amplitude goes as wavelength to the power 1.5: long trains carry the slope, short ones the curvature.
        amp: CONFIG.planeAmp * Math.pow(lambda, 1.5),
        offset: ((slots[i] + rng.next()) / n - 0.5) * CONFIG.spreadDeg * DEG,
        phase: rng.range(0, TAU),
        omega: 0,
      });
    }
    const seededBearing = rng.range(0, TAU);
    bearing = CONFIG.bearingDeg === null ? seededBearing : CONFIG.bearingDeg * DEG;

    let sum = 0;
    for (const wave of waves) {
      // Deep water dispersion: angular speed goes as the square root of the wave number.
      wave.omega = (TAU / CONFIG.longPeriod) * Math.sqrt(longest / wave.lambda);
      sum += Math.pow(wave.amp * wave.k * wave.k, 2) / 2;
    }
    kxCell = new Float64Array(TRAINS);
    kyCell = new Float64Array(TRAINS);
    pushX = new Float64Array(TRAINS);
    pushY = new Float64Array(TRAINS);
    phaseNow = new Float64Array(TRAINS);
    rowCX = new Float64Array(TRAINS);
    rowSX = new Float64Array(TRAINS);
    rowCY = new Float64Array(TRAINS);
    rowSY = new Float64Array(TRAINS);
    return { curvatureSq: sum, longest: longest };
  }

  // Places the drips and works out each one's two fixed gradient fields on a coarse grid.
  // Returns what the drips add to the squared rms curvature.
  function buildDrips(rng, surface, size) {
    const options = CONFIG.drips;
    const lambda = options.wavelength * short;
    const k = TAU / lambda;
    const falloff = options.falloff * short;
    const planeFull = Math.sqrt(surface.curvatureSq) / CONFIG.planeAmp;
    // At its source each ripple has `curvature` times the rms curvature of the full plane trains.
    const amp = (options.curvature * planeFull * Math.SQRT2) / (k * k);
    const softSq = Math.pow(lambda / 6, 2); // the slope falls to zero at the very centre

    const points = [];
    const low = (1 - options.inner) / 2;
    for (let attempt = 0; points.length < options.count && attempt < 200; attempt++) {
      const u = rng.range(low, 1 - low);
      const v = rng.range(low, 1 - low);
      let clear = true;
      for (const p of points) {
        if (Math.hypot(u - p.u, v - p.v) < options.apart) clear = false;
      }
      if (clear || attempt >= 150) points.push({ u: u, v: v });
    }
    const basePhase = rng.range(0, TAU);

    gridU0 = -marginX - 1;
    gridV0 = -marginY - 1;
    gridCols = Math.ceil((bw + 2 * marginX + 3) / RING_GRID) + 2;
    gridRows = Math.ceil((bh + 2 * marginY + 3) / RING_GRID) + 2;
    const nodes = gridCols * gridRows;
    ringX = new Float32Array(nodes);
    ringY = new Float32Array(nodes);
    ringRowX = new Float32Array(gridCols);
    ringRowY = new Float32Array(gridCols);

    drips = [];
    let added = 0;
    points.forEach(function (point, index) {
      const sx = point.u * size.width;
      const sy = point.v * size.height;
      const px = new Float32Array(nodes);
      const py = new Float32Array(nodes);
      const qx = new Float32Array(nodes);
      const qy = new Float32Array(nodes);
      let meanSq = 0;
      let inside = 0;
      for (let gr = 0; gr < gridRows; gr++) {
        const y = (gridV0 + gr * RING_GRID) * cellH;
        for (let gc = 0; gc < gridCols; gc++) {
          const x = (gridU0 + gc * RING_GRID) * cellW;
          const dx = x - sx;
          const dy = y - sy;
          const r = Math.hypot(dx, dy);
          const q = 1 + r / falloff;
          const a1 = k / Math.sqrt(q);
          const a2 = 1 / (2 * falloff * q * Math.sqrt(q));
          const c = Math.cos(k * r);
          const s = Math.sin(k * r);
          const inv = 1 / Math.sqrt(r * r + softSq);
          const p = amp * (a1 * c - a2 * s) * inv;
          const w = amp * (a1 * s + a2 * c) * inv;
          const node = gr * gridCols + gc;
          px[node] = p * dx;
          py[node] = p * dy;
          qx[node] = w * dx;
          qy[node] = w * dy;
          if (x >= 0 && x <= size.width && y >= 0 && y <= size.height) {
            meanSq += 1 / q;
            inside++;
          }
        }
      }
      added += (Math.pow(amp * k * k, 2) / 2) * (meanSq / Math.max(1, inside));
      drips.push({
        px: px,
        py: py,
        qx: qx,
        qy: qy,
        omega: (TAU / CONFIG.longPeriod) * Math.sqrt(surface.longest / lambda),
        // The sources are staggered by one third of a cycle.
        phase: basePhase + (index * TAU) / options.count,
      });
    });
    return added;
  }

  // The worn stone: seeded mottling, times a vignette that darkens toward the corners.
  function buildFloor() {
    const noise = Gallery.createLayeredNoise(Gallery.createRandom(seed + 17), 4);
    floorMap = new Float32Array(cells);
    veilMap = CONFIG.silt ? new Float32Array(cells) : null;
    const scale = 5 / short;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const n = noise((x + 0.5) * cellW * scale + 3.1, (y + 0.5) * cellH * scale + 7.7);
        const mottle = 0.86 + 0.14 * Math.min(1, Math.max(0, (n - 0.22) / 0.56));
        const d = Math.hypot((x + 0.5) / bw - 0.5, (y + 0.5) / bh - 0.5) / Math.SQRT1_2;
        const vignette = 1 - (1 - CONFIG.cornerLight) * Math.pow(d, 2.2);
        floorMap[y * bw + x] = mottle * vignette;
        if (veilMap) veilMap[y * bw + x] = vignette;
      }
    }
  }

  // The rays start on a lattice one cell apart along a row, with rows 1 / raysPerCell cells apart and
  // every other row shifted half a cell. At two rays per cell flat water then gives exactly 1 in every cell.
  function buildLattice() {
    raysPerCell = Math.max(Math.min(MIN_RAYS_PER_CELL, CONFIG.raysPerCell), CONFIG.raysPerCell * rayScale);
    cols = bw + 2 * marginX + 1;
    rows = Math.ceil((bh + 2 * marginY) * raysPerCell);
    colTables = [new Float64Array(cols * TRAINS * 2), new Float64Array(cols * TRAINS * 2)];
    rowPush = new Float64Array(cols * 2);
    rowLight = new Float64Array(cols);
    settle = SETTLE_FRAMES;
    watched = 0;
    watchedBody = 0;
    watchedFrame = 0;
  }

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    const grid = Gallery.gridForBudget(Math.min(CELL_BUDGET, 0.4 * size.width * size.height), size, 64);
    bw = grid.width;
    bh = grid.height;
    cells = bw * bh;
    cellW = size.width / bw;
    cellH = size.height / bh;
    centreX = size.width / 2;
    centreY = size.height / 2;
    marginX = Math.ceil(CONFIG.margin * bw);
    marginY = Math.ceil(CONFIG.margin * bh);

    // Each part draws from its own generator, so the same seed gives the same layout at any window shape.
    const surface = buildWaves(Gallery.createRandom(seed));
    let curvatureSq = surface.curvatureSq;
    drips = [];
    if (CONFIG.drips) {
      curvatureSq += buildDrips(Gallery.createRandom(seed + 31), surface, size);
    }
    curvature = Math.sqrt(curvatureSq);

    if (CONFIG.aperture) {
      const rng = Gallery.createRandom(seed + 43);
      const reach = rng.range(0, CONFIG.aperture.offset) * short;
      const angle = rng.range(0, TAU);
      apertureX = size.width * 0.5 + Math.cos(angle) * reach;
      apertureY = size.height * CONFIG.aperture.centreY + Math.sin(angle) * reach;
      apertureOuter = CONFIG.aperture.radius * short;
      apertureInner = apertureOuter - CONFIG.aperture.feather * short;
    }

    motes = [];
    if (CONFIG.silt) {
      const rng = Gallery.createRandom(seed + 59);
      siltPhaseX = rng.range(0, TAU);
      siltPhaseY = rng.range(0, TAU);
      for (let i = 0; i < CONFIG.silt.motes; i++) {
        motes.push({
          u: rng.next(),
          v: rng.next(),
          angle: rng.range(0, TAU),
          radius: rng.range(CONFIG.silt.moteMin, CONFIG.silt.moteMax),
        });
      }
    }

    buildFloor();

    frameCool = new Float64Array(cells);
    accCool = new Float32Array(cells);
    frameWarm = split ? new Float64Array(cells) : frameCool;
    accWarm = split ? new Float32Array(cells) : accCool;
    frameSilt = CONFIG.silt ? new Float64Array(cells) : null;
    accSilt = CONFIG.silt ? new Float32Array(cells) : null;

    pixel = Gallery.createPixelBuffer(bw, bh);
    pixel.words = new Uint32Array(pixel.image.data.buffer);
    bloom = Gallery.createPixelBuffer(Math.max(1, Math.round(bw / 4)), Math.max(1, Math.round(bh / 4)));
    siltPixel = null;
    if (CONFIG.silt) {
      siltPixel = Gallery.createPixelBuffer(bw, bh);
      siltPixel.words = new Uint32Array(siltPixel.image.data.buffer);
    }

    buildLattice();
    fresh = true;
    Gallery.fillBackground(ctx, size, CONFIG.ramp[0]);
  }

  // The push of each ray of one row: F times the slope of the surface where the ray enters, in
  // buffer cells. Each train's slope is cos(A + B), with A from the column table and B from the row,
  // and the sum is written out train by train, which is much faster than a loop over the trains.
  function pushRow(table, c0, c1) {
    const pushes = rowPush;
    const x0 = rowCX[0], x1 = rowCX[1], x2 = rowCX[2], x3 = rowCX[3], x4 = rowCX[4], x5 = rowCX[5], x6 = rowCX[6];
    const u0 = rowSX[0], u1 = rowSX[1], u2 = rowSX[2], u3 = rowSX[3], u4 = rowSX[4], u5 = rowSX[5], u6 = rowSX[6];
    const y0 = rowCY[0], y1 = rowCY[1], y2 = rowCY[2], y3 = rowCY[3], y4 = rowCY[4], y5 = rowCY[5], y6 = rowCY[6];
    const v0 = rowSY[0], v1 = rowSY[1], v2 = rowSY[2], v3 = rowSY[3], v4 = rowSY[4], v5 = rowSY[5], v6 = rowSY[6];
    for (let c = c0, at = c0 * TRAINS * 2; c <= c1; c++, at += TRAINS * 2) {
      const a0 = table[at], b0 = table[at + 1];
      const a1 = table[at + 2], b1 = table[at + 3];
      const a2 = table[at + 4], b2 = table[at + 5];
      const a3 = table[at + 6], b3 = table[at + 7];
      const a4 = table[at + 8], b4 = table[at + 9];
      const a5 = table[at + 10], b5 = table[at + 11];
      const a6 = table[at + 12], b6 = table[at + 13];
      pushes[2 * c] = (a0 * x0 - b0 * u0) + (a1 * x1 - b1 * u1) + (a2 * x2 - b2 * u2) + (a3 * x3 - b3 * u3) +
        (a4 * x4 - b4 * u4) + (a5 * x5 - b5 * u5) + (a6 * x6 - b6 * u6);
      pushes[2 * c + 1] = (a0 * y0 - b0 * v0) + (a1 * y1 - b1 * v1) + (a2 * y2 - b2 * v2) + (a3 * y3 - b3 * v3) +
        (a4 * y4 - b4 * v4) + (a5 * y5 - b5 * v5) + (a6 * y6 - b6 * v6);
    }
  }

  // Adds the push of the drip ripples to one row of rays. It is read from the coarse grid,
  // blended between the grid's points.
  function addRingRow(v, first, c0, c1) {
    const pushes = rowPush;
    const across = gridCols;
    const xs = ringX;
    const ys = ringY;
    const rowXs = ringRowX;
    const rowYs = ringRowY;
    const g = (v - gridV0) / RING_GRID;
    const gr = Math.floor(g);
    const fr = g - gr;
    const upper = gr * across;
    const lower = upper + across;
    for (let gc = 0; gc < across; gc++) {
      rowXs[gc] = xs[upper + gc] + (xs[lower + gc] - xs[upper + gc]) * fr;
      rowYs[gc] = ys[upper + gc] + (ys[lower + gc] - ys[upper + gc]) * fr;
    }
    const start = first - gridU0; // never negative: the grid begins a cell before the first ray
    for (let c = c0; c <= c1; c++) {
      const h = (start + c) / RING_GRID;
      const gc = h | 0;
      const fc = h - gc;
      pushes[2 * c] += rowXs[gc] + (rowXs[gc + 1] - rowXs[gc]) * fc;
      pushes[2 * c + 1] += rowYs[gc] + (rowYs[gc + 1] - rowYs[gc]) * fc;
    }
  }

  // Lands one row of rays on a buffer. Each ray starts at column `first + c` of row `v`, is moved by
  // `reach` times its push, and adds its light to the four cells around its landing point.
  function splatRow(buffer, reach, v, first, c0, c1) {
    const width = bw;
    const lastX = bw - 1;
    const lastY = bh - 1;
    const pushes = rowPush;
    const lights = rowLight;
    for (let c = c0; c <= c1; c++) {
      // Half a cell is taken off, so that a cell's centre is a whole number.
      const x = first + c - pushes[2 * c] * reach - 0.5;
      const y = v - pushes[2 * c + 1] * reach - 0.5;
      if (!(x >= -1 && y >= -1 && x < width && y <= lastY)) continue;
      const ix = ((x + 1) | 0) - 1;
      const iy = ((y + 1) | 0) - 1;
      const fx = x - ix;
      const fy = y - iy;
      const right = lights[c] * fx;
      const left = lights[c] - right;
      const at = iy * width + ix;
      if (ix >= 0 && iy >= 0 && ix < lastX && iy < lastY) {
        buffer[at] += left * (1 - fy);
        buffer[at + 1] += right * (1 - fy);
        buffer[at + width] += left * fy;
        buffer[at + width + 1] += right * fy;
        continue;
      }
      // On the border each of the four cells is checked, so nothing wraps into the next row.
      if (iy >= 0) {
        if (ix >= 0) buffer[at] += left * (1 - fy);
        if (ix < lastX) buffer[at + 1] += right * (1 - fy);
      }
      if (iy < lastY) {
        if (ix >= 0) buffer[at + width] += left * fy;
        if (ix < lastX) buffer[at + width + 1] += right * fy;
      }
    }
  }

  // Sends every ray through the surface as it is at `time` and gathers the light on the floor.
  function castRays(time) {
    frameIndex++;
    const ox = halton(frameIndex, 2);
    const oy = halton(frameIndex, 3);
    const n = waves.length;
    const sway = CONFIG.swayDeg * DEG * Math.sin((TAU * time) / CONFIG.swayPeriod);
    const focus = CONFIG.focus * (1 + CONFIG.breath * Math.sin((TAU * time) / CONFIG.breathPeriod));
    const F = focus / curvature;
    const clock = time * CONFIG.tempo;

    // sin(A + B) is expanded, so the surface slope needs one table per column and one per row
    // instead of a trig call per ray.
    for (let i = 0; i < n; i++) {
      const wave = waves[i];
      const heading = bearing + wave.offset + sway;
      const kx = wave.k * Math.cos(heading);
      const ky = wave.k * Math.sin(heading);
      kxCell[i] = kx * cellW;
      kyCell[i] = ky * cellH;
      pushX[i] = (F * wave.amp * kx) / cellW;
      pushY[i] = (F * wave.amp * ky) / cellH;
      phaseNow[i] = wave.phase - wave.omega * clock - kx * centreX - ky * centreY;
    }
    for (let parity = 0; parity < 2; parity++) {
      const table = colTables[parity];
      const first = -marginX + 0.5 * parity + ox;
      let at = 0;
      for (let c = 0; c < cols; c++) {
        const u = first + c;
        for (let i = 0; i < TRAINS; i++) {
          const a = kxCell[i] * u;
          table[at++] = Math.cos(a);
          table[at++] = Math.sin(a);
        }
      }
    }

    const ringed = drips.length > 0;
    if (ringed) {
      ringX.fill(0);
      ringY.fill(0);
      for (const drip of drips) {
        const turn = drip.omega * clock - drip.phase;
        const cw = Math.cos(turn);
        const sw = Math.sin(turn);
        const fx = F / cellW;
        const fy = F / cellH;
        const px = drip.px;
        const py = drip.py;
        const qx = drip.qx;
        const qy = drip.qy;
        for (let node = 0; node < ringX.length; node++) {
          ringX[node] += fx * (px[node] * cw + qx[node] * sw);
          ringY[node] += fy * (py[node] * cw + qy[node] * sw);
        }
      }
    }

    frameCool.fill(0);
    if (split) frameWarm.fill(0);
    if (frameSilt) frameSilt.fill(0);

    const holed = !!CONFIG.aperture;
    const outerSq = apertureOuter * apertureOuter;
    const innerSq = apertureInner * apertureInner;
    const feather = apertureOuter - apertureInner;
    const siltDepth = CONFIG.silt ? CONFIG.silt.depth : 0;
    const weight = 1 / raysPerCell;
    const perCell = raysPerCell;
    const rowCount = rows;
    const colCount = cols;
    const top = -marginY;
    const left = -marginX;
    const kys = kyCell;
    const phases = phaseNow;
    const pxs = pushX;
    const pys = pushY;
    const cxs = rowCX;
    const sxs = rowSX;
    const cys = rowCY;
    const sys = rowSY;
    const pushes = rowPush;
    const lights = rowLight;
    if (!holed) lights.fill(weight);

    for (let r = 0; r < rowCount; r++) {
      const v = top + (r + oy) / perCell;
      const parity = r & 1;
      const table = colTables[parity];
      const first = left + 0.5 * parity + ox;
      for (let i = 0; i < n; i++) {
        const b = kys[i] * v + phases[i];
        const cb = Math.cos(b);
        const sb = Math.sin(b);
        cxs[i] = pxs[i] * cb;
        sxs[i] = pxs[i] * sb;
        cys[i] = pys[i] * cb;
        sys[i] = pys[i] * sb;
      }

      // With an opening, only the rays inside the disc are cast, weighted by its feathered edge.
      let c0 = 0;
      let c1 = colCount - 1;
      if (holed) {
        const dy = v * cellH - apertureY;
        const rowSq = dy * dy;
        if (rowSq >= outerSq) continue;
        const half = Math.sqrt(outerSq - rowSq);
        c0 = Math.max(0, Math.ceil((apertureX - half) / cellW - first));
        c1 = Math.min(colCount - 1, Math.floor((apertureX + half) / cellW - first));
        for (let c = c0; c <= c1; c++) {
          const ax = (first + c) * cellW - apertureX;
          const distSq = ax * ax + rowSq;
          let light = weight;
          if (distSq > innerSq) {
            const t = Math.min(1, (Math.sqrt(distSq) - apertureInner) / feather);
            light *= 1 - t * t * (3 - 2 * t);
          }
          lights[c] = light;
        }
      }

      pushRow(table, c0, c1);

      if (ringed) addRingRow(v, first, c0, c1);

      splatRow(frameCool, coolReach, v, first, c0, c1);
      if (split) splatRow(frameWarm, warmReach, v, first, c0, c1);
      if (frameSilt) splatRow(frameSilt, siltDepth, v, first, c0, c1);
    }
  }

  // Blends this frame's light into the running light, keeping `keep` of the old, and writes the
  // colours: the mean of the cool and warm light picks the ramp colour, and their difference adds
  // brass where the warm light leads and cobalt where the cool light leads.
  function develop(keep) {
    const take = 1 - keep;
    const count = cells;
    const out = pixel.words;
    const stoneMap = floorMap;
    const toneOf = tone;
    const reds = rampR;
    const greens = rampG;
    const blues = rampB;
    const oldCool = accCool;
    const newCool = frameCool;
    const oldWarm = accWarm;
    const newWarm = frameWarm;
    const doubled = split;
    const gain = CONFIG.fringe;
    const ambient = CONFIG.aperture ? CONFIG.aperture.ambient : 0;
    const lit = 1 - ambient;
    for (let i = 0; i < count; i++) {
      // Light too faint to see is dropped to zero, so the unlit floor never sinks into slow tiny numbers.
      let cool = oldCool[i] * keep + newCool[i] * take;
      if (cool < FAINT) cool = 0;
      oldCool[i] = cool;
      let index = (cool * TONE_PER_UNIT) | 0;
      if (index > TONE_TOP) index = TONE_TOP;
      let light = toneOf[index];
      let edge = 0;
      if (doubled) {
        let warm = oldWarm[i] * keep + newWarm[i] * take;
        if (warm < FAINT) warm = 0;
        oldWarm[i] = warm;
        index = (warm * TONE_PER_UNIT) | 0;
        if (index > TONE_TOP) index = TONE_TOP;
        const warmLight = toneOf[index];
        edge = (warmLight - light) * gain;
        light = (light + warmLight) * 0.5;
      }
      const stone = stoneMap[i];
      const step = ((ambient + lit * light) * stone * 255 + 0.5) | 0;
      // The fringe is added, and it also pushes back part of the ramp colour under it, so that a
      // strong fringe stays brass or cobalt and does not wash out to cream.
      edge *= stone;
      if (edge > 1) edge = 1;
      if (edge < -1) edge = -1;
      const brass = edge > 0 ? edge : 0;
      const cobalt = brass - edge;
      const under = 1 - FRINGE_COVER * (brass + cobalt);
      let red = (reds[step] * under + BRASS_R * brass + COBALT_R * cobalt) | 0;
      let green = (greens[step] * under + BRASS_G * brass + COBALT_G * cobalt) | 0;
      let blue = (blues[step] * under + BRASS_B * brass + COBALT_B * cobalt) | 0;
      if (red > 255) red = 255;
      if (green > 255) green = 255;
      if (blue > 255) blue = 255;
      out[i] = LITTLE_ENDIAN
        ? 0xff000000 | (blue << 16) | (green << 8) | red
        : (red << 24) | (green << 16) | (blue << 8) | 0xff;
    }

    if (accSilt) {
      const veil = siltPixel.words;
      const oldSilt = accSilt;
      const newSilt = frameSilt;
      const fade = veilMap;
      const siltOf = siltTone;
      for (let i = 0; i < count; i++) {
        let silt = oldSilt[i] * keep + newSilt[i] * take;
        if (silt < FAINT) silt = 0;
        oldSilt[i] = silt;
        let index = (silt * TONE_PER_UNIT) | 0;
        if (index > TONE_TOP) index = TONE_TOP;
        const light = siltOf[index];
        // The veil is dark where no light reaches it, and runs from the low teal to the high teal.
        const body = light * fade[i];
        const red = ((siltLow[0] + (siltHigh[0] - siltLow[0]) * light) * body) | 0;
        const green = ((siltLow[1] + (siltHigh[1] - siltLow[1]) * light) * body) | 0;
        const blue = ((siltLow[2] + (siltHigh[2] - siltLow[2]) * light) * body) | 0;
        veil[i] = LITTLE_ENDIAN
          ? 0xff000000 | (blue << 16) | (green << 8) | red
          : (red << 24) | (green << 16) | (blue << 8) | 0xff;
      }
    }
  }

  function paint(ctx, size, time) {
    // 1 Ground, then 2 and 3: the caustic light on the stone floor.
    pixel.ctx.putImageData(pixel.image, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    Gallery.fillBackground(ctx, size, CONFIG.ramp[0]);
    Gallery.drawStretched(ctx, pixel.canvas, size, true);

    ctx.globalCompositeOperation = 'lighter';

    // The shaft of light under the opening. Added light gives the same result above or below the caustics.
    if (CONFIG.aperture) {
      const pad = Math.max(Math.abs(apertureX - centreX), Math.abs(apertureY - centreY)) + 1;
      const wide = { width: size.width + 2 * pad, height: size.height + 2 * pad };
      ctx.save();
      ctx.translate(apertureX - wide.width / 2, apertureY - wide.height / 2);
      ctx.globalAlpha = CONFIG.aperture.glow;
      Gallery.fillRadialGlow(ctx, wide, CONFIG.aperture.glowColour, 'rgba(0, 0, 0, 0)');
      ctx.restore();
    }

    // 4 Bloom: the same image at a quarter of the size, stretched back and added.
    bloom.ctx.imageSmoothingEnabled = true;
    bloom.ctx.drawImage(pixel.canvas, 0, 0, bloom.canvas.width, bloom.canvas.height);
    ctx.globalAlpha = CONFIG.bloom;
    Gallery.drawStretched(ctx, bloom.canvas, size, true);

    if (CONFIG.silt) {
      // The silt plane sways against the floor on a slow Lissajous path, and its motes go with it.
      const options = CONFIG.silt;
      const reach = options.sway * short;
      const swayX = reach * Math.sin((TAU * time) / options.swayPeriod + siltPhaseX);
      const swayY = reach * Math.sin((TAU * 1.5 * time) / options.swayPeriod + siltPhaseY);
      siltPixel.ctx.putImageData(siltPixel.image, 0, 0);
      ctx.globalAlpha = options.strength;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(siltPixel.canvas, swayX - reach, swayY - reach, size.width + 2 * reach, size.height + 2 * reach);

      ctx.fillStyle = options.moteColour;
      const drift = options.moteDrift * short * time;
      for (const mote of motes) {
        const x = Gallery.wrap(mote.u * size.width + Math.cos(mote.angle) * drift, size.width);
        const y = Gallery.wrap(mote.v * size.height + Math.sin(mote.angle) * drift, size.height);
        const cx = Math.min(bw - 1, Math.floor((x / size.width) * bw));
        const cy = Math.min(bh - 1, Math.floor((y / size.height) * bh));
        let index = (accSilt[cy * bw + cx] * TONE_PER_UNIT) | 0;
        if (index > TONE_TOP) index = TONE_TOP;
        ctx.globalAlpha = Math.min(1, options.moteBase + options.moteGain * siltTone[index]);
        ctx.beginPath();
        ctx.arc(x + swayX, y + swayY, mote.radius, 0, TAU);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(ctx, size, dt, time) {
    const started = performance.now();

    if (fresh) {
      // The first frame goes straight into the running light. A long exposure also gathers
      // the moments before it once, so its wakes are there from the start.
      if (!everDrawn && CONFIG.persistence > 0.3) {
        const steps = 10;
        const gap = (2.5 * CONFIG.persistence) / steps;
        for (let j = steps; j >= 1; j--) {
          castRays(time - j * gap);
          develop(j === steps ? 0 : Math.exp(-gap / CONFIG.persistence));
        }
        castRays(time);
        develop(Math.exp(-gap / CONFIG.persistence));
      } else {
        castRays(time);
        develop(0);
      }
      fresh = false;
      everDrawn = true;
    } else {
      castRays(time);
      develop(Math.exp(-dt / CONFIG.persistence));
    }
    paint(ctx, size, time);

    // If frames run slow because of the rays, cast a quarter fewer.
    const body = performance.now() - started;
    if (settle > 0) {
      settle--;
    } else if (dt > 0) {
      watched++;
      watchedBody += body;
      watchedFrame += dt * 1000;
      if (watched >= WATCH_FRAMES) {
        const meanBody = watchedBody / watched;
        // A card thumbnail is held to a slow frame rate on purpose, so only its own work is timed.
        const meanFrame = isThumb ? meanBody : Math.max(meanBody, watchedFrame / watched);
        const least = Math.min(1, MIN_RAYS_PER_CELL / CONFIG.raysPerCell);
        if (meanFrame > SLOW_FRAME_MS && meanBody > SLOW_FRAME_MS / 2 && rayScale > least) {
          rayScale = Math.max(least, rayScale * 0.75);
          buildLattice();
        }
        watched = 0;
        watchedBody = 0;
        watchedFrame = 0;
      }
    }
  }

  // R gives a new seed, like N. A preview frame leaves the key to the page that holds it.
  if (!isPreview) {
    window.addEventListener('keydown', function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key && event.key.toLowerCase() === 'r') {
        window.location.search = '?seed=' + (Math.floor(Math.random() * 99999) + 1);
      }
    });
  }
  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300, // gentle fade and restart every five minutes
  });
})();
