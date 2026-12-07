// Fireflies Fall into Step Along the Mangrove River.
//
// A mangrove bank at night. Each firefly is a small clock: a phase oscillator on a lattice that
// flashes once per cycle and pulls its timing toward its eight nearest neighbours, with a phase
// lag (a Sakaguchi Kuramoto lattice). No light moves, yet bands of light travel through the
// canopy and curl into spirals around the points that cannot agree. A light that agrees with its
// neighbours glows pale mint, one that disagrees glows ember amber. Now and then a gust of wind
// scatters the timing inside a disc. The black river
// repeats every flash as a rippled reflection.
//
// The flashes are needle sharp and the air keeps their light: a firefly shows only the flash
// itself, while the haze under it cools slowly, so each wavefront drags a soft wake.
(function () {
  'use strict';

  const CONFIG = {
    seed: 4127, // default seed; ?seed=<number> gives another night
    coupling: 1.6, // K in rad/s, how hard a firefly pulls its timing toward its neighbours
    lag: 0.35, // alpha in rad, the phase lag inside the coupling
    period: 5.2, // T0 in seconds, the flash period of a bank that agrees
    spread: 0.06, // natural tempos differ by up to this fraction
    flashPower: 28, // flash brightness is max(0, cos(theta)) to this power: a flash lasts about a tenth of the cycle
    glowHalfLife: 0.9, // seconds for the afterglow of a flash to halve: the haze cools slowly
    hazeAlpha: 0.80, // strength of the soft haze under the lights
    spriteLight: 'flash', // the lights show only the sharp flash; the haze keeps the slow glow
    cellBudget: 8400, // lattice cells on the bank when there is one canopy
    activeShare: 0.72, // share of the cells that hold a firefly
    canopyBias: 0.8, // how strongly the canopy thickens toward the waterline
    start: 'random', // 'random', or the half width in rad of a start that almost agrees
    warmUp: 30, // seconds simulated before the first frame, so the night is already under way
    warmStep: 0.1, // seconds per step of the warm up, coarser than the 1/60 s of the live steps
    gust: { every: [45, 75], radius: 0.14, turns: 1 }, // wind: seconds between gusts, disc radius in bank widths, largest kick in turns; null for a still night
    reflection: 0.38, // alpha of the reflection at the waterline
    mist: 0.05, // alpha of the mist bands
    colours: { // light colour by local agreement r, blended from r = from to r = to
      disagree: [255, 168, 92], // ember amber
      between: [96, 206, 190], // sea glass
      agree: [196, 244, 226], // pale mint
      from: 0.35,
      to: 0.85,
    },
    mono: null, // optional: { flash, haze, ember, emberBelow, dim: [a, b] } draws one flash colour and keeps ember for r below emberBelow
    channel: null, // optional: { width, top, bottom, rightPeriod } a river arm of empty cells, with its own tempo on the right bank
    pacemaker: null, // optional: { u, v, radius, faster } a disc of cells that run faster and lead
    layers: null, // optional: several lattices at different depths, far to near, in place of the one canopy
    depthPull: 0.25, // rad/s, how hard a farther layer follows the layer in front of it
    depthLag: 0.5, // rad, how far behind the layer in front it flashes
    swayPeriod: 40, // seconds for one sideways sway of the layers
  };

  const TAU = Math.PI * 2;
  const STEP = 1 / 60; // fixed simulation step, seconds
  const MAX_STEPS = 3; // steps per rendered frame at most
  const WATERLINE = 0.62; // the bank is the top 62 percent of the window
  const MASK_SCALE = 0.045; // canopy noise, per cell
  const TEMPO_SCALE = 0.08; // tempo noise, per cell
  const TEMPO_DRIFT = 0.01; // tempo noise drift, noise units per second
  const TEMPO_EVERY = 0.5; // seconds between refreshes of the natural tempos
  const SMOOTH_SHARE = 0.7; // share of the tempo offset that comes from the smooth noise
  const SKY_BAND = 0.14; // the top of each lattice is thinned over this share of its height
  const JITTER = 0.42; // a firefly sits up to this many cells from its cell centre
  const BOB_PX = 2; // hover bob, pixels
  const BOB_HZ = 0.3;
  const VISIBLE = 0.03; // lights dimmer than this are not drawn
  const SPRITE_RADIUS = 0.55; // sprite radius in cells of the one canopy lattice
  const BUCKETS = 32; // colour steps along local agreement
  const STRIPS = 24; // horizontal strips in the reflection
  const RIPPLE_PX = 3;
  const RIPPLE_WAVE = 40; // pixels
  const RIPPLE_SPEED = 0.9; // rad/s
  const STRETCH = 1.3; // the reflection is this much taller than the bank it mirrors
  const GUST_SECONDS = 1.6; // a gust delivers its kick over this long
  const SWAY_PAD = 0.02; // a swaying lattice reaches this far past each side of the window
  const POINTER_RADIUS = 0.05; // bank widths
  const POINTER_HURRY = 1.5; // rad/s added under the pointer
  const SKY_TOP = [4, 7, 15];
  const WATER = [7, 13, 24];
  const CANOPY = [9, 15, 26];
  const TRUNK = 'rgba(2, 4, 9, 0.85)';
  const MIST = '120, 150, 170';
  const MIST_SPEEDS = [4, 7, 11]; // pixels per second

  const root = document.documentElement;
  const isPreview = root.classList.contains('is-preview');
  const seed = Gallery.seedFromUrl(CONFIG.seed);
  const canvas = document.querySelector('.piece-canvas');
  const pointer = isPreview ? { position: null } : Gallery.trackCanvasPointer(canvas, true);

  const cosLag = Math.cos(CONFIG.lag);
  const sinLag = Math.sin(CONFIG.lag);
  const cosDepth = Math.cos(CONFIG.depthLag);
  const sinDepth = Math.sin(CONFIG.depthLag);
  const flashOnly = CONFIG.spriteLight === 'flash';

  // Everything that must outlive a resize lives here, outside setup.
  let lattices = [];
  let layoutKey = '';
  let warmed = false;
  let age = 0; // seconds simulated, warm up included
  let simTime = 0; // seconds simulated since the first frame
  let tempoAt = -1e9;
  let backlog = 0;
  let clock = 0; // seconds drawn; drives the bob, the mist, the ripples and the sway
  const gustRandom = Gallery.createRandom(seed + 71);
  let nextGust = Infinity;
  let gusts = [];
  let view = null; // sizes, offscreen canvases and gradients for the current window

  function smoothstep(from, to, x) {
    const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
  }

  // Sprite and haze colours for each step of local agreement, as flat r, g, b tables.
  const spriteLut = new Float32Array(BUCKETS * 3);
  const hazeLut = new Float32Array(BUCKETS * 3);
  for (let b = 0; b < BUCKETS; b++) {
    const r = b / (BUCKETS - 1);
    let colour;
    let haze;
    if (CONFIG.mono) {
      colour = r < CONFIG.mono.emberBelow ? CONFIG.mono.ember : CONFIG.mono.flash;
      haze = CONFIG.mono.haze;
    } else {
      const c = CONFIG.colours;
      const t = smoothstep(c.from, c.to, r);
      colour = t < 0.5 ? Gallery.mix(c.disagree, c.between, t * 2) : Gallery.mix(c.between, c.agree, t * 2 - 1);
      haze = colour;
    }
    for (let k = 0; k < 3; k++) {
      spriteLut[b * 3 + k] = colour[k];
      hazeLut[b * 3 + k] = haze[k];
    }
  }

  function layerSpecs(bank) {
    if (CONFIG.layers) return CONFIG.layers;
    const grid = Gallery.gridForBudget(CONFIG.cellBudget, bank, 8);
    return [{ cols: grid.width, rows: grid.height, top: 0, bias: CONFIG.canopyBias, scale: 1, alpha: 1, sway: 0, tone: 1 }];
  }

  // One lattice of phase oscillators. Arrays carry a one cell border of empty cells, so the
  // neighbour sums need no edge tests: an empty cell holds cos = sin = 0 and pulls nothing.
  function createLattice(spec, index, old) {
    const cols = spec.cols;
    const rows = spec.rows;
    const stride = cols + 2;
    const size = stride * (rows + 2);
    const random = Gallery.createRandom(seed + 1000 * (index + 1));
    const L = {
      spec: spec,
      cols: cols,
      rows: rows,
      stride: stride,
      pad: spec.sway > 0 ? SWAY_PAD : 0,
      theta: new Float64Array(size),
      cos: new Float32Array(size),
      sin: new Float32Array(size),
      active: new Uint8Array(size),
      weight: new Float32Array(size), // 1 / summed weight of the neighbours that exist
      base: new Float32Array(size), // natural rate before the tempo offsets
      fixed: new Float32Array(size), // the fixed random part of the tempo offset
      omega: new Float32Array(size),
      glow: new Float32Array(size),
      flash: new Float32Array(size),
      order: new Float32Array(size),
      hazeR: new Float32Array(size),
      hazeG: new Float32Array(size),
      hazeB: new Float32Array(size),
      blurR: new Float32Array(size),
      blurG: new Float32Array(size),
      blurB: new Float32Array(size),
      front: null, // the next nearer lattice
      frontCell: null, // for each cell, the cell of `front` at the same place, or -1
      cells: null, // indices of the cells that hold a firefly
      tempoNoise: null,
    };

    // Canopy: three octave noise plus a bias toward the waterline, cut at the level that leaves
    // the wanted share of cells. The top of the lattice is thinned so the edge is ragged sky.
    const canopyNoise = Gallery.createLayeredNoise(random, 3);
    const field = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      const v = (y + 0.5) / rows;
      for (let x = 0; x < cols; x++) {
        field[y * cols + x] = canopyNoise(x * MASK_SCALE + 11.3, y * MASK_SCALE + 4.7) +
          spec.bias * v - 0.6 * Math.max(0, 1 - v / SKY_BAND);
      }
    }
    const sorted = Float32Array.from(field).sort();
    const cut = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * (1 - CONFIG.activeShare)))];

    const rate = TAU / CONFIG.period;
    const channel = CONFIG.channel;
    const pace = CONFIG.pacemaker;
    const list = [];
    for (let y = 0; y < rows; y++) {
      const v = (y + 0.5) / rows;
      const channelMid = channel ? cols * (channel.top + (channel.bottom - channel.top) * v) : 0;
      for (let x = 0; x < cols; x++) {
        const i = (y + 1) * stride + x + 1;
        let on = field[y * cols + x] > cut;
        let cellRate = rate;
        if (channel) {
          if (Math.abs(x + 0.5 - channelMid) < channel.width / 2) on = false;
          if (x + 0.5 > channelMid) cellRate = TAU / channel.rightPeriod;
        }
        if (pace && Math.hypot(x + 0.5 - pace.u * cols, y + 0.5 - pace.v * rows) <= pace.radius) {
          on = true;
          cellRate = rate * (1 + pace.faster);
        }
        L.base[i] = cellRate;
        L.fixed[i] = random.range(-1, 1);
        L.theta[i] = CONFIG.start === 'random' ? random.range(0, TAU) : 3.2 + random.range(-CONFIG.start, CONFIG.start);
        if (on) {
          L.active[i] = 1;
          list.push(i);
        }
      }
    }
    L.cells = Int32Array.from(list);

    // A firefly's place inside its cell, and the phase of its hover.
    L.jx = new Float32Array(list.length);
    L.jy = new Float32Array(list.length);
    L.bob = new Float32Array(list.length);
    L.leaf = new Float32Array(list.length);
    for (let k = 0; k < list.length; k++) {
      L.jx[k] = random.range(-JITTER, JITTER);
      L.jy[k] = random.range(-JITTER, JITTER);
      L.bob[k] = random.range(0, TAU);
      L.leaf[k] = random.next();
    }
    L.px = new Float32Array(list.length);
    L.py = new Float32Array(list.length);
    L.trunkSeed = Math.floor(random.next() * 1e9);
    L.tempoNoise = Gallery.createNoise(random);

    // Orthogonal neighbours weigh 1, diagonal ones 0.5, and only those that exist count.
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const a = L.active;
      const sum = a[i - 1] + a[i + 1] + a[i - stride] + a[i + stride] +
        0.5 * (a[i - stride - 1] + a[i - stride + 1] + a[i + stride - 1] + a[i + stride + 1]);
      L.weight[i] = sum > 0 ? 1 / sum : 0;
      L.order[i] = 1;
    }

    // After a resize that changes the grid, the phases are read from the old grid.
    if (old) {
      for (let y = 0; y < rows; y++) {
        const oy = Math.min(old.rows - 1, Math.floor(((y + 0.5) / rows) * old.rows));
        for (let x = 0; x < cols; x++) {
          const ox = Math.min(old.cols - 1, Math.floor(((x + 0.5) / cols) * old.cols));
          const from = (oy + 1) * old.stride + ox + 1;
          const to = (y + 1) * stride + x + 1;
          L.theta[to] = old.theta[from];
          L.glow[to] = L.active[to] ? old.glow[from] : 0;
        }
      }
    }
    return L;
  }

  // Where a cell sits on the bank, as fractions: u across the window, v from the top of the
  // bank down to the waterline. Sway is left out, so these are rest positions.
  function cellU(L, x) {
    return -L.pad + ((x + 0.5) / L.cols) * (1 + 2 * L.pad);
  }

  function cellV(L, y) {
    return L.spec.top + ((y + 0.5) / L.rows) * (1 - L.spec.top);
  }

  function buildLattices(specs) {
    const previous = lattices;
    lattices = specs.map(function (spec, index) {
      return createLattice(spec, index, previous[index] || null);
    });
    // Each farther lattice learns which cell of the next nearer one covers each of its own cells.
    for (let n = 0; n + 1 < lattices.length; n++) {
      const L = lattices[n];
      const F = lattices[n + 1];
      L.front = F;
      L.frontCell = new Int32Array(L.theta.length).fill(-1);
      for (let k = 0; k < L.cells.length; k++) {
        const i = L.cells[k];
        const x = (i % L.stride) - 1;
        const y = Math.floor(i / L.stride) - 1;
        const fx = Math.floor(((cellU(L, x) + F.pad) / (1 + 2 * F.pad)) * F.cols);
        const fy = Math.floor(((cellV(L, y) - F.spec.top) / (1 - F.spec.top)) * F.rows);
        if (fx < 0 || fy < 0 || fx >= F.cols || fy >= F.rows) continue;
        const j = (fy + 1) * F.stride + fx + 1;
        if (F.active[j]) L.frontCell[i] = j;
      }
    }
  }

  // Natural tempos: a slow drifting smooth noise plus a fixed random part for each cell.
  function refreshTempos() {
    const drift = age * TEMPO_DRIFT;
    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      for (let k = 0; k < L.cells.length; k++) {
        const i = L.cells[k];
        const x = (i % L.stride) - 1;
        const y = Math.floor(i / L.stride) - 1;
        const smooth = 2 * L.tempoNoise(x * TEMPO_SCALE + drift, y * TEMPO_SCALE + drift * 0.4) - 1;
        L.omega[i] = L.base[i] * (1 + CONFIG.spread * (SMOOTH_SHARE * smooth + (1 - SMOOTH_SHARE) * L.fixed[i]));
      }
    }
    tempoAt = age;
  }

  // A gust: every firefly inside a disc gets a random phase kick, strongest at the centre.
  function startGust() {
    const u = gustRandom.range(0.12, 0.88);
    const v = gustRandom.range(0.3, 0.92);
    const random = Gallery.createRandom(Math.floor(gustRandom.next() * 1e9));
    const aspect = view ? view.width / view.bankHeight : 2.58;
    const radius = CONFIG.gust.radius;
    const gust = { left: GUST_SECONDS, parts: [] };
    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      const cells = [];
      const kicks = [];
      for (let k = 0; k < L.cells.length; k++) {
        const i = L.cells[k];
        const du = cellU(L, (i % L.stride) - 1) - u;
        const dv = (cellV(L, Math.floor(i / L.stride) - 1) - v) / aspect;
        const d = (du * du + dv * dv) / (radius * radius);
        const kick = random.next();
        if (d >= 1) continue;
        cells.push(i);
        kicks.push(kick * CONFIG.gust.turns * TAU * (1 - d) * (1 - d));
      }
      gust.parts.push({ lattice: L, cells: cells, kicks: kicks });
    }
    gusts.push(gust);
  }

  function blowGusts(dt) {
    for (let g = gusts.length - 1; g >= 0; g--) {
      const gust = gusts[g];
      const share = Math.min(dt, gust.left) / GUST_SECONDS;
      for (let p = 0; p < gust.parts.length; p++) {
        const part = gust.parts[p];
        const theta = part.lattice.theta;
        for (let m = 0; m < part.cells.length; m++) {
          theta[part.cells[m]] += part.kicks[m] * share;
        }
      }
      gust.left -= dt;
      if (gust.left <= 0) gusts.splice(g, 1);
    }
  }

  // The pointer hurries the fireflies under it, so rings of light leave the place it rests.
  // A pointer over the water reaches the fireflies whose reflection it touches.
  function hurryUnderPointer(dt) {
    const at = pointer.position;
    if (!at || !view) return;
    const u = at.x / view.width;
    const v = at.y <= view.bankHeight
      ? at.y / view.bankHeight
      : 1 - (at.y - view.bankHeight) / STRETCH / view.bankHeight;
    if (v < 0) return;
    const aspect = view.width / view.bankHeight;
    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      const spanU = (1 + 2 * L.pad) / L.cols;
      const spanV = (1 - L.spec.top) / L.rows;
      const x0 = Math.max(0, Math.floor((u - POINTER_RADIUS + L.pad) / spanU));
      const x1 = Math.min(L.cols - 1, Math.ceil((u + POINTER_RADIUS + L.pad) / spanU));
      const y0 = Math.max(0, Math.floor((v - POINTER_RADIUS * aspect - L.spec.top) / spanV));
      const y1 = Math.min(L.rows - 1, Math.ceil((v + POINTER_RADIUS * aspect - L.spec.top) / spanV));
      for (let y = y0; y <= y1; y++) {
        const dv = (cellV(L, y) - v) / aspect;
        for (let x = x0; x <= x1; x++) {
          const i = (y + 1) * L.stride + x + 1;
          if (!L.active[i]) continue;
          const du = cellU(L, x) - u;
          const d = (du * du + dv * dv) / (POINTER_RADIUS * POINTER_RADIUS);
          if (d < 1) L.theta[i] += POINTER_HURRY * (1 - d) * (1 - d) * dt;
        }
      }
    }
  }

  // One Euler step of the Sakaguchi Kuramoto lattice:
  //   dtheta_i/dt = omega_i + K * (mean_j w_ij sin(theta_j - theta_i - alpha) + sin(alpha))
  // With C and S the weighted neighbour sums of cos and sin, the sum of sines is
  // S cos(theta_i + alpha) - C sin(theta_i + alpha), and sqrt(C^2 + S^2) over the weight sum
  // is the local agreement r_i. So each cell costs two trig calls and some additions.
  function step(dt) {
    if (age - tempoAt >= TEMPO_EVERY) refreshTempos();

    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      const cells = L.cells;
      const theta = L.theta;
      const cos = L.cos;
      const sin = L.sin;
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k];
        cos[i] = Math.cos(theta[i]);
        sin[i] = Math.sin(theta[i]);
      }
    }

    const K = CONFIG.coupling;
    const power = CONFIG.flashPower;
    const fade = Math.pow(0.5, dt / CONFIG.glowHalfLife);
    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      const cells = L.cells;
      const theta = L.theta;
      const cos = L.cos;
      const sin = L.sin;
      const weight = L.weight;
      const omega = L.omega;
      const glow = L.glow;
      const flash = L.flash;
      const order = L.order;
      const w = L.stride;
      const front = L.front;
      const frontCell = L.frontCell;
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k];
        const ci = cos[i];
        const si = sin[i];
        let rate = omega[i];
        const inv = weight[i];
        if (inv > 0) {
          const C = cos[i - 1] + cos[i + 1] + cos[i - w] + cos[i + w] +
            0.5 * (cos[i - w - 1] + cos[i - w + 1] + cos[i + w - 1] + cos[i + w + 1]);
          const S = sin[i - 1] + sin[i + 1] + sin[i - w] + sin[i + w] +
            0.5 * (sin[i - w - 1] + sin[i - w + 1] + sin[i + w - 1] + sin[i + w + 1]);
          rate += K * ((S * (ci * cosLag - si * sinLag) - C * (si * cosLag + ci * sinLag)) * inv + sinLag);
          order[i] = Math.sqrt(C * C + S * S) * inv;
        }
        if (front) {
          const j = frontCell[i];
          if (j >= 0) {
            rate += CONFIG.depthPull * (front.sin[j] * (ci * cosDepth - si * sinDepth) -
              front.cos[j] * (si * cosDepth + ci * sinDepth) + sinDepth);
          }
        }
        let next = theta[i] + rate * dt;
        if (next >= TAU) next -= TAU * Math.floor(next / TAU);
        else if (next < 0) next += TAU * Math.ceil(-next / TAU);
        theta[i] = next;

        const b = ci > 0 ? Math.pow(ci, power) : 0;
        flash[i] = b;
        const g = glow[i] * fade;
        glow[i] = b > g ? b : g;
      }
    }

    if (gusts.length) blowGusts(dt);
    if (pointer.position) hurryUnderPointer(dt);
    age += dt;
    if (warmed) {
      simTime += dt;
      if (CONFIG.gust && simTime >= nextGust) {
        startGust();
        nextGust = simTime + gustRandom.range(CONFIG.gust.every[0], CONFIG.gust.every[1]);
      }
    }
  }

  // The piece opens some way into the night: the lattice is advanced before the first frame, by a
  // fixed number of steps so every visit with the same seed sees the same night.
  function warmUp() {
    const coarse = Math.round(CONFIG.warmUp / CONFIG.warmStep);
    for (let n = 0; n < coarse; n++) step(CONFIG.warmStep);
    for (let n = 0; n < 30; n++) step(STEP);
    warmed = true;
    if (CONFIG.gust) nextGust = gustRandom.range(CONFIG.gust.every[0], CONFIG.gust.every[1]);
  }

  function offscreen(width, height, density) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(width * density));
    c.height = Math.max(1, Math.round(height * density));
    const g = c.getContext('2d');
    g.setTransform(density, 0, 0, density, 0, 0);
    return { canvas: c, ctx: g };
  }

  function rgb(c, alpha) {
    return 'rgba(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ', ' + alpha + ')';
  }

  // One soft round light for each colour step, with a paler core.
  function buildSprites(radius, density) {
    const sprites = [];
    const px = Math.max(2, Math.ceil(radius * density));
    for (let b = 0; b < BUCKETS; b++) {
      const c = document.createElement('canvas');
      c.width = px * 2;
      c.height = px * 2;
      const g = c.getContext('2d');
      const colour = [spriteLut[b * 3], spriteLut[b * 3 + 1], spriteLut[b * 3 + 2]];
      const core = Gallery.mix(colour, [255, 255, 255], 0.22);
      const glow = g.createRadialGradient(px, px, 0, px, px, px);
      glow.addColorStop(0, rgb(core, 1));
      glow.addColorStop(0.22, rgb(colour, 0.92));
      glow.addColorStop(0.55, rgb(colour, 0.3));
      glow.addColorStop(1, rgb(colour, 0));
      g.fillStyle = glow;
      g.fillRect(0, 0, px * 2, px * 2);
      sprites.push(c);
    }
    return sprites;
  }

  // Cuts the river arm out of a bank sized canvas, so neither leaves nor light spill into it.
  // The cut is a little narrower than the empty cells, so a few leaves still overhang its edges.
  function carveChannel(g, L, shift) {
    const channel = CONFIG.channel;
    if (!channel) return;
    const half = channel.width / 2 - 0.9;
    const top = L.x0 + shift + L.cols * channel.top * L.cw;
    const bottom = L.x0 + shift + L.cols * channel.bottom * L.cw;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = 1;
    g.fillStyle = '#000';
    g.beginPath();
    g.moveTo(top - half * L.cw, L.y0);
    g.lineTo(top + half * L.cw, L.y0);
    g.lineTo(bottom + half * L.cw, view.bankHeight);
    g.lineTo(bottom - half * L.cw, view.bankHeight);
    g.closePath();
    g.fill();
    g.restore();
  }

  // The canopy of one lattice as a dark leafy mass, with a few trunks and prop roots down to
  // the waterline. A layer's tone lifts a far canopy toward the haze and sinks a near one.
  function buildSilhouette(L, density) {
    const width = view.width * (1 + 2 * L.pad);
    const layer = offscreen(width, view.bankHeight, density);
    const g = layer.ctx;
    const tone = L.spec.tone;
    g.fillStyle = rgb([CANOPY[0] * tone, CANOPY[1] * tone, CANOPY[2] * tone], 1);
    const shift = view.width * L.pad;
    g.beginPath();
    for (let k = 0; k < L.cells.length; k++) {
      const x = L.px[k] + shift;
      const leaf = 0.75 + 0.5 * L.leaf[k];
      g.moveTo(x + L.cw * leaf, L.py[k]);
      g.ellipse(x, L.py[k], L.cw * leaf, L.ch * leaf, 0, 0, TAU);
    }
    g.fill();

    const random = Gallery.createRandom(L.trunkSeed);
    const count = Math.max(4, Math.min(14, Math.round(view.width / 130)));
    g.strokeStyle = TRUNK;
    g.lineCap = 'round';
    const bottom = L.rows * L.stride + 1; // first cell of the last row
    for (let n = 0; n < count; n++) {
      const col = Math.floor(random.range(0.02, 0.98) * L.cols);
      const tall = random.range(0.22, 0.46) * view.bankHeight * (1 - L.spec.top);
      const lean = random.range(-0.5, 0.5) * tall * 0.3;
      const bend = random.range(-0.5, 0.5) * tall * 0.25;
      const thick = Math.max(0.6, random.range(1.4, 3) * L.spec.scale * Math.min(1, view.width / 900));
      const roots = random.range(0.05, 0.11) * view.bankHeight;
      const fork = random.range(0.2, 0.4) * tall;
      if (!L.active[bottom + col]) continue; // no tree stands in open water
      const x = L.x0 + shift + (col + 0.5) * L.cw;
      const y = view.bankHeight;
      // The trunk tapers as it climbs: it is stroked in short pieces of falling width.
      const pieces = 10;
      let fromX = x;
      let fromY = y;
      for (let p = 1; p <= pieces; p++) {
        const t = p / pieces;
        const toX = x + 2 * (1 - t) * t * bend + t * t * lean;
        const toY = y - tall * t;
        g.lineWidth = thick * (1.5 - 1.1 * t);
        g.beginPath();
        g.moveTo(fromX, fromY);
        g.lineTo(toX, toY);
        g.stroke();
        fromX = toX;
        fromY = toY;
      }
      g.lineWidth = thick * 0.4;
      for (let side = -1; side <= 1; side += 2) {
        g.beginPath();
        g.moveTo(fromX, fromY);
        g.quadraticCurveTo(fromX + side * fork * 0.2, fromY - fork * 0.5, fromX + side * fork * 0.55, fromY - fork);
        g.stroke();
      }
      g.lineWidth = thick * 0.7;
      for (let side = -1; side <= 1; side += 2) {
        g.beginPath();
        g.moveTo(x + bend * 0.1, y - roots);
        g.quadraticCurveTo(x + side * roots * 0.45, y - roots * 0.8, x + side * roots * 0.6, y);
        g.stroke();
      }
    }
    carveChannel(g, L, shift);
    return layer.canvas;
  }

  // A wide band of soft wisps that repeats sideways, so it can drift for ever.
  function buildMist(random, height) {
    const period = Math.max(view.width * 1.4, 480);
    const scale = 0.25; // mist is smooth, so a quarter of the resolution is enough
    const band = offscreen(period, height, scale);
    const g = band.ctx;
    const wisps = 12;
    for (let n = 0; n < wisps; n++) {
      const x = random.next() * period;
      const y = height * random.range(0.35, 0.7);
      const rx = period * random.range(0.1, 0.24);
      const ry = height * random.range(0.22, 0.5);
      const strength = random.range(0.35, 0.8);
      for (let copy = -1; copy <= 1; copy++) {
        g.save();
        g.translate(x + copy * period, y);
        g.scale(rx, ry);
        const wisp = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        wisp.addColorStop(0, 'rgba(' + MIST + ', ' + strength + ')');
        wisp.addColorStop(0.5, 'rgba(' + MIST + ', ' + strength * 0.42 + ')');
        wisp.addColorStop(1, 'rgba(' + MIST + ', 0)');
        g.fillStyle = wisp;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
    }
    return { canvas: band.canvas, period: period, height: height, offset: random.next() * period };
  }

  function setup(ctx, size) {
    const density = canvas.width / size.width;
    // The waterline sits on a whole device pixel, so the light canvases cover the bank exactly
    // at any pixel density and no half cleared row is left to build up light.
    const bankHeight = Math.round(size.height * WATERLINE * density) / density;
    const bank = { width: size.width, height: bankHeight };

    const specs = layerSpecs(bank);
    const key = specs.map(function (s) { return s.cols + 'x' + s.rows; }).join(',');
    view = { width: size.width, height: size.height, bankHeight: bankHeight, density: density };
    if (key !== layoutKey) {
      buildLattices(specs);
      layoutKey = key;
      refreshTempos();
      gusts = [];
    }
    if (!warmed) warmUp();

    // Screen places, sprites, haze buffers and light canvases for this window.
    const baseline = Gallery.gridForBudget(CONFIG.cellBudget, bank, 8);
    const small = Math.min(1, size.width / 1000); // pixel sized motions shrink in a small window
    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      L.x0 = -L.pad * size.width;
      L.y0 = L.spec.top * bankHeight;
      L.cw = (size.width * (1 + 2 * L.pad)) / L.cols;
      L.ch = (bankHeight - L.y0) / L.rows;
      for (let k = 0; k < L.cells.length; k++) {
        const i = L.cells[k];
        L.px[k] = L.x0 + ((i % L.stride) - 1 + 0.5 + L.jx[k]) * L.cw;
        L.py[k] = L.y0 + (Math.floor(i / L.stride) - 1 + 0.5 + L.jy[k]) * L.ch;
      }
      L.radius = Math.max(1.1, SPRITE_RADIUS * L.spec.scale * (size.width / baseline.width));
      L.sprites = buildSprites(L.radius, density);
      L.haze = Gallery.createPixelBuffer(L.cols, L.rows);
      L.light = offscreen(size.width, bankHeight, density);
      L.swayPx = L.spec.sway * small;
      L.silhouette = buildSilhouette(L, density);
    }
    view.bob = BOB_PX * Math.min(1, lattices[lattices.length - 1].cw / 8);
    view.ripple = RIPPLE_PX * Math.min(1, Math.max(0.4, size.height / 700));

    // Ground: night sky into dark water. One canopy is still, so it is painted in here once.
    const ground = offscreen(size.width, size.height, density);
    const sky = ground.ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, rgb(SKY_TOP, 1));
    sky.addColorStop(WATERLINE, rgb(Gallery.mix(SKY_TOP, WATER, 0.8), 1));
    sky.addColorStop(1, rgb(WATER, 1));
    ground.ctx.fillStyle = sky;
    ground.ctx.fillRect(0, 0, size.width, size.height);
    if (lattices.length === 1) {
      ground.ctx.drawImage(lattices[0].silhouette, 0, 0, size.width, bankHeight);
    }
    view.ground = ground.canvas;

    const far = Math.hypot(size.width, size.height) / 2;
    view.vignette = ctx.createRadialGradient(size.width / 2, size.height * 0.52, far * 0.45, size.width / 2, size.height * 0.52, far * 1.05);
    view.vignette.addColorStop(0, 'rgba(1, 2, 6, 0)');
    view.vignette.addColorStop(1, 'rgba(1, 2, 6, 0.62)');

    // Mist. One canopy has three bands just above the waterline. Layered canopies have one band
    // behind each nearer layer and one in front of them all.
    const mistRandom = Gallery.createRandom(seed + 303);
    view.mist = [];
    for (let n = 0; n < 3; n++) {
      const behind = lattices.length > 1 ? lattices[n + 1] : null; // the canopy this band lies behind
      const height = bankHeight * (behind ? 0.36 : [0.3, 0.2, 0.13][n]);
      const band = buildMist(mistRandom, height);
      band.y = behind
        ? bankHeight * (behind.spec.top + 0.3 * (1 - behind.spec.top)) - height * 0.55
        : bankHeight * 1.02 - height * 0.8;
      band.speed = MIST_SPEEDS[n] * small;
      view.mist.push(band);
    }

    render(ctx);
  }

  function drawMist(ctx, band) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = CONFIG.mist;
    ctx.imageSmoothingEnabled = true;
    let x = -((band.offset + band.speed * clock) % band.period);
    while (x < view.width) {
      ctx.drawImage(band.canvas, x, band.y, band.period, band.height);
      x += band.period;
    }
    ctx.globalAlpha = 1;
  }

  // Haze: colour times glow for each cell, softened by a small blur, as one pixel per cell.
  function paintHaze(L) {
    const cells = L.cells;
    const w = L.stride;
    const glow = L.glow;
    const order = L.order;
    const hr = L.hazeR;
    const hg = L.hazeG;
    const hb = L.hazeB;
    const br = L.blurR;
    const bg = L.blurG;
    const bb = L.blurB;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k];
      const g = glow[i];
      const b = Math.min(BUCKETS - 1, (order[i] * (BUCKETS - 1) + 0.5) | 0) * 3;
      hr[i] = hazeLut[b] * g;
      hg[i] = hazeLut[b + 1] * g;
      hb[i] = hazeLut[b + 2] * g;
    }
    for (let y = 1; y <= L.rows; y++) {
      for (let i = y * w + 1, end = y * w + L.cols; i <= end; i++) {
        br[i] = (hr[i - 1] + 2 * hr[i] + hr[i + 1]) * 0.25;
        bg[i] = (hg[i - 1] + 2 * hg[i] + hg[i + 1]) * 0.25;
        bb[i] = (hb[i - 1] + 2 * hb[i] + hb[i + 1]) * 0.25;
      }
    }
    const data = L.haze.image.data;
    let p = 0;
    for (let y = 1; y <= L.rows; y++) {
      for (let i = y * w + 1, end = y * w + L.cols; i <= end; i++) {
        data[p] = (br[i - w] + 2 * br[i] + br[i + w]) * 0.25;
        data[p + 1] = (bg[i - w] + 2 * bg[i] + bg[i + w]) * 0.25;
        data[p + 2] = (bb[i - w] + 2 * bb[i] + bb[i + w]) * 0.25;
        data[p + 3] = 255;
        p += 4;
      }
    }
    L.haze.ctx.putImageData(L.haze.image, 0, 0);
  }

  // The haze and the fireflies of one lattice, on its own canvas, so the reflection can reuse it.
  // Where a nearer canopy stands in front, the lights are cut away.
  function paintLights(L, sway, swing) {
    const g = L.light.ctx;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, view.width, view.bankHeight);
    paintHaze(L);
    g.globalCompositeOperation = 'lighter';
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.globalAlpha = Math.min(1, CONFIG.hazeAlpha * L.spec.alpha);
    g.drawImage(L.haze.canvas, L.x0 + sway, L.y0, L.cw * L.cols, L.ch * L.rows);

    const cells = L.cells;
    const light = flashOnly ? L.flash : L.glow;
    const order = L.order;
    const dim = CONFIG.mono ? CONFIG.mono.dim : null;
    const r = L.radius;
    const turn = TAU * BOB_HZ * clock;
    const bob = view.bob;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k];
      let a = light[i];
      if (a <= VISIBLE) continue;
      const o = order[i] > 1 ? 1 : order[i];
      if (dim) a *= dim[0] + dim[1] * o;
      a *= L.spec.alpha;
      g.globalAlpha = a > 1 ? 1 : a;
      const phase = turn + L.bob[k];
      g.drawImage(
        L.sprites[(o * (BUCKETS - 1) + 0.5) | 0],
        L.px[k] + sway + bob * 0.5 * Math.cos(phase * 0.71) - r,
        L.py[k] + bob * Math.sin(phase) - r,
        r * 2,
        r * 2
      );
    }
    g.globalAlpha = 1;
    carveChannel(g, L, sway);
    for (let F = L.front; F; F = F.front) {
      g.globalCompositeOperation = 'destination-out';
      g.drawImage(F.silhouette, F.x0 + F.swayPx * swing, 0, view.width * (1 + 2 * F.pad), view.bankHeight);
    }
  }

  // The lights again, mirrored below the waterline in strips that slide sideways like ripples.
  function drawReflection(ctx) {
    const waterHeight = view.height - view.bankHeight;
    const strip = waterHeight / STRIPS;
    const source = strip / STRETCH;
    ctx.globalCompositeOperation = 'lighter';
    const snap = view.density;
    for (let s = 0; s < STRIPS; s++) {
      // Strip edges sit on whole device pixels, so neighbours neither overlap nor leave a gap.
      const y = Math.round((view.bankHeight + s * strip) * snap) / snap;
      const below = Math.round((view.bankHeight + (s + 1) * strip) * snap) / snap;
      if (below <= y) continue;
      const slide = view.ripple * Math.sin((TAU * (y + strip / 2)) / RIPPLE_WAVE + RIPPLE_SPEED * clock);
      ctx.globalAlpha = CONFIG.reflection * (1 - (s + 0.5) / STRIPS);
      ctx.save();
      ctx.translate(slide, below);
      ctx.scale(1, -1);
      for (let n = 0; n < lattices.length; n++) {
        const light = lattices[n].light.canvas;
        ctx.drawImage(
          light,
          0, (view.bankHeight - (s + 1) * source) * view.density, light.width, source * view.density,
          -RIPPLE_PX, 0, view.width + 2 * RIPPLE_PX, below - y
        );
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // Layers, back to front: ground and canopy, haze, fireflies, reflection, mist.
  function render(ctx) {
    const layered = lattices.length > 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(view.ground, 0, 0, view.width, view.height);

    const swing = Math.sin((TAU * clock) / CONFIG.swayPeriod);
    for (let n = 0; n < lattices.length; n++) {
      const L = lattices[n];
      const sway = L.swayPx * swing;
      if (layered) {
        if (n > 0) drawMist(ctx, view.mist[n - 1]);
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(L.silhouette, L.x0 + sway, 0, view.width * (1 + 2 * L.pad), view.bankHeight);
      }
      paintLights(L, sway, swing);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(L.light.canvas, 0, 0, view.width, view.bankHeight);
    }

    drawReflection(ctx);
    for (let n = layered ? lattices.length - 1 : 0; n < view.mist.length; n++) drawMist(ctx, view.mist[n]);

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = view.vignette;
    ctx.fillRect(0, 0, view.width, view.height);
  }

  function draw(ctx, size, dt) {
    backlog += dt;
    let steps = Math.floor(backlog / STEP + 1e-6);
    if (steps > MAX_STEPS) {
      steps = MAX_STEPS;
      backlog = 0; // a slow frame drops what it cannot catch up
    } else {
      backlog -= steps * STEP;
    }
    for (let n = 0; n < steps; n++) step(STEP);
    clock += dt;
    render(ctx);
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
    canvas: canvas,
    setup: setup,
    draw: draw,
    cycle: 0, // the night never comes to an end, so the piece is never restarted
  });
})();
