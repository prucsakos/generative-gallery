// Moonlight Folds a Silk Veil Above the Orchard: a 3D Verlet cloth simulation of a suspended
// silk veil swaying in slow nocturnal air above a shadowed orchard. Points and springs
// (structural, shear, and gentle bending constraints) settle into gathered pleats that catch
// cool moonlight from the upper left in luminous ivory and pale silver-blue while folding into
// deep indigo shadow, finished along the bottom edge with a woven brushed-copper hem and
// framed by drifting orchard-blossom motes.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4817;

  const COLS = 36;
  const ROWS = 26;
  const COUNT = COLS * ROWS;
  const QCOLS = COLS - 1;
  const QROWS = ROWS - 1;
  const QCOUNT = QCOLS * QROWS;

  const STEP_DT = 1 / 60;
  const DAMPING = 0.986;
  const STRUCT_ITERS = 4;
  const FLEX_ITERS = 2;
  const PRE_SETTLE_STEPS = 90;
  const GATHER_RATIO = 1.13; // extra horizontal silk width gathered into pleated swags

  // Gathered twin-vertex tie stations along the top edge, producing classical scalloped swags.
  const PIN_COLS = [0, 1, 5, 6, 11, 12, 17, 18, 23, 24, 29, 30, 34, 35];

  // Add ?seed=<number> to the URL for a different breeze, orchard, and blossom drift.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  const windNoise = Gallery.createLayeredNoise(rng, 3);
  const windOffX = rng.range(0, 64);
  const windOffY = rng.range(0, 64);
  const breezePhaseA = rng.range(0, TAU);
  const breezePhaseB = rng.range(0, TAU);

  // Subtle seeded z-pleat offsets for each of the 7 tie-point pairs so folds start organically.
  const stationPleats = [];
  for (let i = 0; i < 7; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    stationPleats.push(sign * rng.range(0.7, 1.3));
  }

  // Sparse nocturnal stars in the upper indigo sky.
  const stars = [];
  for (let i = 0; i < 46; i++) {
    stars.push({
      u: rng.next(),
      v: rng.range(0.02, 0.56),
      r: rng.range(0.45, 1.15),
      baseAlpha: rng.range(0.14, 0.42),
      speed: rng.range(0.5, 1.6),
      phase: rng.range(0, TAU),
      warm: rng.next() < 0.25,
    });
  }

  // Distant orchard tree crowns (3 depth layers, fractional coordinates so resizes stay coherent).
  const orchardLayers = [];
  const layerSpecs = [
    { count: 13, yBase: 0.875, rMin: 0.045, rMax: 0.088, color: '#0a1329', rim: 0.045 },
    { count: 10, yBase: 0.915, rMin: 0.055, rMax: 0.105, color: '#070e20', rim: 0.065 },
    { count: 8, yBase: 0.955, rMin: 0.065, rMax: 0.118, color: '#050915', rim: 0.035 },
  ];
  for (let l = 0; l < layerSpecs.length; l++) {
    const spec = layerSpecs[l];
    const trees = [];
    for (let i = 0; i < spec.count; i++) {
      const puffs = [];
      const puffCount = 4 + Math.floor(rng.next() * 4);
      for (let p = 0; p < puffCount; p++) {
        puffs.push({
          dx: rng.range(-0.68, 0.68),
          dy: rng.range(-0.42, 0.18),
          scale: rng.range(0.45, 0.88),
        });
      }
      trees.push({
        u: (i + rng.range(0.12, 0.88)) / spec.count,
        y: spec.yBase + rng.range(-0.018, 0.018),
        r: rng.range(spec.rMin, spec.rMax),
        trunkLean: rng.range(-0.008, 0.008),
        puffs: puffs,
      });
    }
    orchardLayers.push({ spec: spec, trees: trees });
  }

  // Drifting pale orchard-blossom motes (split into behind-veil and in-front-of-veil planes).
  const motes = [];
  for (let i = 0; i < 36; i++) {
    const near = i >= 22;
    motes.push({
      x: rng.next(),
      y: rng.next(),
      size: near ? rng.range(1.6, 3.1) : rng.range(0.9, 2.0),
      vx: rng.range(0.006, 0.017) * (near ? 1.25 : 0.85),
      vy: rng.range(-0.004, 0.006),
      angle: rng.range(0, TAU),
      spin: rng.range(-0.9, 0.9),
      phase: rng.range(0, TAU),
      petal: rng.next() < 0.58,
      warm: rng.next() < 0.32,
      alpha: near ? rng.range(0.32, 0.62) : rng.range(0.18, 0.42),
      near: near,
    });
  }

  // Cloth state arrays (preallocated, zero per-frame allocations).
  const px = new Float32Array(COUNT);
  const py = new Float32Array(COUNT);
  const pz = new Float32Array(COUNT);
  const ox = new Float32Array(COUNT);
  const oy = new Float32Array(COUNT);
  const oz = new Float32Array(COUNT);
  const pinned = new Uint8Array(COUNT);
  const pinX = new Float32Array(COUNT);
  const pinY = new Float32Array(COUNT);
  const pinZ = new Float32Array(COUNT);

  // Screen-projected vertex positions and reusable scratch buffers (zero per-frame allocations).
  const sx = new Float32Array(COUNT);
  const sy = new Float32Array(COUNT);
  const sz = new Float32Array(COUNT);
  const colIndices = new Int32Array(ROWS);
  const rowIndices = new Int32Array(COLS);
  const leftEdge = new Int32Array(ROWS);
  const rightEdge = new Int32Array(ROWS);
  const topLine = new Int32Array(COLS);
  const rgbScratch = [0, 0, 0];
  let clothCenterX = 0;
  let clothCenterY = 0;

  // Quad normals, smoothed normals, depth, lighting, and painter's sort order.
  const qNx = new Float32Array(QCOUNT);
  const qNy = new Float32Array(QCOUNT);
  const qNz = new Float32Array(QCOUNT);
  const sNx = new Float32Array(QCOUNT);
  const sNy = new Float32Array(QCOUNT);
  const sNz = new Float32Array(QCOUNT);
  const qZ = new Float32Array(QCOUNT);
  const qLight = new Float32Array(QCOUNT);
  const qSpec = new Float32Array(QCOUNT);
  const quadOrder = new Int32Array(QCOUNT);
  for (let i = 0; i < QCOUNT; i++) quadOrder[i] = i;

  // Constraint pools (structural vs. flexible shear/bending).
  const STRUCT_MAX = (COLS - 1) * ROWS + COLS * (ROWS - 1);
  const FLEX_MAX = 2 * (COLS - 1) * (ROWS - 1) + (COLS - 2) * ROWS + COLS * (ROWS - 2);

  const stA = new Int32Array(STRUCT_MAX);
  const stB = new Int32Array(STRUCT_MAX);
  const stRest = new Float32Array(STRUCT_MAX);
  let stCount = 0;

  const flA = new Int32Array(FLEX_MAX);
  const flB = new Int32Array(FLEX_MAX);
  const flRest = new Float32Array(FLEX_MAX);
  const flStiff = new Float32Array(FLEX_MAX);
  let flCount = 0;

  // Lighting vectors: soft moonlight from upper-left-front, cool nocturnal sky fill from upper-right.
  const LIGHT_L = normalize3(-0.54, -0.52, 0.66);
  const LIGHT_H = normalize3(LIGHT_L[0], LIGHT_L[1], LIGHT_L[2] + 1);
  const LIGHT_FILL = normalize3(0.46, -0.24, 0.85);

  // Palette stops in [r, g, b] for smooth silk shading.
  const SILK_DEEP = [19, 30, 58];
  const SILK_MID = [64, 88, 130];
  const SILK_SILVER = [197, 212, 232]; // #c5d4e8
  const SILK_IVORY = [242, 237, 226]; // #f2ede2
  const SILK_GLEAM = [250, 246, 238];

  // Brushed-copper hem ramp in [r, g, b].
  const COPPER_SHADOW = [86, 51, 36];
  const COPPER_MID = [208, 140, 96]; // #d08c60
  const COPPER_LIT = [232, 178, 136]; // #e8b288
  const COPPER_GLEAM = [252, 228, 200];

  // Layout & simulation state updated in setup().
  let clothW = 400;
  let clothH = 400;
  let centerX = 400;
  let centerY = 300;
  let fov = 1400;
  let accumulator = 0;
  let simTime = 0;

  // Offscreen cached background and seamless cloth render layer.
  let bgCanvas = null;
  let bgCtx = null;
  let clothCanvas = null;
  let clothCtx = null;
  let currentDpr = 1;

  // Pointer breeze tracking.
  const canvas = document.querySelector('.piece-canvas');
  const pointer = Gallery.trackCanvasPointer(canvas, true);
  let lastPtrX = null;
  let lastPtrY = null;
  let ptrVx = 0;
  let ptrVy = 0;

  function normalize3(x, y, z) {
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
  }


  function smoothstep(t) {
    t = Gallery.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function idx(c, r) {
    return r * COLS + c;
  }

  function addStruct(a, b, rest) {
    stA[stCount] = a;
    stB[stCount] = b;
    stRest[stCount] = rest;
    stCount++;
  }

  function addFlex(a, b, rest, stiff) {
    flA[flCount] = a;
    flB[flCount] = b;
    flRest[flCount] = rest;
    flStiff[flCount] = stiff;
    flCount++;
  }

  function buildConstraints(restX, restY) {
    stCount = 0;
    flCount = 0;
    const restDiag = Math.hypot(restX, restY);

    // Structural springs (horizontal + vertical).
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        if (c + 1 < COLS) addStruct(i, idx(c + 1, r), restX);
        if (r + 1 < ROWS) addStruct(i, idx(c, r + 1), restY);
      }
    }

    // Shear springs (diagonals) — gentle bias elasticity for silky fluid drape.
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        addFlex(idx(c, r), idx(c + 1, r + 1), restDiag, 0.34);
        addFlex(idx(c + 1, r), idx(c, r + 1), restDiag, 0.34);
      }
    }

    // Bending springs (skip-1) — broad, graceful folds rather than sharp paper creases.
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        if (c + 2 < COLS) addFlex(i, idx(c + 2, r), restX * 2, 0.17);
        if (r + 2 < ROWS) addFlex(i, idx(c, r + 2), restY * 2, 0.16);
      }
    }
  }

  function ensureOffscreen(size, dpr) {
    const pw = Math.max(1, Math.round(size.width * dpr));
    const ph = Math.max(1, Math.round(size.height * dpr));
    if (!bgCanvas) {
      bgCanvas = document.createElement('canvas');
      bgCtx = bgCanvas.getContext('2d');
    }
    if (bgCanvas.width !== pw || bgCanvas.height !== ph) {
      bgCanvas.width = pw;
      bgCanvas.height = ph;
    }
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!clothCanvas) {
      clothCanvas = document.createElement('canvas');
      clothCtx = clothCanvas.getContext('2d');
    }
    if (clothCanvas.width !== pw || clothCanvas.height !== ph) {
      clothCanvas.width = pw;
      clothCanvas.height = ph;
    }
    clothCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Paints the static nocturnal indigo sky, moonlight wash, and distant shadowed orchard.
  function paintBackdrop(ctx, size) {
    const w = size.width;
    const h = size.height;

    // Deep indigo night sky ground (#070b18 to #101b36).
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070b18');
    sky.addColorStop(0.42, '#0a1226');
    sky.addColorStop(0.76, '#0f1a34');
    sky.addColorStop(1, '#101b36');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Soft off-frame moonlight glow from the upper left.
    const moonX = w * 0.18;
    const moonY = h * 0.13;
    const moonR = Math.max(w, h) * 0.84;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, moonR);
    moonGlow.addColorStop(0, 'rgba(218, 228, 244, 0.17)');
    moonGlow.addColorStop(0.24, 'rgba(176, 196, 226, 0.085)');
    moonGlow.addColorStop(0.58, 'rgba(84, 112, 162, 0.03)');
    moonGlow.addColorStop(1, 'rgba(7, 11, 24, 0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h);

    // Subtle cool moonlit mist resting above the distant orchard horizon.
    const mist = ctx.createLinearGradient(0, h * 0.68, 0, h * 0.94);
    mist.addColorStop(0, 'rgba(148, 174, 212, 0)');
    mist.addColorStop(0.55, 'rgba(148, 174, 212, 0.06)');
    mist.addColorStop(1, 'rgba(10, 18, 38, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.68, w, h * 0.28);

    // Three softly layered orchard ridges and shadowed fruit-tree crowns along the bottom.
    const short = Math.min(w, h);
    for (let l = 0; l < orchardLayers.length; l++) {
      const layer = orchardLayers[l];
      const spec = layer.spec;
      const trees = layer.trees;

      // Rolling ground silhouette for this layer.
      ctx.beginPath();
      ctx.moveTo(0, h);
      const steps = 28;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const hill = Math.sin(u * Math.PI * 2.2 + l * 1.9 + breezePhaseA) * h * 0.012 +
          Math.cos(u * Math.PI * 4.7 + l * 0.8) * h * 0.006;
        ctx.lineTo(u * w, (spec.yBase + 0.03) * h + hill);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = spec.color;
      ctx.fill();

      // Shadowed fruit-tree canopies with a whisper of upper-left moonlight rim.
      for (let t = 0; t < trees.length; t++) {
        const tree = trees[t];
        const tx = tree.u * w;
        const ty = tree.y * h;
        const tr = tree.r * short;

        // Slender shadowed trunk.
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = Math.max(1.2, tr * 0.14);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx + tree.trunkLean * w, h);
        ctx.lineTo(tx, ty + tr * 0.12);
        ctx.stroke();

        // Faint moonlit upper-left canopy rim glow.
        if (spec.rim > 0) {
          ctx.fillStyle = 'rgba(197, 212, 232, ' + spec.rim.toFixed(3) + ')';
          for (let p = 0; p < tree.puffs.length; p++) {
            const pf = tree.puffs[p];
            ctx.beginPath();
            ctx.arc(
              tx + pf.dx * tr - tr * 0.06,
              ty + pf.dy * tr - tr * 0.06,
              tr * pf.scale * 0.62,
              0,
              TAU
            );
            ctx.fill();
          }
        }

        // Main shadowed crown puffs.
        ctx.fillStyle = spec.color;
        for (let p = 0; p < tree.puffs.length; p++) {
          const pf = tree.puffs[p];
          ctx.beginPath();
          ctx.arc(
            tx + pf.dx * tr,
            ty + pf.dy * tr,
            tr * pf.scale * 0.62,
            0,
            TAU
          );
          ctx.fill();
        }
      }
    }

    // Quiet vignette darkening the far corners to draw focus to the moonlit silk.
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, short * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(5, 8, 18, 0)');
    vig.addColorStop(1, 'rgba(4, 7, 16, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function stepPhysics(dt, t, size) {
    const dt2 = dt * dt;
    const gravity = clothH * 1.62;
    const windScale = clothH * 1.05;
    const maxStep = clothH * 0.042;

    // Gentle living sway on the suspension cord itself.
    const cordSwayX = Math.sin(t * 0.31 + breezePhaseA) * clothW * 0.005;
    const cordSwayZ = Math.cos(t * 0.24 + breezePhaseB) * clothW * 0.004;

    // Slow ambient nocturnal breeze modulation.
    const ambientX = Math.sin(t * 0.23 + breezePhaseA) * 0.48 +
      Math.sin(t * 0.43 + breezePhaseB) * 0.26 + 0.16;
    const ambientZ = Math.cos(t * 0.19 + breezePhaseB) * 0.42 +
      Math.sin(t * 0.37 + breezePhaseA) * 0.22;

    // Pointer wind parameters (if pointer is active over canvas).
    const hasPtr = pointer.position !== null;
    const ptrX = hasPtr ? pointer.position.x : 0;
    const ptrY = hasPtr ? pointer.position.y : 0;
    const ptrRadius = Math.min(size.width, size.height) * 0.20;
    const ptrRadiusSq = ptrRadius * ptrRadius;
    const ptrSpeed = Math.hypot(ptrVx, ptrVy);

    // 1. Verlet integration + nocturnal air forces.
    for (let r = 0; r < ROWS; r++) {
      const v = r / (ROWS - 1);
      const windWeight = 0.16 + 0.84 * smoothstep(v);
      const hemBuoy = smoothstep(Gallery.clamp((v - 0.35) / 0.65, 0, 1));

      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r);
        if (pinned[i]) {
          const u = c / (COLS - 1);
          const arch = Math.sin(u * Math.PI);
          px[i] = pinX[i] + cordSwayX * arch;
          py[i] = pinY[i];
          pz[i] = pinZ[i] + cordSwayZ * arch;
          ox[i] = px[i];
          oy[i] = py[i];
          oz[i] = pz[i];
          continue;
        }

        const u = c / (COLS - 1);
        let vx = (px[i] - ox[i]) * DAMPING;
        let vy = (py[i] - oy[i]) * DAMPING;
        let vz = (pz[i] - oz[i]) * DAMPING;

        // Layered noise wind + two slow traveling diagonal silk waves.
        const nX = windNoise(u * 2.1 - t * 0.24 + windOffX, v * 1.7 - t * 0.10 + windOffY) - 0.48;
        const nZ = windNoise(u * 2.4 + 9.7 - t * 0.29 + windOffX, v * 1.9 + 4.3 - t * 0.13 + windOffY) - 0.48;
        const wave1 = Math.sin(u * 5.1 - v * 2.3 - t * 1.32 + breezePhaseA);
        const wave2 = Math.sin(u * 3.0 + v * 3.6 - t * 0.88 + breezePhaseB);

        const fx = (ambientX * 0.42 + nX * 1.45 + wave1 * 0.24 + wave2 * 0.16) * windScale * windWeight;
        const fz = (ambientZ * 0.45 + nZ * 1.85 + wave1 * 0.42 - wave2 * 0.24) * windScale * windWeight;
        // Upward buoyant lift where billowing wind catches the lower silk.
        const lift = -Math.abs(nZ * 1.3 + wave1 * 0.35) * windScale * 0.22 * hemBuoy;
        // Soft z-centering air cushion so the veil stays gracefully within focal depth.
        const zRestore = -pz[i] * 1.15;

        let ax = fx;
        let ay = gravity + lift;
        let az = fz + zRestore;

        // Gentle localized pointer wind impulse that parts and ripples the silk.
        if (hasPtr) {
          const dx = px[i] - ptrX;
          const dy = py[i] - ptrY;
          const d2 = dx * dx + dy * dy;
          if (d2 < ptrRadiusSq) {
            const dist = Math.sqrt(d2);
            const fall = 1 - dist / ptrRadius;
            const wgt = fall * fall;
            const pushX = Gallery.clamp(ptrVx, -900, 900) * 5.2;
            const pushY = Gallery.clamp(ptrVy, -900, 900) * 4.2;
            ax += pushX * wgt;
            ay += pushY * wgt;
            // Subtle billowing wave in Z as the pointer brushes across the veil.
            az += (Math.min(ptrSpeed, 650) * 2.4 + clothH * 0.55) * wgt;
          }
        }

        ox[i] = px[i];
        oy[i] = py[i];
        oz[i] = pz[i];

        vx = Gallery.clamp(vx + ax * dt2, -maxStep, maxStep);
        vy = Gallery.clamp(vy + ay * dt2, -maxStep, maxStep);
        vz = Gallery.clamp(vz + az * dt2, -maxStep, maxStep);

        px[i] += vx;
        py[i] += vy;
        pz[i] += vz;
      }
    }

    // 2. Constraint relaxation: inextensible structural springs + supple shear/bending springs.
    for (let iter = 0; iter < STRUCT_ITERS; iter++) {
      for (let k = 0; k < stCount; k++) {
        const a = stA[k];
        const b = stB[k];
        const pa = pinned[a];
        const pb = pinned[b];
        if (pa && pb) continue;

        const dx = px[b] - px[a];
        const dy = py[b] - py[a];
        const dz = pz[b] - pz[a];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = ((dist - stRest[k]) / dist) * 0.96;

        if (pa) {
          px[b] -= dx * diff;
          py[b] -= dy * diff;
          pz[b] -= dz * diff;
        } else if (pb) {
          px[a] += dx * diff;
          py[a] += dy * diff;
          pz[a] += dz * diff;
        } else {
          const half = diff * 0.5;
          px[a] += dx * half;
          py[a] += dy * half;
          pz[a] += dz * half;
          px[b] -= dx * half;
          py[b] -= dy * half;
          pz[b] -= dz * half;
        }
      }

      if (iter < FLEX_ITERS) {
        for (let k = 0; k < flCount; k++) {
          const a = flA[k];
          const b = flB[k];
          const pa = pinned[a];
          const pb = pinned[b];
          if (pa && pb) continue;

          const dx = px[b] - px[a];
          const dy = py[b] - py[a];
          const dz = pz[b] - pz[a];
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const diff = ((dist - flRest[k]) / dist) * flStiff[k];

          if (pa) {
            px[b] -= dx * diff;
            py[b] -= dy * diff;
            pz[b] -= dz * diff;
          } else if (pb) {
            px[a] += dx * diff;
            py[a] += dy * diff;
            pz[a] += dz * diff;
          } else {
            const half = diff * 0.5;
            px[a] += dx * half;
            py[a] += dy * half;
            pz[a] += dz * half;
            px[b] -= dx * half;
            py[b] -= dy * half;
            pz[b] -= dz * half;
          }
        }
      }
    }
  }

  function setup(ctx, size) {
    if (size.width <= 0 || size.height <= 0) return;

    currentDpr = Math.max(1, Math.min(2, canvas.width / size.width));
    ensureOffscreen(size, currentDpr);
    paintBackdrop(bgCtx, size);

    // Frame the veil gracefully across desktop, portrait, and 4:3 preview cards.
    clothW = Math.max(size.width * 0.48, Math.min(size.width * 0.70, size.height * 0.96));
    clothH = Math.min(size.height * 0.70, clothW * 0.94);
    centerX = size.width * 0.505;
    centerY = size.height * 0.46;
    fov = Math.max(size.width, size.height) * 2.25;

    const topY = size.height * 0.095;
    const leftX = centerX - clothW * 0.5;
    const flatW = clothW * GATHER_RATIO;
    const restX = flatW / (COLS - 1);
    const restY = clothH / (ROWS - 1);

    pinned.fill(0);
    for (let k = 0; k < PIN_COLS.length; k++) {
      pinned[PIN_COLS[k]] = 1;
    }

    // Initialize vertices with graceful initial gathering pleats and subtle catenary arch.
    for (let r = 0; r < ROWS; r++) {
      const v = r / (ROWS - 1);
      for (let c = 0; c < COLS; c++) {
        const u = c / (COLS - 1);
        const i = idx(c, r);

        // Soft catenary dip across the overall suspension line.
        const cordArc = Math.sin(u * Math.PI) * clothH * 0.024;
        // Organic sinusoidal pleat wave aligned with the 7 gathered stations.
        const stationPos = u * 6;
        const stIdx = Math.min(6, Math.round(stationPos));
        const pleatDepth = Math.sin(u * Math.PI * 6 + 0.45) * clothW * 0.026 * (0.45 + 0.55 * v) +
          stationPleats[stIdx] * clothW * 0.011 * (1 - v * 0.4);

        const x = leftX + u * clothW;
        const y = topY + cordArc + v * clothH;
        const z = pleatDepth;

        px[i] = ox[i] = x;
        py[i] = oy[i] = y;
        pz[i] = oz[i] = z;

        if (pinned[i]) {
          pinX[i] = x;
          pinY[i] = y;
          pinZ[i] = z * 0.7;
        }
      }
    }

    buildConstraints(restX, restY);

    // Pre-settle the silk so frame 1 (including ?preview cards) already hangs in lyrical folds.
    accumulator = 0;
    const savedPtr = pointer.position;
    pointer.position = null;
    for (let s = 0; s < PRE_SETTLE_STEPS; s++) {
      const t = (s - PRE_SETTLE_STEPS) * STEP_DT;
      stepPhysics(STEP_DT, t, size);
    }
    pointer.position = savedPtr;
    simTime = 0;
    projectCloth();
  }

  function updateMotes(dt, t) {
    const driftBoost = 1 + 0.35 * Math.sin(t * 0.27 + breezePhaseA);
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const n = windNoise(m.x * 2.2 - t * 0.14 + windOffX, m.y * 2.2 + windOffY) - 0.48;
      m.x += (m.vx * driftBoost + n * 0.012) * dt;
      m.y += (m.vy + Math.sin(t * 0.9 + m.phase) * 0.0055) * dt;
      m.angle += m.spin * dt;

      if (m.x > 1.05) m.x -= 1.1;
      if (m.x < -0.05) m.x += 1.1;
      if (m.y > 1.05) m.y -= 1.1;
      if (m.y < -0.05) m.y += 1.1;
    }
  }

  function drawMotes(ctx, size, nearLayer, t) {
    const w = size.width;
    const h = size.height;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      if (m.near !== nearLayer) continue;

      const x = m.x * w;
      const y = m.y * h;
      const shimmer = 0.65 + 0.35 * Math.sin(t * 1.4 + m.phase);
      const a = m.alpha * shimmer;

      // Soft nocturnal bokeh halo around each pale blossom mote.
      const haloR = m.size * (nearLayer ? 3.2 : 2.4);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, haloR);
      if (m.warm) {
        grad.addColorStop(0, 'rgba(242, 232, 218, ' + (a * 0.55).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(242, 232, 218, 0)');
      } else {
        grad.addColorStop(0, 'rgba(218, 228, 244, ' + (a * 0.52).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(197, 212, 232, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, TAU);
      ctx.fill();

      // Core petal or luminous pollen speck.
      ctx.fillStyle = m.warm
        ? 'rgba(246, 238, 226, ' + Math.min(1, a * 1.25).toFixed(3) + ')'
        : 'rgba(236, 240, 248, ' + Math.min(1, a * 1.15).toFixed(3) + ')';
      if (m.petal) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(m.angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 1.35, m.size * 0.62, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, m.size * 0.55, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawStars(ctx, size, t) {
    const w = size.width;
    const h = size.height;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.65 + 0.35 * Math.sin(t * s.speed + s.phase);
      const a = s.baseAlpha * twinkle;
      ctx.fillStyle = s.warm
        ? 'rgba(242, 237, 226, ' + a.toFixed(3) + ')'
        : 'rgba(197, 212, 232, ' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.u * w, s.v * h, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function projectCloth() {
    let avgX = 0;
    let avgY = 0;
    for (let i = 0; i < COUNT; i++) {
      const depth = Gallery.clamp(pz[i], -fov * 0.35, fov * 0.35);
      const scale = fov / (fov - depth);
      sx[i] = centerX + (px[i] - centerX) * scale;
      sy[i] = centerY + (py[i] - centerY) * scale;
      sz[i] = depth;
      avgX += sx[i];
      avgY += sy[i];
    }
    clothCenterX = avgX / COUNT;
    clothCenterY = avgY / COUNT;
  }

  function drawSuspensionCord(ctx) {
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k < PIN_COLS.length; k += 2) {
      const a = PIN_COLS[k];
      const b = PIN_COLS[k + 1];
      const mx = (sx[a] + sx[b]) * 0.5;
      const my = (sy[a] + sy[b]) * 0.5 - 1.5;
      if (k === 0) ctx.moveTo(mx - clothW * 0.14, my - clothH * 0.032);
      ctx.lineTo(mx, my);
      if (k === PIN_COLS.length - 2) ctx.lineTo(mx + clothW * 0.14, my - clothH * 0.032);
    }
    ctx.strokeStyle = 'rgba(164, 182, 212, 0.22)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.restore();
  }

  function drawTieClasps(ctx) {
    ctx.save();
    for (let k = 0; k < PIN_COLS.length; k += 2) {
      const a = PIN_COLS[k];
      const b = PIN_COLS[k + 1];
      const mx = (sx[a] + sx[b]) * 0.5;
      const my = (sy[a] + sy[b]) * 0.5 - 1;
      ctx.fillStyle = 'rgba(232, 178, 136, 0.58)';
      ctx.beginPath();
      ctx.arc(mx, my, 1.65, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Smooth 4-stop color blend for the luminous moonlit silk.
  function shadeSilk(light, spec, copperMix, outRgb) {
    let r, g, b;
    if (light < 0.34) {
      const t = light / 0.34;
      r = SILK_DEEP[0] + (SILK_MID[0] - SILK_DEEP[0]) * t;
      g = SILK_DEEP[1] + (SILK_MID[1] - SILK_DEEP[1]) * t;
      b = SILK_DEEP[2] + (SILK_MID[2] - SILK_DEEP[2]) * t;
    } else if (light < 0.72) {
      const t = (light - 0.34) / 0.38;
      r = SILK_MID[0] + (SILK_SILVER[0] - SILK_MID[0]) * t;
      g = SILK_MID[1] + (SILK_SILVER[1] - SILK_MID[1]) * t;
      b = SILK_MID[2] + (SILK_SILVER[2] - SILK_MID[2]) * t;
    } else {
      const t = (light - 0.72) / 0.28;
      r = SILK_SILVER[0] + (SILK_IVORY[0] - SILK_SILVER[0]) * t;
      g = SILK_SILVER[1] + (SILK_IVORY[1] - SILK_SILVER[1]) * t;
      b = SILK_SILVER[2] + (SILK_IVORY[2] - SILK_SILVER[2]) * t;
    }

    // Add luminous ivory-silver satin crest gleam.
    if (spec > 0.001) {
      const s = Gallery.clamp(spec * 0.46, 0, 0.65);
      r += (SILK_GLEAM[0] - r) * s;
      g += (SILK_GLEAM[1] - g) * s;
      b += (SILK_GLEAM[2] - b) * s;
    }

    // Blend smoothly into woven brushed-copper metallic shading along the bottom hem band.
    if (copperMix > 0) {
      let cr, cg, cb;
      if (light < 0.48) {
        const t = light / 0.48;
        cr = COPPER_SHADOW[0] + (COPPER_MID[0] - COPPER_SHADOW[0]) * t;
        cg = COPPER_SHADOW[1] + (COPPER_MID[1] - COPPER_SHADOW[1]) * t;
        cb = COPPER_SHADOW[2] + (COPPER_MID[2] - COPPER_SHADOW[2]) * t;
      } else {
        const t = (light - 0.48) / 0.52;
        cr = COPPER_MID[0] + (COPPER_LIT[0] - COPPER_MID[0]) * t;
        cg = COPPER_MID[1] + (COPPER_LIT[1] - COPPER_MID[1]) * t;
        cb = COPPER_MID[2] + (COPPER_LIT[2] - COPPER_MID[2]) * t;
      }
      if (spec > 0.001) {
        const cs = Gallery.clamp(spec * 0.72, 0, 0.85);
        cr += (COPPER_GLEAM[0] - cr) * cs;
        cg += (COPPER_GLEAM[1] - cg) * cs;
        cb += (COPPER_GLEAM[2] - cb) * cs;
      }
      r += (cr - r) * copperMix;
      g += (cg - g) * copperMix;
      b += (cb - b) * copperMix;
    }

    outRgb[0] = Math.round(Gallery.clamp(r, 0, 255));
    outRgb[1] = Math.round(Gallery.clamp(g, 0, 255));
    outRgb[2] = Math.round(Gallery.clamp(b, 0, 255));
  }

  function renderCloth(ctx, size) {
    const w = size.width;
    const h = size.height;

    // Subtle atmospheric moonlight aura diffused in the air right behind the silk veil.
    const auraR = Math.max(clothW, clothH) * 0.68;
    const aura = ctx.createRadialGradient(
      clothCenterX - clothW * 0.08,
      clothCenterY - clothH * 0.06,
      0,
      clothCenterX,
      clothCenterY,
      auraR
    );
    aura.addColorStop(0, 'rgba(186, 206, 236, 0.075)');
    aura.addColorStop(0.55, 'rgba(92, 122, 174, 0.03)');
    aura.addColorStop(1, 'rgba(10, 18, 38, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // 1. Compute symmetric per-quad 3D normals (diagonal cross product) and depth.
    for (let r = 0; r < QROWS; r++) {
      for (let c = 0; c < QCOLS; c++) {
        const q = r * QCOLS + c;
        const i00 = idx(c, r);
        const i10 = idx(c + 1, r);
        const i11 = idx(c + 1, r + 1);
        const i01 = idx(c, r + 1);

        const d1x = px[i11] - px[i00];
        const d1y = py[i11] - py[i00];
        const d1z = pz[i11] - pz[i00];
        const d2x = px[i01] - px[i10];
        const d2y = py[i01] - py[i10];
        const d2z = pz[i01] - pz[i10];

        let nx = d1y * d2z - d1z * d2y;
        let ny = d1z * d2x - d1x * d2z;
        let nz = d1x * d2y - d1y * d2x;

        // Flip normal to face viewer (double-sided translucent silk).
        if (nz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        qNx[q] = nx / len;
        qNy[q] = ny / len;
        qNz[q] = nz / len;
        qZ[q] = (sz[i00] + sz[i10] + sz[i11] + sz[i01]) * 0.25;
      }
    }

    // 2. One smooth neighbor-averaging pass on normals to turn polygons into velvety silk.
    for (let r = 0; r < QROWS; r++) {
      for (let c = 0; c < QCOLS; c++) {
        const q = r * QCOLS + c;
        let nx = qNx[q] * 0.52;
        let ny = qNy[q] * 0.52;
        let nz = qNz[q] * 0.52;

        const qL = r * QCOLS + (c > 0 ? c - 1 : c);
        const qR = r * QCOLS + (c < QCOLS - 1 ? c + 1 : c);
        const qU = (r > 0 ? r - 1 : r) * QCOLS + c;
        const qD = (r < QROWS - 1 ? r + 1 : r) * QCOLS + c;

        nx += (qNx[qL] + qNx[qR] + qNx[qU] + qNx[qD]) * 0.12;
        ny += (qNy[qL] + qNy[qR] + qNy[qU] + qNy[qD]) * 0.12;
        nz += (qNz[qL] + qNz[qR] + qNz[qU] + qNz[qD]) * 0.12;

        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        sNx[q] = nx / len;
        sNy[q] = ny / len;
        sNz[q] = nz / len;
      }
    }

    // 3. Painter's sort back-to-front via insertion sort (nearly sorted frame-to-frame -> O(N)).
    for (let i = 1; i < QCOUNT; i++) {
      const key = quadOrder[i];
      const keyZ = qZ[key];
      let j = i - 1;
      while (j >= 0 && qZ[quadOrder[j]] > keyZ) {
        quadOrder[j + 1] = quadOrder[j];
        j--;
      }
      quadOrder[j + 1] = key;
    }

    // 4. Render seamless opaque silk body onto offscreen clothCanvas (zero grid cracks or seam overlaps).
    clothCtx.clearRect(0, 0, w, h);
    const zSpan = Math.max(40, clothW * 0.24);
    const expand = 0.65;

    for (let oi = 0; oi < QCOUNT; oi++) {
      const q = quadOrder[oi];
      const r = Math.floor(q / QCOLS);
      const c = q - r * QCOLS;

      const i00 = idx(c, r);
      const i10 = idx(c + 1, r);
      const i11 = idx(c + 1, r + 1);
      const i01 = idx(c, r + 1);

      const nx = sNx[q];
      const ny = sNy[q];
      const nz = sNz[q];

      // Moonlight illumination: wrapped diffuse + satin sheen + Fresnel grazing glow + cool sky fill.
      const ndotl = nx * LIGHT_L[0] + ny * LIGHT_L[1] + nz * LIGHT_L[2];
      const wrapDiff = Gallery.clamp((ndotl + 0.34) / 1.34, 0, 1);

      const ndoth = Gallery.clamp(nx * LIGHT_H[0] + ny * LIGHT_H[1] + nz * LIGHT_H[2], 0, 1);
      const satinSpec = Math.pow(ndoth, 10);
      const crispSpec = Math.pow(ndoth, 30);

      // Grazing Fresnel silk sheen: folded ridges brighten naturally where fibers stack in view.
      const rimSheen = Math.pow(Gallery.clamp(1 - Math.abs(nz), 0, 1), 1.85);

      const fill = Gallery.clamp((nx * LIGHT_FILL[0] + ny * LIGHT_FILL[1] + nz * LIGHT_FILL[2] + 0.25) / 1.25, 0, 1);

      // Forward-billowing crests catch slightly fuller moonlight; deep fold troughs sit in indigo shadow.
      const depthBoost = 0.74 + 0.26 * Gallery.clamp(0.5 + qZ[q] / zSpan, 0, 1);

      // Subtle spatial lunar falloff from upper-left across the veil.
      const u = (c + 0.5) / QCOLS;
      const v = (r + 0.5) / QROWS;
      const spatial = 1.07 - u * 0.12 - v * 0.10;

      const light = Gallery.clamp(
        (0.11 + wrapDiff * 0.56 + fill * 0.09 + satinSpec * 0.32 + rimSheen * 0.16) * depthBoost * spatial,
        0,
        1
      );
      qLight[q] = light;
      qSpec[q] = crispSpec;

      // Woven brushed-copper hem blend on the bottom two quad rows.
      const copperMix = r === QROWS - 1 ? 0.88 : r === QROWS - 2 ? 0.24 : 0;
      shadeSilk(light, crispSpec, copperMix, rgbScratch);

      const x0 = sx[i00], y0 = sy[i00];
      const x1 = sx[i10], y1 = sy[i10];
      const x2 = sx[i11], y2 = sy[i11];
      const x3 = sx[i01], y3 = sy[i01];
      const mx = (x0 + x1 + x2 + x3) * 0.25;
      const my = (y0 + y1 + y2 + y3) * 0.25;

      // Radially expand each quad slightly so adjacent quads seal with zero hairline gaps.
      clothCtx.beginPath();
      moveExpanded(clothCtx, x0, y0, mx, my, expand, true);
      moveExpanded(clothCtx, x1, y1, mx, my, expand, false);
      moveExpanded(clothCtx, x2, y2, mx, my, expand, false);
      moveExpanded(clothCtx, x3, y3, mx, my, expand, false);
      clothCtx.closePath();
      clothCtx.fillStyle = 'rgb(' + rgbScratch[0] + ',' + rgbScratch[1] + ',' + rgbScratch[2] + ')';
      clothCtx.fill();
    }

    // 5. Composite the seamless silk body with delicate sheer translucency over the night sky.
    ctx.save();
    ctx.globalAlpha = 0.87;
    ctx.drawImage(clothCanvas, 0, 0, w, h);
    ctx.restore();

    // 6. Layer fine gossamer warp & weft silk threads for subtle woven textile authenticity.
    drawSilkWeave(ctx);

    // 7. Luminous moonlit satin crest ribbons and delicate selvedge rim light.
    drawFoldHighlights(ctx);

    // 8. Woven brushed-copper hem band & delicate wind-trailed edge wisps.
    drawCopperHem(ctx);

    // 9. Subtle brushed-copper tie clasps at the gathered top stations.
    drawTieClasps(ctx);
  }

  function moveExpanded(ctx, x, y, mx, my, expand, isMove) {
    const dx = x - mx;
    const dy = y - my;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const ex = x + (dx / len) * expand;
    const ey = y + (dy / len) * expand;
    if (isMove) ctx.moveTo(ex, ey);
    else ctx.lineTo(ex, ey);
  }

  function strokeSmoothCurve(ctx, indices) {
    const n = indices.length;
    if (n < 2) return;
    ctx.moveTo(sx[indices[0]], sy[indices[0]]);
    for (let k = 1; k < n - 1; k++) {
      const i = indices[k];
      const next = indices[k + 1];
      const mx = (sx[i] + sx[next]) * 0.5;
      const my = (sy[i] + sy[next]) * 0.5;
      ctx.quadraticCurveTo(sx[i], sy[i], mx, my);
    }
    const last = indices[n - 1];
    ctx.lineTo(sx[last], sy[last]);
  }

  function drawSilkWeave(ctx) {
    ctx.save();
    ctx.lineCap = 'round';

    // Gossamer vertical warp threads (every 2nd column).
    ctx.beginPath();
    for (let c = 1; c < COLS - 1; c += 2) {
      for (let r = 0; r < ROWS; r++) colIndices[r] = idx(c, r);
      strokeSmoothCurve(ctx, colIndices);
    }
    ctx.strokeStyle = 'rgba(226, 234, 246, 0.058)';
    ctx.lineWidth = 0.55;
    ctx.stroke();

    // Gossamer horizontal weft threads (every 2nd row above the copper hem).
    ctx.beginPath();
    for (let r = 1; r < ROWS - 3; r += 2) {
      for (let c = 0; c < COLS; c++) rowIndices[c] = idx(c, r);
      strokeSmoothCurve(ctx, rowIndices);
    }
    ctx.strokeStyle = 'rgba(206, 220, 240, 0.046)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawFoldHighlights(ctx) {
    ctx.save();
    ctx.lineCap = 'round';

    // Luminous ivory-silver silk sheen tracing moonlit fold crests.
    ctx.lineWidth = 1.05;
    for (let r = 0; r < QROWS - 1; r++) {
      for (let c = 0; c < QCOLS; c++) {
        const q = r * QCOLS + c;
        const light = qLight[q];
        const spec = qSpec[q];
        if (light > 0.68 || spec > 0.22) {
          const strength = Gallery.clamp((light - 0.65) * 0.55 + spec * 0.45, 0, 0.42);
          const i00 = idx(c, r);
          const i01 = idx(c, r + 1);
          const i10 = idx(c + 1, r);
          const i11 = idx(c + 1, r + 1);
          ctx.strokeStyle = 'rgba(242, 237, 226, ' + strength.toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo((sx[i00] + sx[i10]) * 0.5, (sy[i00] + sy[i10]) * 0.5);
          ctx.lineTo((sx[i01] + sx[i11]) * 0.5, (sy[i01] + sy[i11]) * 0.5);
          ctx.stroke();
        }
      }
    }

    // Moonlit left selvedge rim (facing upper-left moonlight) and quiet right selvedge.
    for (let r = 0; r < ROWS; r++) {
      leftEdge[r] = idx(0, r);
      rightEdge[r] = idx(COLS - 1, r);
    }
    ctx.beginPath();
    strokeSmoothCurve(ctx, leftEdge);
    ctx.strokeStyle = 'rgba(242, 237, 226, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    strokeSmoothCurve(ctx, rightEdge);
    ctx.strokeStyle = 'rgba(164, 184, 214, 0.16)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.restore();
  }

  function drawCopperHem(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const rTop = ROWS - 3;
    const rMid = ROWS - 2;
    const rBot = ROWS - 1;

    // Fine upper brushed-copper stitch line separating silk body from hem band.
    for (let c = 0; c < COLS; c++) topLine[c] = idx(c, rTop);
    ctx.beginPath();
    strokeSmoothCurve(ctx, topLine);
    ctx.strokeStyle = 'rgba(208, 140, 96, 0.38)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Woven metallic satin cross-threads along the hem band, shaded by local moonlight angle.
    for (let c = 0; c < QCOLS; c++) {
      const q = (QROWS - 1) * QCOLS + c;
      const light = qLight[q];
      const spec = qSpec[q];
      const gleam = Gallery.clamp(light * 0.7 + spec * 0.65, 0, 1);

      const cr = Math.round(140 + 108 * gleam);
      const cg = Math.round(84 + 114 * gleam);
      const cb = Math.round(56 + 100 * gleam);

      const i00 = idx(c, rMid);
      const i10 = idx(c + 1, rMid);
      const i11 = idx(c + 1, rBot);
      const i01 = idx(c, rBot);

      // Subtle herringbone / couched metallic weft texture inside the hem band.
      ctx.strokeStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (0.28 + 0.34 * gleam).toFixed(3) + ')';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sx[i00], sy[i00]);
      ctx.lineTo(sx[i11], sy[i11]);
      ctx.moveTo((sx[i00] + sx[i10]) * 0.5, (sy[i00] + sy[i10]) * 0.5);
      ctx.lineTo((sx[i01] + sx[i11]) * 0.5, (sy[i01] + sy[i11]) * 0.5);
      ctx.stroke();

      // Warm soft glow behind the woven bottom hem cord on moonlit crests.
      if (gleam > 0.45) {
        ctx.strokeStyle = 'rgba(232, 178, 136, ' + ((gleam - 0.4) * 0.42).toFixed(3) + ')';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(sx[i01], sy[i01]);
        ctx.lineTo(sx[i11], sy[i11]);
        ctx.stroke();
      }

      // Crisp brushed-copper braided edge thread along the bottom hem.
      ctx.strokeStyle = 'rgba(' + Math.min(255, cr + 14) + ',' + Math.min(255, cg + 16) + ',' + Math.min(255, cb + 14) + ',' + (0.68 + 0.30 * gleam).toFixed(3) + ')';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(sx[i01], sy[i01]);
      ctx.lineTo(sx[i11], sy[i11]);
      ctx.stroke();

      // Whisper-delicate trailing copper-silk fringe wisps at every 2nd hem vertex.
      if (c % 2 === 0) {
        const dx = sx[i01] - sx[i00];
        const dy = sy[i01] - sy[i00];
        const segLen = Math.hypot(dx, dy) || 1;
        const fringeLen = Math.min(6.5, segLen * 0.34);
        ctx.strokeStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (0.28 + 0.24 * gleam).toFixed(3) + ')';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(sx[i01], sy[i01]);
        ctx.lineTo(sx[i01] + (dx / segLen) * fringeLen, sy[i01] + (dy / segLen) * fringeLen);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    if (size.width <= 0 || size.height <= 0) return;

    // Update smoothed pointer velocity for natural wind wake.
    if (pointer.position) {
      if (lastPtrX !== null && dt > 0.0001) {
        const ivx = (pointer.position.x - lastPtrX) / dt;
        const ivy = (pointer.position.y - lastPtrY) / dt;
        ptrVx = ptrVx * 0.68 + ivx * 0.32;
        ptrVy = ptrVy * 0.68 + ivy * 0.32;
      }
      lastPtrX = pointer.position.x;
      lastPtrY = pointer.position.y;
    } else {
      lastPtrX = null;
      lastPtrY = null;
      ptrVx *= 0.85;
      ptrVy *= 0.85;
    }

    // Advance Verlet physics on a steady fixed sub-step.
    accumulator = Math.min(accumulator + dt, STEP_DT * 2);
    while (accumulator >= STEP_DT) {
      simTime += STEP_DT;
      stepPhysics(STEP_DT, simTime, size);
      accumulator -= STEP_DT;
    }
    updateMotes(dt, time);

    // 1. Cached nocturnal indigo sky, moonlight wash, and shadowed orchard.
    ctx.drawImage(bgCanvas, 0, 0, size.width, size.height);

    // 2. Softly breathing stars in the upper night sky.
    drawStars(ctx, size, time);

    // 3. Far drifting orchard-blossom motes behind the silk veil.
    drawMotes(ctx, size, false, time);

    // 4. Project 3D cloth vertices once, then draw top suspension cord and silk veil.
    projectCloth();
    drawSuspensionCord(ctx);

    // 5. Seamless 3D-shaded translucent silk veil + gossamer weave + brushed-copper hem.
    renderCloth(ctx, size);

    // 6. Near drifting pale orchard-blossom motes in the foreground air.
    drawMotes(ctx, size, true, time);
  }

  Gallery.animate({
    canvas: canvas,
    cycle: 300,
    setup: setup,
    draw: draw,
  });
})();
