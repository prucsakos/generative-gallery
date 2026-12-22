// A Bowed Plate Sifts Its Salt into Silent Lines.
// A Chladni figure: salt grains on a bowed brass plate are driven off every part that
// vibrates and come to rest on the nodal lines, where the plate stays still. Nothing is
// drawn as a line; each figure is only the place where loose grains stopped moving.
//
// buildPlate(config) below is the engine, and BASELINE inside it holds every value and
// switch. CONFIG lists this piece's departures from BASELINE: a long decay of the sand
// layer, so each migrating grain leaves a comet tail.
(function () {
  'use strict';

  const CONFIG = {
    // The sand layer forgets slowly, so each moving grain paints its path.
    seed: 1784,
    tau: 0.9, // a trail takes about 4 s to fall to 1 percent
    trailWeight: 12,
    jitter: 0.0110,
    freshSalt: 0.015,
  };

  function buildPlate(config) {
    const BASELINE = {
      seed: 1787,
      // Switches.
      fieldKind: 'square pair', // or 'five waves'
      boundary: 'square', // or 'circle'
      scoreMode: 'chords', // 'chords' timed holds, 'phi' change when the sweep returns, 'glide' no chords
      mist: false,
      cinderFraction: 0,
      // The score. A chord is [n, m] on the square plate, or q whole waves on the round one.
      chords: [[1, 2], [1, 3], [2, 3], [1, 4], [2, 4], [3, 4]],
      hold: 18,
      fade: 5,
      phiSwing: 0.22,
      phiPeriod: 37,
      phiSweep: 0, // seconds for a full difference-sum-difference sweep; 0 means only breathe
      glide: null, // { n: [centre, swing, period], m: [centre, swing, period] }
      // Grains.
      grainDivisor: 22,
      grainMin: 9000,
      grainMax: 30000,
      drift: 0.0035,
      jitter: 0.0075,
      stepClamp: 0.012,
      freshSalt: 0.005, // share of the grains lifted and dropped again, per second
      restSpread: 0.03, // each grain rests on its own contour u = c near zero, so a line is a ridge
      // Sand layer.
      gridCap: 720,
      tau: 0.16,
      trailWeight: 3.5,
      // Colour.
      ramp: [[0, '#efe6d2'], [0.30, '#6fb7a2'], [0.65, '#e0622a'], [1, '#8a2a12']],
      breathColour: [224, 98, 42],
      breathAlpha: 0.07,
      hairline: 'rgba(196, 164, 110, 0.20)',
      cinderWeight: 2.5,
      halo: 0.35, // strength of the soft light that the salt throws around itself
      vignette: 0.55,
      // Plates, back to front. scale: plate side; share: of the grains; grid: of the grid side;
      // tint: mix toward verdigris; bright: brightness; delay: seconds late; sway: pixels.
      layers: [{ scale: 1, share: 1, grid: 1, tint: 0, bright: 1, delay: 0, sway: 0 }],
    };
    const cfg = Object.assign({}, BASELINE, config);

    const TAU = Gallery.TAU;
    const FIVE = cfg.fieldKind === 'five waves';
    const CIRCLE = cfg.boundary === 'circle';
    const VERDIGRIS = [111, 183, 162];
    const EMBER = [224 / 255, 98 / 255, 42 / 255];
    const TOUCH_RADIUS_SQ = 0.11 * 0.11; // the pointer's reach, in plate units
    const TOUCH_JITTER = 0.014;
    const BREATH = 96;

    // Sine and cosine by table: the grains ask for up to 700 thousand values a frame.
    const TRIG = 16384;
    const MASK = TRIG - 1;
    const COS = new Float32Array(TRIG);
    const SIN = new Float32Array(TRIG);
    for (let i = 0; i < TRIG; i++) {
      COS[i] = Math.cos((i / TRIG) * TAU);
      SIN[i] = Math.sin((i / TRIG) * TAU);
    }

    // Tone map 255 * (1 - exp(-v)) by table, 256 steps per unit of v, up to v = 8.
    const TONE_SCALE = 256;
    const TONE_SIZE = 2048;
    const TONE = new Uint8Array(TONE_SIZE);
    for (let i = 0; i < TONE_SIZE; i++) {
      TONE[i] = Math.round(255 * (1 - Math.exp(-(i + 0.5) / TONE_SCALE)));
    }

    const isPreview = document.documentElement.classList.contains('is-preview');
    const canvas = document.querySelector('.piece-canvas');
    const seed = Gallery.seedFromUrl(cfg.seed);

    // The score: the chords in an order from the seed. All chords differ, so none follows itself.
    const scoreRandom = Gallery.createRandom(seed + 11);
    const order = cfg.chords.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(scoreRandom.next() * (i + 1));
      const held = order[i];
      order[i] = order[j];
      order[j] = held;
    }
    const seedPhase = scoreRandom.range(0, TAU);
    const glideA = scoreRandom.range(0, TAU);
    const glideB = scoreRandom.range(0, TAU);
    // Jitter angles and the places where fresh salt lands: one stream that runs on.
    const live = Gallery.createRandom(seed + 23);

    const pointer = Gallery.trackCanvasPointer(canvas, true);

    let width = 0;
    let height = 0;
    let plate = 0; // S, the plate's side in CSS pixels
    let layers = [];
    let ground = null;
    let vignette = null;
    let mist = null;
    let breath = null;
    let frame = 0;

    // ---- Field -------------------------------------------------------------------------

    function newField() {
      return {
        k: 1, // wave number, for the drift
        c: 0, s: 0, fn: 0, fm: 0, kn: 0, km: 0, // square pair
        kt: 0, cx: new Float32Array(5), cy: new Float32Array(5), // five waves
      };
    }

    // The mixing angle. -pi/4 is the difference figure, +pi/4 the sum figure.
    function phiAt(t) {
      if (cfg.phiSweep > 0) {
        return -Math.PI / 4 + (Math.PI / 2) * (0.5 - 0.5 * Math.cos((TAU * t) / cfg.phiSweep));
      }
      return -Math.PI / 4 + cfg.phiSwing * Math.sin((TAU * t) / cfg.phiPeriod + seedPhase);
    }

    function setField(F, chord, phi, t) {
      if (FIVE) {
        const K = TAU * chord;
        const wobble = 0.05 * Math.sin((TAU * t) / 60);
        F.k = K;
        F.kt = chord * TRIG; // K as table steps per plate unit
        for (let j = 0; j < 5; j++) {
          const th = (j * Math.PI) / 5 + wobble;
          F.cx[j] = Math.cos(th);
          F.cy[j] = Math.sin(th);
        }
      } else {
        const n = chord[0];
        const m = chord[1];
        F.c = Math.cos(phi);
        F.s = Math.sin(phi);
        F.fn = (n * TRIG) / 2; // n * pi as table steps per plate unit
        F.fm = (m * TRIG) / 2;
        F.kn = Math.PI * n;
        F.km = Math.PI * m;
        F.k = Math.PI * Math.max(n, m);
      }
    }

    // The field and its gradient at one place, left in fu, fx, fy.
    let fu = 0;
    let fx = 0;
    let fy = 0;

    // M(n, m, phi) = cos(phi) cos(n pi x) cos(m pi y) + sin(phi) cos(m pi x) cos(n pi y)
    function sampleSquare(F, x, y) {
      const ax = (x * F.fn) & MASK;
      const bx = (x * F.fm) & MASK;
      const ay = (y * F.fn) & MASK;
      const by = (y * F.fm) & MASK;
      const cnx = COS[ax];
      const cmx = COS[bx];
      const cny = COS[ay];
      const cmy = COS[by];
      fu = F.c * cnx * cmy + F.s * cmx * cny;
      fx = -(F.c * F.kn * SIN[ax] * cmy + F.s * F.km * SIN[bx] * cny);
      fy = -(F.c * F.km * cnx * SIN[by] + F.s * F.kn * cmx * SIN[ay]);
    }

    // u = 0.28 * sum of five standing waves through the plate's centre, 36 degrees apart.
    function sampleFive(F, x, y) {
      const px = x - 0.5;
      const py = y - 0.5;
      let u = 0;
      let gx = 0;
      let gy = 0;
      for (let j = 0; j < 5; j++) {
        const cx = F.cx[j];
        const cy = F.cy[j];
        const a = ((px * cx + py * cy) * F.kt + TRIG * 16) & MASK;
        const sn = SIN[a];
        u += COS[a];
        gx += sn * cx;
        gy += sn * cy;
      }
      fu = 0.28 * u;
      fx = -0.28 * F.k * gx;
      fy = -0.28 * F.k * gy;
    }

    const sample = FIVE ? sampleFive : sampleSquare;

    // Sets a layer's two chords, their blend, and how far a cross fade has gone, at time t.
    const glideChord = [1, 2];
    function conduct(L, t) {
      const phi = phiAt(t);
      L.fadeAt = -1;
      L.blend = 0;
      L.gain = 1;
      if (cfg.scoreMode === 'glide') {
        const g = cfg.glide;
        glideChord[0] = g.n[0] + g.n[1] * Math.sin((TAU * t) / g.n[2] + glideA);
        glideChord[1] = g.m[0] + g.m[1] * Math.sin((TAU * t) / g.m[2] + glideB);
        setField(L.A, glideChord, phi, t);
        L.k = L.A.k;
        return;
      }
      let index;
      let p = -1;
      if (cfg.scoreMode === 'phi') {
        // The cross fade is centred on each return of phi to the difference figure.
        const shifted = t + cfg.fade / 2;
        index = Math.floor(shifted / cfg.phiSweep);
        const local = shifted - index * cfg.phiSweep;
        if (index >= 1 && local < cfg.fade) {
          p = local / cfg.fade;
          index -= 1;
        }
      } else {
        const span = cfg.hold + cfg.fade;
        index = Math.floor(t / span);
        const local = t - index * span;
        if (local > cfg.hold) p = (local - cfg.hold) / cfg.fade;
      }
      setField(L.A, order[index % order.length], phi, t);
      L.k = L.A.k;
      if (p >= 0) {
        setField(L.B, order[(index + 1) % order.length], phi, t);
        L.blend = p * p * (3 - 2 * p);
        L.fadeAt = p;
        L.gain = 1 + 0.8 * Math.sin(Math.PI * p);
        if (L.blend >= 0.5) L.k = L.B.k; // the louder chord
      }
    }

    // ---- Grains ------------------------------------------------------------------------

    function place(L, i, rng) {
      if (CIRCLE) {
        const r = 0.5 * Math.sqrt(rng.next());
        const a = rng.next() * TAU;
        L.x[i] = 0.5 + r * Math.cos(a);
        L.y[i] = 0.5 + r * Math.sin(a);
      } else {
        L.x[i] = rng.next();
        L.y[i] = rng.next();
      }
    }

    function rampTable(def) {
      const stops = cfg.ramp.map(function (stop) {
        const value = parseInt(stop[1].slice(1), 16);
        return [stop[0], (value >> 16) & 255, (value >> 8) & 255, value & 255];
      });
      const table = new Float32Array(64 * 3);
      for (let i = 0; i < 64; i++) {
        const t = i / 63;
        let k = 0;
        while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
        const a = stops[k];
        const b = stops[k + 1];
        const q = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
        for (let ch = 0; ch < 3; ch++) {
          const colour = a[ch + 1] + (b[ch + 1] - a[ch + 1]) * q;
          const tinted = colour + (VERDIGRIS[ch] - colour) * def.tint;
          table[i * 3 + ch] = (tinted / 255) * def.bright;
        }
      }
      return table;
    }

    function makeLayer(def, grains, gridSide, scatter) {
      const n = Math.max(1, Math.round(grains * def.share));
      const G = Math.max(32, Math.round(gridSide * def.grid));
      const buf = Gallery.createPixelBuffer(G, G);
      const L = {
        def: def,
        n: n,
        x: new Float32Array(n),
        y: new Float32Array(n),
        e: new Float32Array(n),
        rest: new Float32Array(n),
        cinders: Math.round(n * cfg.cinderFraction),
        G: G,
        grid: new Float32Array(G * G * 3),
        buf: buf,
        pixels: new Uint32Array(buf.image.data.buffer),
        soft: [2, 4, 8].map(function (by) {
          return Gallery.createPixelBuffer(Math.max(4, Math.round(G / by)), Math.max(4, Math.round(G / by)));
        }),
        table: rampTable(def),
        A: newField(),
        B: newField(),
        blend: 0,
        fadeAt: -1,
        gain: 1,
        k: 1,
        owed: 0,
        left: 0,
        top: 0,
        side: 0,
      };
      L.pixels.fill(0xff000000);
      for (let i = 0; i < n; i++) {
        place(L, i, scatter);
        // Three uniform draws make a near-normal offset with deviation restSpread.
        L.rest[i] = (scatter.next() + scatter.next() + scatter.next() - 1.5) * 2 * cfg.restSpread;
      }
      return L;
    }

    // Moves every grain of a layer one frame and splats it into the layer's sand grid.
    function step(L, f, keep, dt, touching, touchX, touchY) {
      const A = L.A;
      const B = L.B;
      const blend = L.blend;
      const inv = 1 - blend;
      const driftK = cfg.drift / L.k;
      const jitter = cfg.jitter * L.gain;
      const clamp = cfg.stepClamp;
      const clampSq = clamp * clamp;
      const ease = 1 - Math.pow(0.88, f);
      const deposit = 1 - keep;
      const trail = cfg.trailWeight;
      const cinderDeposit = cfg.cinderWeight * deposit;
      const cinders = L.cinders;
      const G = L.G;
      const last = G - 1;
      const row = G * 3;
      const grid = L.grid;
      const table = L.table;
      const xs = L.x;
      const ys = L.y;
      const es = L.e;
      const rest = L.rest;
      const n = L.n;

      for (let i = 0; i < n; i++) {
        let x = xs[i];
        let y = ys[i];
        sample(A, x, y);
        let u = fu;
        let ux = fx;
        let uy = fy;
        if (blend > 0) {
          sample(B, x, y);
          u = u * inv + fu * blend;
          ux = ux * inv + fx * blend;
          uy = uy * inv + fy * blend;
        }

        // A grain is at rest where the plate is still: no drift and no jitter there.
        const away = u - rest[i];
        let shake = jitter * (away < 0 ? -away : away);
        let touch = 0;
        if (touching) {
          const dx = x - touchX;
          const dy = y - touchY;
          const d2 = dx * dx + dy * dy;
          if (d2 < TOUCH_RADIUS_SQ) {
            const q = 1 - d2 / TOUCH_RADIUS_SQ;
            touch = q * q;
            shake += TOUCH_JITTER * touch;
          }
        }
        const angle = (live.next() * TRIG) | 0;
        let sx = (-driftK * away * ux + shake * COS[angle]) * f;
        let sy = (-driftK * away * uy + shake * SIN[angle]) * f;
        const lengthSq = sx * sx + sy * sy;
        if (lengthSq > clampSq) {
          const shrink = clamp / Math.sqrt(lengthSq);
          sx *= shrink;
          sy *= shrink;
        }
        x += sx;
        y += sy;

        // Grains reflect at the plate's edge.
        if (CIRCLE) {
          const dx = x - 0.5;
          const dy = y - 0.5;
          const r2 = dx * dx + dy * dy;
          if (r2 > 0.25) {
            const r = Math.sqrt(r2);
            const back = Math.max(0, 1 - r) / r;
            x = 0.5 + dx * back;
            y = 0.5 + dy * back;
          }
        } else {
          if (x < 0) x = -x; else if (x > 1) x = 2 - x;
          if (y < 0) y = -y; else if (y > 1) y = 2 - y;
        }
        xs[i] = x;
        ys[i] = y;

        let target = (u < 0 ? -u : u) / 1.2 + touch * 0.7;
        if (target > 1) target = 1;
        const e = es[i] + (target - es[i]) * ease;
        es[i] = e;

        let cr;
        let cg;
        let cb;
        let weight;
        if (i < cinders) {
          cr = EMBER[0];
          cg = EMBER[1];
          cb = EMBER[2];
          weight = cinderDeposit;
        } else {
          const c = ((e * 63.999) | 0) * 3;
          cr = table[c];
          cg = table[c + 1];
          cb = table[c + 2];
          weight = (1 + trail * e) * deposit;
        }

        const px = x * last;
        const py = y * last;
        let ix = px | 0;
        let iy = py | 0;
        if (ix >= last) ix = last - 1;
        if (iy >= last) iy = last - 1;
        const tx = px - ix;
        const ty = py - iy;
        const w00 = (1 - tx) * (1 - ty) * weight;
        const w10 = tx * (1 - ty) * weight;
        const w01 = (1 - tx) * ty * weight;
        const w11 = tx * ty * weight;
        let o = (iy * G + ix) * 3;
        grid[o] += cr * w00;
        grid[o + 1] += cg * w00;
        grid[o + 2] += cb * w00;
        grid[o + 3] += cr * w10;
        grid[o + 4] += cg * w10;
        grid[o + 5] += cb * w10;
        o += row;
        grid[o] += cr * w01;
        grid[o + 1] += cg * w01;
        grid[o + 2] += cb * w01;
        grid[o + 3] += cr * w11;
        grid[o + 4] += cg * w11;
        grid[o + 5] += cb * w11;
      }

      // A fine rain of fresh salt: a few grains are lifted and dropped somewhere else.
      L.owed += n * cfg.freshSalt * dt;
      while (L.owed >= 1) {
        L.owed -= 1;
        place(L, Math.floor(live.next() * n), live);
      }
    }

    // Tone maps the sand grid into the layer's pixels, then lets the grid forget by `keep`.
    function develop(L, keep) {
      const grid = L.grid;
      const pixels = L.pixels;
      const count = L.G * L.G;
      const top = TONE_SIZE - 1;
      for (let p = 0, i = 0; p < count; p++, i += 3) {
        const r = grid[i];
        const g = grid[i + 1];
        const b = grid[i + 2];
        if (r + g + b < 3e-4) {
          // Swept clean. Writing zero also keeps the floats from decaying into denormals.
          if (r + g + b !== 0) {
            grid[i] = 0;
            grid[i + 1] = 0;
            grid[i + 2] = 0;
          }
          pixels[p] = 0xff000000;
          continue;
        }
        const tr = r * TONE_SCALE;
        const tg = g * TONE_SCALE;
        const tb = b * TONE_SCALE;
        pixels[p] = 0xff000000 |
          ((tb >= top ? 255 : TONE[tb | 0]) << 16) |
          ((tg >= top ? 255 : TONE[tg | 0]) << 8) |
          (tr >= top ? 255 : TONE[tr | 0]);
        grid[i] = r * keep;
        grid[i + 1] = g * keep;
        grid[i + 2] = b * keep;
      }
      L.buf.ctx.putImageData(L.buf.image, 0, 0);
    }

    // ---- Layers on the canvas ----------------------------------------------------------

    // The loud regions glow faintly under the salt.
    function refreshBreath(L) {
      const data = breath.image.data;
      const inv = 1 - L.blend;
      const peak = cfg.breathAlpha * 255;
      for (let j = 0; j < BREATH; j++) {
        const y = (j + 0.5) / BREATH;
        for (let i = 0; i < BREATH; i++) {
          const x = (i + 0.5) / BREATH;
          sample(L.A, x, y);
          let u = fu;
          if (L.blend > 0) {
            sample(L.B, x, y);
            u = u * inv + fu * L.blend;
          }
          let alpha = peak * Math.min(1, (u * u) / 2);
          if (CIRCLE) {
            const r = Math.hypot(x - 0.5, y - 0.5);
            alpha *= Math.min(1, Math.max(0, (0.5 - r) * 24));
          }
          data[(j * BREATH + i) * 4 + 3] = alpha;
        }
      }
      breath.ctx.putImageData(breath.image, 0, 0);
    }

    function drawPlate(ctx, L) {
      const left = Math.round(L.left) + 0.5;
      const top = Math.round(L.top) + 0.5;
      const side = Math.round(L.side);
      const cx = left + side / 2;
      const cy = top + side / 2;
      const gap = Math.max(4, plate * 0.012);
      const tick = Math.max(6, plate * 0.02);
      ctx.strokeStyle = cfg.hairline;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (CIRCLE) {
        const radius = side / 2;
        ctx.arc(cx, cy, radius, 0, TAU);
        for (let q = 0; q < 4; q++) {
          const a = Math.PI / 4 + (q * Math.PI) / 2;
          ctx.moveTo(cx + Math.cos(a) * (radius + gap), cy + Math.sin(a) * (radius + gap));
          ctx.lineTo(cx + Math.cos(a) * (radius + gap + tick), cy + Math.sin(a) * (radius + gap + tick));
        }
      } else {
        ctx.rect(left, top, side, side);
        for (let q = 0; q < 4; q++) {
          const dx = q % 2 === 0 ? -1 : 1;
          const dy = q < 2 ? -1 : 1;
          const x = cx + dx * (side / 2 + gap);
          const y = cy + dy * (side / 2 + gap);
          ctx.moveTo(x, y - dy * tick);
          ctx.lineTo(x, y);
          ctx.lineTo(x - dx * tick, y);
        }
      }
      ctx.stroke();
      // The brass clamp that holds the plate at its centre.
      ctx.fillStyle = 'rgba(196, 164, 110, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, 1.5, 0, TAU);
      ctx.fill();
    }

    // The bow slides down the plate's right edge while the note changes.
    function drawBow(ctx, L) {
      const p = L.fadeAt;
      const alpha = 0.35 * Math.sin(Math.PI * p);
      const half = 0.14 * plate;
      const gap = Math.max(5, plate * 0.014);
      let x1;
      let y1;
      let x2;
      let y2;
      if (CIRCLE) {
        // Along a 50 degree arc on the right, as a tangent.
        const a = ((-25 + 50 * p) * Math.PI) / 180;
        const radius = L.side / 2 + gap;
        const mx = L.left + L.side / 2 + Math.cos(a) * radius;
        const my = L.top + L.side / 2 + Math.sin(a) * radius;
        x1 = mx + Math.sin(a) * half;
        y1 = my - Math.cos(a) * half;
        x2 = mx - Math.sin(a) * half;
        y2 = my + Math.cos(a) * half;
      } else {
        const my = L.top + L.side * (0.14 + 0.72 * p);
        x1 = x2 = L.left + L.side + gap;
        y1 = my - half;
        y2 = my + half;
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(239, 230, 210, ' + (alpha * 0.22).toFixed(3) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(239, 230, 210, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // Cinders never cool: each keeps a small ember point over the bone salt around it.
    function drawCinders(ctx, L) {
      const core = Math.max(0.9, plate * 0.0016);
      ctx.fillStyle = 'rgba(224, 98, 42, 0.16)';
      ctx.beginPath();
      for (let i = 0; i < L.cinders; i++) {
        const x = L.left + L.x[i] * L.side;
        const y = L.top + L.y[i] * L.side;
        ctx.moveTo(x + core * 3.2, y);
        ctx.arc(x, y, core * 3.2, 0, TAU);
      }
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 112, 52, 0.95)';
      ctx.beginPath();
      for (let i = 0; i < L.cinders; i++) {
        const x = L.left + L.x[i] * L.side;
        const y = L.top + L.y[i] * L.side;
        ctx.moveTo(x + core, y);
        ctx.arc(x, y, core, 0, TAU);
      }
      ctx.fill();
    }

    // The salt's soft light: the sand buffer halved three times, which blurs it without flicker.
    function soften(L) {
      let source = L.buf.canvas;
      for (let k = 0; k < L.soft.length; k++) {
        const target = L.soft[k];
        target.ctx.imageSmoothingEnabled = true;
        target.ctx.drawImage(source, 0, 0, target.canvas.width, target.canvas.height);
        source = target.canvas;
      }
      return source;
    }

    // Stretches a square buffer smooth over a square of the canvas.
    function stretch(ctx, source, left, top, side) {
      ctx.save();
      ctx.translate(left, top);
      Gallery.drawStretched(ctx, source, { width: side, height: side }, true);
      ctx.restore();
    }

    function setup(ctx, size) {
      width = size.width;
      height = size.height;
      plate = 0.84 * Math.min(width, height);
      // The canvas's real pixel density: shared.js caps it and may step it down.
      const density = ctx.canvas.width / width;
      const grains = Math.min(cfg.grainMax, Math.max(cfg.grainMin, Math.round((plate * plate) / cfg.grainDivisor)));
      const gridSide = Math.min(Math.round(plate * density), cfg.gridCap);

      // The same seed gives the same first scatter after every resize.
      const scatter = Gallery.createRandom(seed + 5);
      layers = cfg.layers.map(function (def) {
        return makeLayer(def, grains, gridSide, scatter);
      });

      // Ground, cached: a faint warm glow at the centre of a near black wall.
      ground = document.createElement('canvas');
      ground.width = ctx.canvas.width;
      ground.height = ctx.canvas.height;
      const g = ground.getContext('2d');
      const all = { width: ground.width, height: ground.height };
      Gallery.fillBackground(g, all, '#0a0908');
      Gallery.fillRadialGlow(g, all, '#17120b', '#060504');

      const reach = Math.hypot(width, height) / 2;
      vignette = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, reach);
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(0.78, 'rgba(0, 0, 0, ' + (cfg.vignette * 0.38).toFixed(3) + ')');
      vignette.addColorStop(1, 'rgba(0, 0, 0, ' + cfg.vignette + ')');

      // Mist lies over the plate and thins out past its edge, so it has no hard border.
      mist = ctx.createRadialGradient(width / 2, height / 2, plate * 0.42, width / 2, height / 2, plate * 0.78);
      mist.addColorStop(0, 'rgba(20, 26, 24, 0.22)');
      mist.addColorStop(1, 'rgba(20, 26, 24, 0)');

      breath = Gallery.createPixelBuffer(BREATH, BREATH);
      for (let i = 0; i < BREATH * BREATH; i++) {
        breath.image.data[i * 4] = cfg.breathColour[0];
        breath.image.data[i * 4 + 1] = cfg.breathColour[1];
        breath.image.data[i * 4 + 2] = cfg.breathColour[2];
      }
      frame = 0;
      ctx.drawImage(ground, 0, 0, width, height);
    }

    function draw(ctx, size, dt, time) {
      const f = Math.min(2, dt * 60);
      const keep = Math.exp(-dt / cfg.tau);
      const front = layers[layers.length - 1];
      const swayScale = Math.min(1, plate / 700);

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(ground, 0, 0, width, height);

      for (let index = 0; index < layers.length; index++) {
        const L = layers[index];
        const def = L.def;
        const isFront = L === front;
        L.side = plate * def.scale;
        L.left = width / 2 - L.side / 2 + def.sway * swayScale * Math.sin((TAU * time) / 50);
        L.top = height / 2 - L.side / 2;

        // Far plates hear the score a little late.
        conduct(L, Math.max(0, time - def.delay));

        let touching = false;
        let touchX = 0;
        let touchY = 0;
        if (isFront && pointer.position) {
          touchX = (pointer.position.x - L.left) / L.side;
          touchY = (pointer.position.y - L.top) / L.side;
          touching = touchX > -0.1 && touchX < 1.1 && touchY > -0.1 && touchY < 1.1;
        }
        step(L, f, keep, dt, touching, touchX, touchY);
        develop(L, keep);

        if (isFront) {
          if (frame % 3 === 0) refreshBreath(L);
          stretch(ctx, breath.canvas, L.left, L.top, L.side);
          drawPlate(ctx, L);
        }

        // Grid cell centres run from the plate's one edge to the other.
        const cell = L.side / (L.G - 1);
        ctx.globalCompositeOperation = 'lighter';
        stretch(ctx, L.buf.canvas, L.left - cell / 2, L.top - cell / 2, L.side + cell);
        ctx.globalAlpha = cfg.halo;
        stretch(ctx, soften(L), L.left - cell / 2, L.top - cell / 2, L.side + cell);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        if (isFront) {
          if (L.cinders > 0) drawCinders(ctx, L);
          if (L.fadeAt >= 0) drawBow(ctx, L);
        } else if (cfg.mist) {
          ctx.fillStyle = mist;
          ctx.fillRect(0, 0, width, height);
        }
      }

      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      frame++;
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
      cycle: 300, // gentle fade and restart every five minutes
    });
  }

  buildPlate(CONFIG);
})();
