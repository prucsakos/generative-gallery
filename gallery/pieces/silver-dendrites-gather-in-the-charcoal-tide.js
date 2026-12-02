// Silver Dendrites Gather in the Charcoal Tide: off-lattice diffusion-limited
// aggregation in dark harbor water. Three to five quiet nuclei sit asymmetrically
// across a deep charcoal-slate ground. Wandering motes drift through a slow tidal
// current until they brush an existing branch and freeze into place, growing
// coral-like sea-frost dendrites tip by tip. Inner trunks settle into luminous
// deep teal while outer frost twigs taper to hairline pale silver, pulsing briefly
// with bioluminescence as each new crystal locks in. Moving the pointer draws
// drifting motes gently toward a soft circular halo, coaxing nearby dendrites
// toward the viewer's hand.
(function () {
  'use strict';

  const DEFAULT_SEED = 4729;
  const MAX_PARTICLES = 4800;
  const PREGROW_COUNT = 220; // delicate initial dendrites ready on frame 1
  const BLOOM_DURATION = 2.6; // seconds a freshly crystallized tip pulses
  const HOLD_SECONDS = 14; // serene pause once the reef matures
  const BASE_GROWTH_RATE = 46; // target crystallizations per second
  const BORDER_HIT_LIMIT = 14; // tips kissing the dark margin before holding

  const GROUND_INNER = '#131920';
  const GROUND_MID = '#0e1318';
  const GROUND_OUTER = '#0b0e12';
  const CRYSTAL_PALETTE = [
    '#1f6e72',
    '#2a8c8f',
    '#4ecdc4',
    '#8bd3ce',
    '#e2ecf0',
    '#f7fafc',
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const canvas = document.querySelector('.piece-canvas');
  const pointer = Gallery.trackCanvasPointer(canvas, true);

  // Palette lookup table and pre-rendered soft glow sprites (zero per-frame gradient allocs).
  const paletteLut = Gallery.paletteTable(CRYSTAL_PALETTE, 256);
  const silverGlowSprite = createGlowSprite(
    'rgba(247, 250, 252, 0.95)',
    'rgba(139, 211, 206, 0.42)',
    'rgba(78, 205, 196, 0.08)'
  );
  const tealGlowSprite = createGlowSprite(
    'rgba(78, 205, 196, 0.55)',
    'rgba(42, 140, 143, 0.22)',
    'rgba(42, 140, 143, 0.0)'
  );
  const moteGlowSprite = createGlowSprite(
    'rgba(226, 236, 240, 0.85)',
    'rgba(139, 211, 206, 0.28)',
    'rgba(42, 140, 143, 0.0)'
  );

  // Persistent DPR-scaled crystal layer.
  const crystalCanvas = document.createElement('canvas');
  const crystalCtx = crystalCanvas.getContext('2d');

  // Stuck particle storage in compact typed arrays.
  const px = new Float32Array(MAX_PARTICLES);
  const py = new Float32Array(MAX_PARTICLES);
  const pParent = new Int32Array(MAX_PARTICLES);
  const pCluster = new Uint8Array(MAX_PARTICLES);
  const pDepth = new Uint16Array(MAX_PARTICLES);
  const pBirth = new Float32Array(MAX_PARTICLES);
  const pColorT = new Float32Array(MAX_PARTICLES);
  const nextInCell = new Int32Array(MAX_PARTICLES);

  // Spatial hash grid for O(1) neighbor lookup.
  let gridHead = null;
  let gridCols = 1;
  let gridRows = 1;
  let cellSize = 6;

  // Per-run state initialized inside setup().
  let rng = null;
  let flowNoise = null;
  let width = 1;
  let height = 1;
  let shortSide = 1;
  let bond = 4;
  let stickRadius = 5;
  let stickRadiusSq = 25;
  let minClearSq = 4;
  let borderMargin = 20;
  let targetParticles = 3200;
  let stuckCount = 0;
  let borderHits = 0;
  let clusters = [];
  let motes = [];
  let blooms = [];
  let growthCarry = 0;
  let currentTime = 0;
  let matured = false;
  let matureTime = 0;
  let tideAngle = 0;
  let smoothPointer = null;
  let pointerPresence = 0;

  function createGlowSprite(inner, mid, outer) {
    const dim = 64;
    const half = dim / 2;
    const c = document.createElement('canvas');
    c.width = dim;
    c.height = dim;
    const gctx = c.getContext('2d');
    const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.28, mid);
    grad.addColorStop(0.68, outer);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, dim, dim);
    return c;
  }

  function rgbString(t, alpha) {
    const idx = Math.max(0, Math.min(255, Math.round(t * 255)));
    const c = paletteLut[idx];
    if (alpha === undefined) {
      return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    }
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha + ')';
  }

  function gridIndex(x, y) {
    const gx = Math.max(0, Math.min(gridCols - 1, Math.floor(x / cellSize)));
    const gy = Math.max(0, Math.min(gridRows - 1, Math.floor(y / cellSize)));
    return gy * gridCols + gx;
  }

  function insertIntoGrid(idx) {
    const cell = gridIndex(px[idx], py[idx]);
    nextInCell[idx] = gridHead[cell];
    gridHead[cell] = idx;
  }

  // Finds the nearest stuck particle within `maxDistSq` using the 3x3 spatial hash neighborhood.
  function findNearestStuck(x, y, maxDistSq) {
    const gx = Math.max(0, Math.min(gridCols - 1, Math.floor(x / cellSize)));
    const gy = Math.max(0, Math.min(gridRows - 1, Math.floor(y / cellSize)));
    const x0 = Math.max(0, gx - 1);
    const x1 = Math.min(gridCols - 1, gx + 1);
    const y0 = Math.max(0, gy - 1);
    const y1 = Math.min(gridRows - 1, gy + 1);

    let bestIdx = -1;
    let bestD2 = maxDistSq;

    for (let cy = y0; cy <= y1; cy++) {
      const rowOffset = cy * gridCols;
      for (let cx = x0; cx <= x1; cx++) {
        let idx = gridHead[rowOffset + cx];
        while (idx !== -1) {
          const dx = x - px[idx];
          const dy = y - py[idx];
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = idx;
          }
          idx = nextInCell[idx];
        }
      }
    }
    return bestIdx;
  }

  // Checks whether a candidate position clears existing stuck particles other than `ignoreIdx`.
  function hasClearance(x, y, ignoreIdx) {
    const gx = Math.max(0, Math.min(gridCols - 1, Math.floor(x / cellSize)));
    const gy = Math.max(0, Math.min(gridRows - 1, Math.floor(y / cellSize)));
    const x0 = Math.max(0, gx - 1);
    const x1 = Math.min(gridCols - 1, gx + 1);
    const y0 = Math.max(0, gy - 1);
    const y1 = Math.min(gridRows - 1, gy + 1);

    for (let cy = y0; cy <= y1; cy++) {
      const rowOffset = cy * gridCols;
      for (let cx = x0; cx <= x1; cx++) {
        let idx = gridHead[rowOffset + cx];
        while (idx !== -1) {
          if (idx !== ignoreIdx) {
            const dx = x - px[idx];
            const dy = y - py[idx];
            if (dx * dx + dy * dy < minClearSq) return false;
          }
          idx = nextInCell[idx];
        }
      }
    }
    return true;
  }

  // Draws one newly aggregated segment onto the persistent crystal canvas,
  // plus a faint vascular reinforcement glaze a few steps back toward the trunk.
  function paintCrystalSegment(idx) {
    const parent = pParent[idx];
    const x = px[idx];
    const y = py[idx];
    const depth = pDepth[idx];
    const colorT = pColorT[idx];

    if (parent < 0) {
      // Quiet luminous nucleus heart.
      const heartR = bond * 2.1;
      crystalCtx.save();
      crystalCtx.globalAlpha = 0.55;
      crystalCtx.drawImage(tealGlowSprite, x - heartR * 2, y - heartR * 2, heartR * 4, heartR * 4);
      crystalCtx.globalAlpha = 0.9;
      crystalCtx.fillStyle = rgbString(0.32);
      crystalCtx.beginPath();
      crystalCtx.arc(x, y, Math.max(1.2, bond * 0.34), 0, Gallery.TAU);
      crystalCtx.fill();
      crystalCtx.restore();
      return;
    }

    const x0 = px[parent];
    const y0 = py[parent];
    const taper = Math.exp(-depth * 0.068);
    const coreWidth = Math.max(0.65, bond * (0.145 + 0.39 * taper));
    const haloWidth = coreWidth * 2.9 + 1.0;

    crystalCtx.lineCap = 'round';
    crystalCtx.lineJoin = 'round';

    // Soft submerged halo under the newly crystallized twig.
    crystalCtx.strokeStyle = rgbString(Math.max(0.18, colorT - 0.14), 0.105 + 0.04 * taper);
    crystalCtx.lineWidth = haloWidth;
    crystalCtx.beginPath();
    crystalCtx.moveTo(x0, y0);
    crystalCtx.lineTo(x, y);
    crystalCtx.stroke();

    // Crisp luminous crystalline core stroke.
    crystalCtx.strokeStyle = rgbString(colorT, 0.72 + 0.24 * (1 - taper * 0.45));
    crystalCtx.lineWidth = coreWidth;
    crystalCtx.beginPath();
    crystalCtx.moveTo(x0, y0);
    crystalCtx.lineTo(x, y);
    crystalCtx.stroke();

    // Delicate pale-silver rime highlight on finer outer twigs and nodes.
    if (depth >= 8 && (idx & 1) === 0) {
      crystalCtx.fillStyle = rgbString(Math.min(1, colorT + 0.16), 0.52);
      crystalCtx.beginPath();
      crystalCtx.arc(x, y, Math.max(0.42, coreWidth * 0.44), 0, Gallery.TAU);
      crystalCtx.fill();
    }

    // Subtle vascular glaze up to 5 ancestors so major active limbs naturally
    // gain quiet trunk authority over dormant side needles.
    let child = parent;
    for (let step = 0; step < 5; step++) {
      const anc = pParent[child];
      if (anc < 0) break;
      const ancDepth = pDepth[child];
      const ancTaper = Math.exp(-ancDepth * 0.068);
      const glazeW = Math.max(0.85, bond * (0.2 + 0.46 * ancTaper));
      const glazeT = Math.max(0.06, pColorT[child] - 0.08);
      crystalCtx.strokeStyle = rgbString(glazeT, 0.032 * (1 - step * 0.15));
      crystalCtx.lineWidth = glazeW;
      crystalCtx.beginPath();
      crystalCtx.moveTo(px[anc], py[anc]);
      crystalCtx.lineTo(px[child], py[child]);
      crystalCtx.stroke();
      child = anc;
    }
  }

  // Commits a new stuck particle attached to `parentIdx` at snapped contact distance.
  function stickParticle(wx, wy, parentIdx, birthTime, addBloom) {
    if (stuckCount >= MAX_PARTICLES) return -1;

    const parX = px[parentIdx];
    const parY = py[parentIdx];
    let dx = wx - parX;
    let dy = wy - parY;
    let dist = Math.hypot(dx, dy);
    let angle = dist > 1e-4 ? Math.atan2(dy, dx) : rng.range(0, Gallery.TAU);

    // Tiny organic frost facet jitter.
    angle += rng.range(-0.08, 0.08);
    const stepLen = bond * rng.range(0.92, 1.08);
    const nx = parX + Math.cos(angle) * stepLen;
    const ny = parY + Math.sin(angle) * stepLen;

    if (nx < 4 || nx > width - 4 || ny < 4 || ny > height - 4) return -1;
    if (!hasClearance(nx, ny, parentIdx)) return -1;

    const idx = stuckCount++;
    const cid = pCluster[parentIdx];
    const cluster = clusters[cid];
    const depth = pDepth[parentIdx] + 1;

    const rFromSeed = Math.hypot(nx - cluster.x, ny - cluster.y);
    if (rFromSeed > cluster.maxR) cluster.maxR = rFromSeed;
    cluster.count++;

    // Map depth + radial maturity to deep luminous teal -> sea-glass -> pale silver tips.
    const depthNorm = Math.min(1, depth / cluster.depthScale);
    const radialNorm = Math.min(1, rFromSeed / (shortSide * 0.28));
    const colorT = Math.max(
      0.04,
      Math.min(0.98, 0.08 + depthNorm * 0.56 + radialNorm * 0.30 + cluster.hueShift)
    );

    px[idx] = nx;
    py[idx] = ny;
    pParent[idx] = parentIdx;
    pCluster[idx] = cid;
    pDepth[idx] = depth;
    pBirth[idx] = birthTime;
    pColorT[idx] = colorT;

    insertIntoGrid(idx);
    paintCrystalSegment(idx);

    if (addBloom) {
      blooms.push(idx);
    }

    if (
      nx < borderMargin ||
      nx > width - borderMargin ||
      ny < borderMargin ||
      ny > height - borderMargin
    ) {
      borderHits++;
    }

    return idx;
  }

  // Chooses a cluster weighted gently by its character and proximity to the pointer.
  function pickClusterForWalk(usePointerBias) {
    let totalWeight = 0;
    for (let i = 0; i < clusters.length; i++) {
      let w = clusters[i].weight;
      if (usePointerBias && pointerPresence > 0.05 && smoothPointer) {
        const d = Math.hypot(clusters[i].x - smoothPointer.x, clusters[i].y - smoothPointer.y);
        const boost = Math.exp(-d / (shortSide * 0.45));
        w *= 1 + boost * 1.45 * pointerPresence;
      }
      clusters[i].tmpWeight = w;
      totalWeight += w;
    }

    let r = rng.next() * totalWeight;
    for (let i = 0; i < clusters.length; i++) {
      r -= clusters[i].tmpWeight;
      if (r <= 0) return clusters[i];
    }
    return clusters[clusters.length - 1];
  }

  // Computes gentle harbor tide velocity at (x, y) plus subtle pointer halo pull.
  function tideDriftAt(x, y, time, includePointer) {
    const scale = 0.0022;
    const n = flowNoise(x * scale + time * 0.015, y * scale - time * 0.012);
    const angle = tideAngle + (n - 0.5) * 2.4;
    let vx = Math.cos(angle) * 0.24;
    let vy = Math.sin(angle) * 0.24;

    if (includePointer && pointerPresence > 0.02 && smoothPointer) {
      const haloR = shortSide * 0.105;
      const dx = smoothPointer.x - x;
      const dy = smoothPointer.y - y;
      const dist = Math.hypot(dx, dy) + 1e-4;
      const influence = Math.exp(-(dist * dist) / (2 * Math.pow(haloR * 2.6, 2))) * pointerPresence;
      if (influence > 0.004) {
        // Gently pull toward the soft circular halo ring around the pointer, with a delicate swirl.
        const radialErr = (dist - haloR) / haloR;
        const ux = dx / dist;
        const uy = dy / dist;
        const radialPull = Math.max(-0.5, Math.min(1.0, radialErr)) * 0.65 * influence;
        const swirl = 0.28 * influence;
        vx += ux * radialPull - uy * swirl;
        vy += uy * radialPull + ux * swirl;
      }
    }

    return { vx: vx, vy: vy };
  }

  // Runs a fast off-lattice random walker from a launch ring just outside a cluster.
  function runFastWalker(birthTime, addBloom, usePointerBias) {
    const cluster = pickClusterForWalk(usePointerBias);
    const launchBase = cluster.maxR + bond * 2.4;
    const reflectR = cluster.maxR + bond * 9.5;
    const reflectRSq = reflectR * reflectR;

    function placeOnLaunchRing() {
      let a = rng.range(0, Gallery.TAU);
      if (usePointerBias && pointerPresence > 0.05 && smoothPointer && rng.next() < 0.44 * pointerPresence) {
        // Gently bias launch direction toward the viewer's hand.
        const toPtr = Math.atan2(smoothPointer.y - cluster.y, smoothPointer.x - cluster.x);
        a = toPtr + rng.range(-0.92, 0.92);
      }
      const r = launchBase + bond * rng.range(0, 1.8);
      return {
        x: Math.max(8, Math.min(width - 8, cluster.x + Math.cos(a) * r)),
        y: Math.max(8, Math.min(height - 8, cluster.y + Math.sin(a) * r)),
      };
    }

    let pos = placeOnLaunchRing();
    let wx = pos.x;
    let wy = pos.y;

    const stepSize = bond * 0.96;
    const maxSteps = 360;

    for (let s = 0; s < maxSteps; s++) {
      const a = rng.range(0, Gallery.TAU);
      let dx = Math.cos(a) * stepSize;
      let dy = Math.sin(a) * stepSize;

      // Subtle tidal drift.
      dx += Math.cos(tideAngle) * stepSize * 0.08;
      dy += Math.sin(tideAngle) * stepSize * 0.08;

      // Subtle pointer halo attraction when active.
      if (usePointerBias && pointerPresence > 0.05 && smoothPointer) {
        const pdx = smoothPointer.x - wx;
        const pdy = smoothPointer.y - wy;
        const pDist = Math.hypot(pdx, pdy) + 1e-4;
        const haloR = shortSide * 0.105;
        if (pDist < haloR * 3.2) {
          const pull = ((pDist - haloR) / (haloR * 3.2)) * 0.24 * pointerPresence;
          dx += (pdx / pDist) * stepSize * pull;
          dy += (pdy / pDist) * stepSize * pull;
        }
      }

      wx += dx;
      wy += dy;

      const cdx = wx - cluster.x;
      const cdy = wy - cluster.y;
      if (
        wx < 4 ||
        wx > width - 4 ||
        wy < 4 ||
        wy > height - 4 ||
        cdx * cdx + cdy * cdy > reflectRSq
      ) {
        // Re-inject onto the launch ring (mathematically faithful to 2D Brownian recurrence).
        pos = placeOnLaunchRing();
        wx = pos.x;
        wy = pos.y;
        continue;
      }

      const hit = findNearestStuck(wx, wy, stickRadiusSq);
      if (hit !== -1) {
        return stickParticle(wx, wy, hit, birthTime, addBloom) !== -1;
      }
    }
    return false;
  }

  // Places 3 to 5 nucleation seeds with quiet asymmetric balance across the dark water.
  function createNucleationClusters() {
    const count = 3 + Math.floor(rng.next() * 3); // 3, 4, or 5
    const placed = [];

    // Primary focal reef heart placed gently off-center (golden proportion).
    const flipX = rng.next() < 0.5 ? 1 : -1;
    const flipY = rng.next() < 0.5 ? 1 : -1;
    const primaryX = width * (0.5 + flipX * rng.range(0.06, 0.13));
    const primaryY = height * (0.5 + flipY * rng.range(0.03, 0.10));

    placed.push({
      x: primaryX,
      y: primaryY,
      maxR: bond * 1.2,
      count: 1,
      weight: 1.32,
      hueShift: rng.range(-0.04, 0.03),
      depthScale: rng.range(36, 46),
      tmpWeight: 1,
    });

    const minDist = Math.max(shortSide * 0.25, Math.min(width, height) * 0.24);
    const padX = Math.max(width * 0.17, borderMargin * 2.5);
    const padY = Math.max(height * 0.19, borderMargin * 2.5);
    const baseAngle = rng.range(0, Gallery.TAU);

    for (let i = 1; i < count; i++) {
      let best = null;
      let bestScore = -1;
      const sectorAngle = baseAngle + ((i - 1) / (count - 1)) * Gallery.TAU;

      for (let attempt = 0; attempt < 48; attempt++) {
        const a = sectorAngle + rng.range(-0.65, 0.65);
        const rx = width * rng.range(0.20, 0.34);
        const ry = height * rng.range(0.18, 0.32);
        const cx = Math.max(padX, Math.min(width - padX, width * 0.5 + Math.cos(a) * rx));
        const cy = Math.max(padY, Math.min(height - padY, height * 0.5 + Math.sin(a) * ry));

        let nearest = Infinity;
        for (let j = 0; j < placed.length; j++) {
          const d = Math.hypot(cx - placed[j].x, cy - placed[j].y);
          if (d < nearest) nearest = d;
        }
        if (nearest > bestScore) {
          bestScore = nearest;
          best = { x: cx, y: cy };
        }
        if (nearest >= minDist) break;
      }

      placed.push({
        x: best.x,
        y: best.y,
        maxR: bond * 1.2,
        count: 1,
        weight: rng.range(0.74, 1.08),
        hueShift: rng.range(-0.05, 0.06),
        depthScale: rng.range(32, 44),
        tmpWeight: 1,
      });
    }

    clusters = placed;

    for (let i = 0; i < clusters.length; i++) {
      const idx = stuckCount++;
      px[idx] = clusters[i].x;
      py[idx] = clusters[i].y;
      pParent[idx] = -1;
      pCluster[idx] = i;
      pDepth[idx] = 0;
      pBirth[idx] = -BLOOM_DURATION;
      pColorT[idx] = 0.14;
      insertIntoGrid(idx);
      paintCrystalSegment(idx);
    }
  }

  function spawnMote(mote, initialSpread) {
    const cluster = clusters[Math.floor(rng.next() * clusters.length)];
    let x = 0;
    let y = 0;

    if (initialSpread) {
      // Spread initial wandering motes gracefully across the whole harbor canvas.
      x = rng.range(12, width - 12);
      y = rng.range(12, height - 12);
    } else if (pointerPresence > 0.15 && smoothPointer && rng.next() < 0.25 * pointerPresence) {
      const a = rng.range(0, Gallery.TAU);
      const r = shortSide * rng.range(0.08, 0.22);
      x = smoothPointer.x + Math.cos(a) * r;
      y = smoothPointer.y + Math.sin(a) * r;
    } else {
      const a = rng.range(0, Gallery.TAU);
      const r = cluster.maxR + bond * rng.range(7, 26);
      x = cluster.x + Math.cos(a) * r;
      y = cluster.y + Math.sin(a) * r;
    }

    if (x < 8 || x > width - 8 || y < 8 || y > height - 8) {
      x = rng.range(14, width - 14);
      y = rng.range(14, height - 14);
    }

    mote.x = x;
    mote.y = y;
    mote.px = x;
    mote.py = y;
    mote.vx = rng.range(-6, 6);
    mote.vy = rng.range(-6, 6);
    mote.phase = rng.range(0, Gallery.TAU);
    mote.speed = rng.range(0.75, 1.35);
    mote.size = rng.range(0.75, 1.65);
    mote.tint = rng.range(0.42, 0.96);
    mote.fade = initialSpread ? rng.range(0.4, 1) : 0;
  }

  function setup(ctx, size) {
    width = Math.max(2, size.width);
    height = Math.max(2, size.height);
    shortSide = Math.min(width, height);

    // Match Gallery.animate's current DPR (up to 2) on the persistent crystal layer.
    const dpr = Math.max(1, Math.min(2, canvas.width / width || window.devicePixelRatio || 1));
    crystalCanvas.width = Math.max(1, Math.round(width * dpr));
    crystalCanvas.height = Math.max(1, Math.round(height * dpr));
    crystalCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    crystalCtx.clearRect(0, 0, width, height);

    rng = Gallery.createRandom(seed);
    flowNoise = Gallery.createLayeredNoise(rng, 2);
    tideAngle = rng.range(-0.45, 0.45) + (rng.next() < 0.5 ? 0 : Math.PI);

    // Scale bond length gracefully from compact preview cards up to large displays.
    bond = Math.max(2.15, Math.min(5.2, shortSide * 0.0049));
    stickRadius = bond * 1.24;
    stickRadiusSq = stickRadius * stickRadius;
    minClearSq = Math.pow(bond * 0.56, 2);
    borderMargin = Math.max(14, shortSide * 0.044);

    // Build O(1) intrusive spatial hash grid.
    cellSize = Math.max(2.5, stickRadius * 1.05);
    gridCols = Math.ceil(width / cellSize) + 2;
    gridRows = Math.ceil(height / cellSize) + 2;
    gridHead = new Int32Array(gridCols * gridRows);
    gridHead.fill(-1);
    nextInCell.fill(-1);

    const areaScale = Math.max(0.42, Math.min(1.38, (width * height) / (1280 * 800)));
    targetParticles = Math.min(MAX_PARTICLES - 20, Math.round(2950 * areaScale));

    stuckCount = 0;
    borderHits = 0;
    blooms = [];
    growthCarry = 0;
    currentTime = 0;
    matured = false;
    matureTime = 0;

    createNucleationClusters();

    // Pre-grow a delicate crystalline core so frame 1 (and ?preview cards)
    // immediately reveal luminous silver-teal coral dendrites.
    const preTarget = Math.min(targetParticles, stuckCount + PREGROW_COUNT);
    const maxAttempts = PREGROW_COUNT * 24;
    let attempts = 0;
    while (stuckCount < preTarget && attempts < maxAttempts) {
      attempts++;
      const progress = (stuckCount - clusters.length) / PREGROW_COUNT;
      // Stagger birth times on the newest ~42 pre-grown tips so they softly glow on arrival.
      const isFreshTip = progress > 0.8;
      const birth = isFreshTip ? -rng.range(0.15, 1.35) : -BLOOM_DURATION - 1;
      runFastWalker(birth, isFreshTip, false);
    }

    // Populate ~180–260 drifting harbor motes.
    const moteCount = Math.max(180, Math.min(260, Math.round((width * height) / 4800)));
    motes = [];
    for (let i = 0; i < moteCount; i++) {
      const m = {};
      spawnMote(m, true);
      motes.push(m);
    }
  }

  function updatePointer(dt) {
    const pos = pointer.position;
    if (pos) {
      if (!smoothPointer) {
        smoothPointer = { x: pos.x, y: pos.y };
      } else {
        const ease = 1 - Math.exp(-8 * dt);
        smoothPointer.x += (pos.x - smoothPointer.x) * ease;
        smoothPointer.y += (pos.y - smoothPointer.y) * ease;
      }
      pointerPresence = Math.min(1, pointerPresence + dt * 2.4);
    } else {
      pointerPresence = Math.max(0, pointerPresence - dt * 1.4);
    }
  }

  function stepAggregation(dt, time) {
    if (matured) return;

    let stuckThisFrame = 0;
    const moveScale = Math.min(2.2, dt * 60);

    // Advance the ~220 visible motes; when one brushes a branch, it genuinely sticks.
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.px = m.x;
      m.py = m.y;
      m.fade = Math.min(1, m.fade + dt * 0.9);

      const drift = tideDriftAt(m.x, m.y, time, true);
      const jitter = 22 * m.speed;
      m.vx = m.vx * 0.86 + (drift.vx * 36 + rng.range(-jitter, jitter)) * 0.14;
      m.vy = m.vy * 0.86 + (drift.vy * 36 + rng.range(-jitter, jitter)) * 0.14;

      m.x += m.vx * dt * 1.65;
      m.y += m.vy * dt * 1.65;

      if (m.x < 4 || m.x > width - 4 || m.y < 4 || m.y > height - 4) {
        spawnMote(m, false);
        continue;
      }

      if (m.fade > 0.25) {
        const hit = findNearestStuck(m.x, m.y, stickRadiusSq);
        if (hit !== -1) {
          if (stickParticle(m.x, m.y, hit, time, true) !== -1) {
            stuckThisFrame++;
            spawnMote(m, false);
          }
        }
      }
    }

    // Gentle tidal breath modulates overall crystallization cadence.
    const tidalBreath = 0.78 + 0.28 * Math.sin(time * 0.42);
    growthCarry += BASE_GROWTH_RATE * tidalBreath * dt;
    const desired = Math.min(5, Math.floor(growthCarry));
    growthCarry -= desired;

    const needed = Math.max(0, desired - stuckThisFrame);
    let tries = 0;
    const maxTries = Math.max(6, needed * 10 * moveScale);
    let added = 0;

    while (added < needed && tries < maxTries && stuckCount < targetParticles) {
      tries++;
      if (runFastWalker(time, true, true)) {
        added++;
      }
    }

    if (
      stuckCount >= targetParticles ||
      (borderHits >= BORDER_HIT_LIMIT && stuckCount >= targetParticles * 0.52)
    ) {
      matured = true;
      matureTime = time;
    }
  }

  function stepMotesIdle(dt, time) {
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.px = m.x;
      m.py = m.y;
      m.fade = Math.min(1, m.fade + dt * 0.8);

      const drift = tideDriftAt(m.x, m.y, time, true);
      const jitter = 14 * m.speed;
      m.vx = m.vx * 0.9 + (drift.vx * 26 + rng.range(-jitter, jitter)) * 0.1;
      m.vy = m.vy * 0.9 + (drift.vy * 26 + rng.range(-jitter, jitter)) * 0.1;

      m.x += m.vx * dt * 1.3;
      m.y += m.vy * dt * 1.3;

      if (m.x < 4 || m.x > width - 4 || m.y < 4 || m.y > height - 4) {
        spawnMote(m, true);
      }
    }
  }

  function drawHarborGround(ctx, time) {
    // Deep charcoal-slate water ground.
    const cx = width * 0.5;
    const cy = height * 0.48;
    const rad = Math.max(width, height) * 0.72;
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    bg.addColorStop(0, GROUND_INNER);
    bg.addColorStop(0.54, GROUND_MID);
    bg.addColorStop(1, GROUND_OUTER);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle breathing abyssal-teal current washes in the deep tide.
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const phase = time * (0.09 + i * 0.04) + i * 2.4;
      const wx = width * (0.36 + 0.28 * i + Math.sin(phase) * 0.08);
      const wy = height * (0.44 + 0.12 * i + Math.cos(phase * 0.8) * 0.07);
      const r = shortSide * (0.52 + i * 0.12);
      ctx.globalAlpha = 0.065 + 0.02 * Math.sin(phase * 1.3);
      ctx.drawImage(tealGlowSprite, wx - r, wy - r, r * 2, r * 2);
    }

    // Quiet deep-water luminescence behind each nucleation heart.
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const glowR = Math.max(shortSide * 0.12, c.maxR * 1.25);
      const pulse = 0.09 + 0.025 * Math.sin(time * 0.65 + i * 1.7);
      ctx.globalAlpha = pulse;
      ctx.drawImage(tealGlowSprite, c.x - glowR, c.y - glowR, glowR * 2, glowR * 2);
    }

    // Whisper-soft circular water halo around the viewer's pointer.
    if (pointerPresence > 0.02 && smoothPointer) {
      const haloR = shortSide * 0.105;
      ctx.globalAlpha = 0.08 * pointerPresence;
      ctx.drawImage(
        tealGlowSprite,
        smoothPointer.x - haloR * 1.6,
        smoothPointer.y - haloR * 1.6,
        haloR * 3.2,
        haloR * 3.2
      );
      ctx.globalAlpha = 0.065 * pointerPresence;
      ctx.strokeStyle = '#8bd3ce';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(smoothPointer.x, smoothPointer.y, haloR, 0, Gallery.TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTipBlooms(ctx, time) {
    if (blooms.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    let write = 0;
    for (let i = 0; i < blooms.length; i++) {
      const idx = blooms[i];
      const age = time - pBirth[idx];
      if (age < 0) {
        blooms[write++] = idx;
        continue;
      }
      if (age >= BLOOM_DURATION) continue;

      blooms[write++] = idx;
      const u = age / BLOOM_DURATION;
      const rise = Math.min(1, age / 0.16);
      const decay = Math.pow(1 - u, 1.85);
      const shimmer = 0.9 + 0.1 * Math.sin(age * 10 + idx * 0.7);
      const env = rise * decay * shimmer;

      const x = px[idx];
      const y = py[idx];
      const par = pParent[idx];

      // Luminous teal-silver bloom halo at the freshly frozen crystal tip.
      const haloR = bond * (2.6 + 1.8 * u);
      ctx.globalAlpha = 0.42 * env;
      ctx.drawImage(tealGlowSprite, x - haloR, y - haloR, haloR * 2, haloR * 2);

      const coreR = bond * (1.25 + 0.55 * (1 - u));
      ctx.globalAlpha = 0.72 * env;
      ctx.drawImage(silverGlowSprite, x - coreR, y - coreR, coreR * 2, coreR * 2);

      // Freshly lit pale-silver twig highlight cooling into the crystal.
      if (par >= 0) {
        ctx.globalAlpha = 0.65 * env;
        ctx.strokeStyle = '#f7fafc';
        ctx.lineWidth = Math.max(0.8, bond * 0.24 * (1 - u * 0.35));
        ctx.beginPath();
        ctx.moveTo(px[par], py[par]);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    blooms.length = write;
    ctx.restore();
  }

  function drawMotes(ctx, time) {
    ctx.save();
    ctx.lineCap = 'round';

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const twinkle = 0.55 + 0.45 * Math.sin(time * (1.3 + m.speed * 0.6) + m.phase);
      const baseAlpha = m.fade * twinkle * (matured ? 0.34 : 0.42);
      if (baseAlpha < 0.02) continue;

      // Faint drifting wisp behind the suspended mote.
      const tailX = m.x - (m.x - m.px) * 3.2;
      const tailY = m.y - (m.y - m.py) * 3.2;
      ctx.strokeStyle = rgbString(m.tint, baseAlpha * 0.45);
      ctx.lineWidth = m.size * 0.7;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();

      // Tiny luminous sea-frost speck.
      const halo = m.size * 3.4;
      ctx.globalAlpha = baseAlpha * 0.48;
      ctx.drawImage(moteGlowSprite, m.x - halo, m.y - halo, halo * 2, halo * 2);

      ctx.globalAlpha = 1;
      ctx.fillStyle = rgbString(Math.min(1, m.tint + 0.08), baseAlpha * 0.92);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * 0.62, 0, Gallery.TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    currentTime = time;
    updatePointer(dt);

    if (matured) {
      stepMotesIdle(dt, time);
    } else {
      stepAggregation(dt, time);
    }

    drawHarborGround(ctx, time);

    // Composite the persistent DPR-scaled silver-teal crystal layer.
    ctx.drawImage(crystalCanvas, 0, 0, width, height);

    drawTipBlooms(ctx, time);
    drawMotes(ctx, time);
  }

  function done() {
    return matured && currentTime - matureTime >= HOLD_SECONDS;
  }

  Gallery.animate({
    canvas: canvas,
    done: done,
    setup: setup,
    draw: draw,
  });
})();
