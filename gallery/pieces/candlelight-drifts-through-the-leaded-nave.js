(function () {
  'use strict';

  const DEFAULT_SEED = 7419;
  const TARGET_CELLS = 48;
  const CANDLE_COUNT = 4;
  const MOTE_COUNT = 34;

  // Jewel-toned stained-glass material definitions:
  // shadow (unlit night), base (ambient nave), lit (warm candlelight),
  // core (direct flame transmission), bevel (refracted glass rim).
  const GLASS_TYPES = [
    {
      name: 'midnight-plum',
      weight: 0.17,
      shadow: [20, 9, 25],
      base: [45, 19, 48],      // #2d1330
      lit: [96, 36, 90],
      core: [176, 82, 122],
      bevel: [218, 152, 182],
    },
    {
      name: 'velvet-plum',
      weight: 0.14,
      shadow: [32, 13, 36],
      base: [75, 29, 74],      // #4b1d4a
      lit: [128, 46, 98],
      core: [208, 114, 128],
      bevel: [236, 174, 180],
    },
    {
      name: 'cathedral-burgundy',
      weight: 0.22,
      shadow: [44, 8, 16],
      base: [110, 20, 35],     // #6e1423
      lit: [164, 34, 52],
      core: [228, 108, 70],
      bevel: [246, 172, 128],
    },
    {
      name: 'garnet-claret',
      weight: 0.18,
      shadow: [56, 12, 22],
      base: [143, 29, 50],     // #8f1d32
      lit: [198, 52, 66],
      core: [242, 144, 84],
      bevel: [252, 198, 140],
    },
    {
      name: 'brushed-copper',
      weight: 0.16,
      shadow: [60, 28, 18],
      base: [146, 74, 44],
      lit: [198, 112, 66],     // #b8673e glowing
      core: [244, 182, 104],
      bevel: [252, 214, 152],
    },
    {
      name: 'warm-amber',
      weight: 0.13,
      shadow: [82, 42, 16],
      base: [188, 110, 38],
      lit: [230, 148, 52],     // #e08a2e
      core: [250, 208, 120],   // #f5c16c
      bevel: [255, 236, 184],
    },
  ];

  const OBSIDIAN_CAME = '#0a070b';

  const canvas = document.querySelector('.piece-canvas');
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const pointer = Gallery.trackCanvasPointer(canvas, true);

  let cells = [];
  let candles = [];
  let motes = [];
  let cols = 8;
  let rows = 6;
  let neighborOrder = [];
  let activeLights = [];

  const lantern = {
    x: 0,
    y: 0,
    alpha: 0,
  };


  function rgbStr(c, alpha) {
    const r = Math.round(Gallery.clamp(c[0], 0, 255));
    const g = Math.round(Gallery.clamp(c[1], 0, 255));
    const b = Math.round(Gallery.clamp(c[2], 0, 255));
    if (alpha === undefined) {
      return 'rgb(' + r + ',' + g + ',' + b + ')';
    }
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
  }

  function jitterColor(rgb, delta) {
    return [
      Gallery.clamp(rgb[0] + delta[0], 0, 255),
      Gallery.clamp(rgb[1] + delta[1], 0, 255),
      Gallery.clamp(rgb[2] + delta[2], 0, 255),
    ];
  }

  function pickGlassType(rng, u, v) {
    // Slightly favour luminous amber, copper, and garnet near the central nave,
    // and deeper plum & nocturnal burgundy along the vaulted outer margins.
    const distFromCenter = Math.hypot((u - 0.5) * 1.35, (v - 0.5) * 1.15);
    const centerBias = Gallery.clamp(1 - distFromCenter, 0, 1);

    let total = 0;
    const weights = [];
    for (let i = 0; i < GLASS_TYPES.length; i++) {
      let w = GLASS_TYPES[i].weight;
      if (i <= 1) w *= 0.72 + 0.78 * (1 - centerBias); // plum richer on edges
      if (i === 4) w *= 0.85 + 0.35 * centerBias;      // copper
      if (i === 5) w *= 0.55 + 0.95 * centerBias;      // rare amber jewels
      weights.push(w);
      total += w;
    }

    let roll = rng.next() * total;
    for (let i = 0; i < GLASS_TYPES.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return GLASS_TYPES[i];
    }
    return GLASS_TYPES[2];
  }

  function makeGlassMaterial(rng, type) {
    const dr = rng.range(-10, 10);
    const dg = rng.range(-7, 7);
    const db = rng.range(-8, 8);
    const delta = [dr, dg, db];
    return {
      isAmber: type.name === 'warm-amber',
      isCopper: type.name === 'brushed-copper',
      shadow: jitterColor(type.shadow, [dr * 0.4, dg * 0.4, db * 0.4]),
      base: jitterColor(type.base, delta),
      lit: jitterColor(type.lit, delta),
      core: jitterColor(type.core, [dr * 0.6, dg * 0.6, db * 0.6]),
      bevel: type.bevel,
    };
  }

  function spawnMote(m, rng, size, randomAge) {
    m.x = rng.range(0.04, 0.96) * size.width;
    m.y = rng.range(0.08, 1.02) * size.height;
    m.vy = -rng.range(6, 17);
    m.swayAmp = rng.range(6, 20);
    m.swayFreq = rng.range(0.35, 0.85);
    m.phase = rng.range(0, Gallery.TAU);
    m.radius = rng.range(0.9, 2.3);
    m.life = rng.range(9, 19);
    m.age = randomAge ? rng.range(0, m.life) : 0;
    m.warmth = rng.range(0.55, 1.0);
  }

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const aspect = size.width / Math.max(size.height, 1);

    cols = Math.max(5, Math.round(Math.sqrt(TARGET_CELLS * aspect)));
    rows = Math.max(4, Math.round(TARGET_CELLS / cols));
    const count = cols * rows;

    cells = [];
    let amberCount = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hu = Gallery.clamp((c + 0.5 + rng.range(-0.3, 0.3)) / cols, 0.04, 0.96);
        const hv = Gallery.clamp((r + 0.5 + rng.range(-0.3, 0.3)) / rows, 0.04, 0.96);
        const type = pickGlassType(rng, hu, hv);
        if (type.name === 'warm-amber') amberCount++;

        cells.push({
          hu: hu,
          hv: hv,
          ampU: rng.range(0.2, 0.38) / cols,
          ampV: rng.range(0.2, 0.38) / rows,
          freqU: rng.range(0.11, 0.24),
          freqV: rng.range(0.11, 0.24),
          phaseU: rng.range(0, Gallery.TAU),
          phaseV: rng.range(0, Gallery.TAU),
          freq2U: rng.range(0.21, 0.39),
          freq2V: rng.range(0.21, 0.39),
          phase2U: rng.range(0, Gallery.TAU),
          phase2V: rng.range(0, Gallery.TAU),
          sheenAngle: rng.range(0, Gallery.TAU),
          sheenBias: rng.range(0.15, 0.38),
          glassDensity: rng.range(0.88, 1.12),
          material: makeGlassMaterial(rng, type),
          x: hu * size.width,
          y: hv * size.height,
          poly: null,
          cx: 0,
          cy: 0,
          radius: 40,
          inradius: 28,
          light: 0,
          lightDx: 0,
          lightDy: -1,
        });
      }
    }

    // Guarantee a balanced handful of luminous amber jewel panes across any seed.
    const minAmber = Math.max(4, Math.round(count * 0.1));
    if (amberCount < minAmber) {
      const amberType = GLASS_TYPES[5];
      for (let k = amberCount; k < minAmber; k++) {
        const idx = Math.floor(rng.next() * cells.length);
        cells[idx].material = makeGlassMaterial(rng, amberType);
      }
    }

    neighborOrder = new Array(count);
    for (let i = 0; i < count; i++) {
      neighborOrder[i] = { index: i, distSq: 0 };
    }

    // Four drifting candle sources spaced across the cathedral nave bays.
    candles = [];
    for (let i = 0; i < CANDLE_COUNT; i++) {
      const bayU = (i + 0.5) / CANDLE_COUNT;
      const bayV = i % 2 === 0 ? 0.42 : 0.62;
      candles.push({
        baseU: Gallery.clamp(bayU + rng.range(-0.08, 0.08), 0.14, 0.86),
        baseV: Gallery.clamp(bayV + rng.range(-0.1, 0.1), 0.2, 0.8),
        ampU: rng.range(0.12, 0.22),
        ampV: rng.range(0.14, 0.24),
        fU: rng.range(0.09, 0.17),
        fV: rng.range(0.08, 0.16),
        pU: rng.range(0, Gallery.TAU),
        pV: rng.range(0, Gallery.TAU),
        f1: rng.range(1.6, 2.5),
        f2: rng.range(3.9, 5.8),
        f3: rng.range(8.1, 11.4),
        p1: rng.range(0, Gallery.TAU),
        p2: rng.range(0, Gallery.TAU),
        p3: rng.range(0, Gallery.TAU),
        radiusScale: rng.range(0.4, 0.54),
        strength: rng.range(0.92, 1.16),
      });
    }

    // Drifting warm dust and candle-ember motes.
    motes = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      const m = {};
      spawnMote(m, rng, size, true);
      motes.push(m);
    }

    // Store a dedicated PRNG for respawning motes smoothly.
    setup.moteRng = rng;

    Gallery.fillBackground(ctx, size, OBSIDIAN_CAME);
  }

  // Exact Sutherland-Hodgman half-plane clipping against the perpendicular
  // bisector of seed A and neighbor B, keeping the half-plane containing A.
  function clipPolygonByBisector(poly, ax, ay, bx, by) {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const nx = ax - bx;
    const ny = ay - by;

    const out = [];
    const len = poly.length;
    if (len < 3) return out;

    let prev = poly[len - 1];
    let prevDot = (prev.x - mx) * nx + (prev.y - my) * ny;

    for (let i = 0; i < len; i++) {
      const curr = poly[i];
      const currDot = (curr.x - mx) * nx + (curr.y - my) * ny;

      if (currDot >= 0) {
        if (prevDot < 0) {
          const t = prevDot / (prevDot - currDot);
          out.push({
            x: prev.x + (curr.x - prev.x) * t,
            y: prev.y + (curr.y - prev.y) * t,
          });
        }
        out.push(curr);
      } else if (prevDot >= 0) {
        const t = prevDot / (prevDot - currDot);
        out.push({
          x: prev.x + (curr.x - prev.x) * t,
          y: prev.y + (curr.y - prev.y) * t,
        });
      }

      prev = curr;
      prevDot = currDot;
    }

    return out;
  }

  function updateSeedPositions(size, time) {
    const w = size.width;
    const h = size.height;
    const n = cells.length;

    for (let i = 0; i < n; i++) {
      const c = cells[i];
      const u =
        c.hu +
        c.ampU *
          (0.74 * Math.sin(time * c.freqU + c.phaseU) +
            0.26 * Math.cos(time * c.freq2U + c.phase2U));
      const v =
        c.hv +
        c.ampV *
          (0.74 * Math.cos(time * c.freqV + c.phaseV) +
            0.26 * Math.sin(time * c.freq2V + c.phase2V));
      c.x = Gallery.clamp(u, 0.015, 0.985) * w;
      c.y = Gallery.clamp(v, 0.015, 0.985) * h;
    }

    // Two gentle pairwise repulsion passes keep every stained-glass pane
    // gracefully proportioned and prevent degenerate slivers.
    const minDist = Math.min(w / cols, h / rows) * 0.54;
    const minDistSq = minDist * minDist;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const a = cells[i];
        for (let j = i + 1; j < n; j++) {
          const b = cells[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < minDistSq) {
            const d = Math.sqrt(dSq) || 0.001;
            const push = (minDist - d) * 0.34;
            const px = (dx / d) * push;
            const py = (dy / d) * push;
            a.x -= px;
            a.y -= py;
            b.x += px;
            b.y += py;
          }
        }
      }
    }
  }

  function computeVoronoiCells(size) {
    const pad = 28;
    const x0 = -pad;
    const y0 = -pad;
    const x1 = size.width + pad;
    const y1 = size.height + pad;
    const n = cells.length;

    for (let i = 0; i < n; i++) {
      const ci = cells[i];
      const ax = ci.x;
      const ay = ci.y;

      for (let j = 0; j < n; j++) {
        const dx = cells[j].x - ax;
        const dy = cells[j].y - ay;
        neighborOrder[j].index = j;
        neighborOrder[j].distSq = dx * dx + dy * dy;
      }
      neighborOrder.sort(function (a, b) {
        return a.distSq - b.distSq;
      });

      let poly = [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];

      let maxVertDistSq = 0;
      for (let v = 0; v < 4; v++) {
        const dx = poly[v].x - ax;
        const dy = poly[v].y - ay;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxVertDistSq) maxVertDistSq = dSq;
      }

      // Skip index 0 (seed i itself). Stop as soon as the nearest remaining
      // perpendicular bisector is guaranteed to lie beyond all vertices.
      for (let k = 1; k < n; k++) {
        const entry = neighborOrder[k];
        if (entry.distSq > 4 * maxVertDistSq + 1) break;
        const cj = cells[entry.index];
        poly = clipPolygonByBisector(poly, ax, ay, cj.x, cj.y);
        if (poly.length < 3) break;

        maxVertDistSq = 0;
        for (let v = 0; v < poly.length; v++) {
          const dx = poly[v].x - ax;
          const dy = poly[v].y - ay;
          const dSq = dx * dx + dy * dy;
          if (dSq > maxVertDistSq) maxVertDistSq = dSq;
        }
      }

      ci.poly = poly;

      // Area-weighted centroid and geometric radii for authentic lighting gradients.
      if (poly.length >= 3) {
        let area2 = 0;
        let cx = 0;
        let cy = 0;
        const len = poly.length;
        for (let v = 0; v < len; v++) {
          const p0 = poly[v];
          const p1 = poly[(v + 1) % len];
          const cross = p0.x * p1.y - p1.x * p0.y;
          area2 += cross;
          cx += (p0.x + p1.x) * cross;
          cy += (p0.y + p1.y) * cross;
        }
        if (Math.abs(area2) > 1e-3) {
          ci.cx = cx / (3 * area2);
          ci.cy = cy / (3 * area2);
        } else {
          ci.cx = ax;
          ci.cy = ay;
        }

        let maxR = 0;
        let minEdgeDist = Infinity;
        for (let v = 0; v < len; v++) {
          const p0 = poly[v];
          const p1 = poly[(v + 1) % len];
          const r = Math.hypot(p0.x - ci.cx, p0.y - ci.cy);
          if (r > maxR) maxR = r;

          const ex = p1.x - p0.x;
          const ey = p1.y - p0.y;
          const eLen = Math.hypot(ex, ey) || 1;
          const distToEdge = Math.abs((ci.cx - p0.x) * ey - (ci.cy - p0.y) * ex) / eLen;
          if (distToEdge < minEdgeDist) minEdgeDist = distToEdge;
        }
        ci.radius = Math.max(maxR, 12);
        ci.inradius = isFinite(minEdgeDist) ? Math.max(minEdgeDist, 6) : ci.radius * 0.6;
      }
    }
  }

  function updateLights(size, dt, time) {
    const short = Math.min(size.width, size.height);
    activeLights.length = 0;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const u = Gallery.clamp(c.baseU + c.ampU * Math.sin(time * c.fU + c.pU), 0.08, 0.92);
      const v = Gallery.clamp(c.baseV + c.ampV * Math.cos(time * c.fV + c.pV), 0.1, 0.9);
      const flicker =
        0.82 +
        0.1 * Math.sin(time * c.f1 + c.p1) +
        0.055 * Math.sin(time * c.f2 + c.p2) +
        0.025 * Math.sin(time * c.f3 + c.p3);

      activeLights.push({
        x: u * size.width,
        y: v * size.height,
        radius: short * c.radiusScale * (0.94 + 0.09 * flicker),
        intensity: c.strength * flicker,
      });
    }

    // Pointer acts as a softly moving handheld lantern behind the stained glass.
    if (pointer.position) {
      if (lantern.alpha < 0.01) {
        lantern.x = pointer.position.x;
        lantern.y = pointer.position.y;
      } else {
        const follow = 1 - Math.exp(-8.5 * dt);
        lantern.x += (pointer.position.x - lantern.x) * follow;
        lantern.y += (pointer.position.y - lantern.y) * follow;
      }
      lantern.alpha += (1 - lantern.alpha) * (1 - Math.exp(-5.5 * dt));
    } else {
      lantern.alpha += (0 - lantern.alpha) * (1 - Math.exp(-2.4 * dt));
    }

    if (lantern.alpha > 0.008) {
      const lanternFlicker =
        0.88 +
        0.07 * Math.sin(time * 2.4 + 1.1) +
        0.05 * Math.sin(time * 6.3 + 0.4);
      activeLights.push({
        x: lantern.x,
        y: lantern.y,
        radius: short * 0.46 * (0.96 + 0.06 * lanternFlicker),
        intensity: 1.28 * lantern.alpha * lanternFlicker,
      });
    }
  }

  function sampleIllumination(x, y) {
    let total = 0;
    let dirX = 0;
    let dirY = 0;

    for (let i = 0; i < activeLights.length; i++) {
      const light = activeLights[i];
      const dx = light.x - x;
      const dy = light.y - y;
      const dSq = dx * dx + dy * dy;
      const rSq = light.radius * light.radius;
      // Smooth Gaussian-like candle falloff so illumination wraps organically across panes.
      const falloff = Math.exp(-dSq / (0.62 * rSq));
      const contrib = light.intensity * falloff;
      total += contrib;

      const d = Math.sqrt(dSq) + 1;
      dirX += (dx / d) * contrib;
      dirY += (dy / d) * contrib;
    }

    const dirLen = Math.hypot(dirX, dirY);
    return {
      level: Gallery.clamp(total, 0, 1.45),
      dx: dirLen > 1e-4 ? dirX / dirLen : 0,
      dy: dirLen > 1e-4 ? dirY / dirLen : -1,
    };
  }

  function tracePolygon(ctx, poly) {
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();
  }

  function evaluateGlassColors(mat, light, density) {
    // Ambient glow keeps unlit stained glass richly legible in dark cathedral tones.
    const l = Gallery.clamp(light / density, 0, 1.35);
    let edgeRgb;
    let midRgb;
    let coreRgb;

    if (l < 0.45) {
      const t = l / 0.45;
      edgeRgb = Gallery.mix(mat.shadow, mat.base, t * 0.48);
      midRgb = Gallery.mix(mat.shadow, mat.base, 0.28 + t * 0.72);
      coreRgb = Gallery.mix(mat.base, mat.lit, t * 0.65);
    } else if (l < 1.0) {
      const t = (l - 0.45) / 0.55;
      edgeRgb = Gallery.mix(mat.shadow, mat.base, 0.48 + t * 0.46);
      midRgb = Gallery.mix(mat.base, mat.lit, t * 0.92);
      coreRgb = Gallery.mix(mat.lit, mat.core, 0.2 + t * 0.72);
    } else {
      const t = Gallery.clamp((l - 1.0) / 0.35, 0, 1);
      edgeRgb = Gallery.mix(mat.base, mat.lit, 0.12 + t * 0.35);
      midRgb = Gallery.mix(mat.lit, mat.core, 0.15 + t * 0.42);
      coreRgb = Gallery.mix(mat.core, [255, 232, 178], t * 0.55);
    }

    return { edge: edgeRgb, mid: midRgb, core: coreRgb };
  }

  function drawStainedGlassPane(ctx, cell, cameWidth) {
    const poly = cell.poly;
    if (!poly || poly.length < 3) return;

    const illum = sampleIllumination(cell.cx, cell.cy);
    cell.light = illum.level;
    cell.lightDx = illum.dx;
    cell.lightDy = illum.dy;

    const colors = evaluateGlassColors(cell.material, illum.level, cell.glassDensity);

    // Offset the internal transmitted-light core slightly toward the nearest candle.
    const shift = Math.min(cell.inradius * 0.42, cell.radius * 0.28) * Gallery.clamp(illum.level * 0.95, 0.08, 1);
    const gx = cell.cx + illum.dx * shift;
    const gy = cell.cy + illum.dy * shift;

    const grad = ctx.createRadialGradient(
      gx,
      gy,
      cell.inradius * 0.06,
      cell.cx,
      cell.cy,
      cell.radius * 1.06
    );
    grad.addColorStop(0, rgbStr(colors.core));
    grad.addColorStop(0.56, rgbStr(colors.mid));
    grad.addColorStop(1, rgbStr(colors.edge));

    tracePolygon(ctx, poly);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle internal mouth-blown glass refraction sheen on illuminated panes.
    if (illum.level > 0.18 && cell.inradius > 10) {
      const sheenR = cell.inradius * 0.62;
      const sx = cell.cx + (illum.dx * 0.55 + Math.cos(cell.sheenAngle) * cell.sheenBias) * cell.inradius * 0.45;
      const sy = cell.cy + (illum.dy * 0.55 + Math.sin(cell.sheenAngle) * cell.sheenBias) * cell.inradius * 0.45;
      const sheenAlpha = Gallery.clamp((illum.level - 0.16) * (cell.material.isAmber ? 0.3 : 0.2), 0, 0.28);

      const sheen = ctx.createRadialGradient(sx, sy, 0, sx, sy, sheenR);
      sheen.addColorStop(0, rgbStr(cell.material.bevel, sheenAlpha));
      sheen.addColorStop(0.55, rgbStr(colors.core, sheenAlpha * 0.35));
      sheen.addColorStop(1, rgbStr(colors.core, 0));

      ctx.fillStyle = sheen;
      ctx.fill();
    }

    // Inner bevelled glass highlights along polygon edges catching the candlelight.
    const insetFrac = Gallery.clamp((cameWidth * 1.15) / Math.max(cell.inradius, 8), 0.065, 0.22);
    const len = poly.length;

    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.85, cameWidth * 0.28);
    for (let i = 0; i < len; i++) {
      const p0 = poly[i];
      const p1 = poly[(i + 1) % len];

      const ix0 = p0.x + (cell.cx - p0.x) * insetFrac;
      const iy0 = p0.y + (cell.cy - p0.y) * insetFrac;
      const ix1 = p1.x + (cell.cx - p1.x) * insetFrac;
      const iy1 = p1.y + (cell.cy - p1.y) * insetFrac;

      // Outward normal from centroid toward this edge.
      const emx = (p0.x + p1.x) * 0.5 - cell.cx;
      const emy = (p0.y + p1.y) * 0.5 - cell.cy;
      const emLen = Math.hypot(emx, emy) || 1;
      const facing = (emx / emLen) * illum.dx + (emy / emLen) * illum.dy;

      // Edges facing toward the candle catch a luminous warm bevel rim;
      // opposite edges catch a faint internal refraction edge.
      if (facing > 0.06 && illum.level > 0.12) {
        const rimAlpha = Gallery.clamp(facing * illum.level * (cell.material.isAmber ? 0.52 : 0.38), 0, 0.48);
        ctx.strokeStyle = rgbStr(cell.material.bevel, rimAlpha);
        ctx.beginPath();
        ctx.moveTo(ix0, iy0);
        ctx.lineTo(ix1, iy1);
        ctx.stroke();
      } else if (facing < -0.35 && illum.level > 0.38) {
        const backAlpha = Gallery.clamp((-facing - 0.35) * illum.level * 0.18, 0, 0.16);
        ctx.strokeStyle = rgbStr(colors.core, backAlpha);
        ctx.beginPath();
        ctx.moveTo(ix0, iy0);
        ctx.lineTo(ix1, iy1);
        ctx.stroke();
      }
    }
  }

  function drawBacklightBlooms(ctx) {
    // Soft transmitted candlelight pooling behind the leadwork.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < activeLights.length; i++) {
      const light = activeLights[i];
      const glow = ctx.createRadialGradient(
        light.x,
        light.y,
        0,
        light.x,
        light.y,
        light.radius * 0.95
      );
      const a = Gallery.clamp(0.19 * light.intensity, 0, 0.28);
      glow.addColorStop(0, 'rgba(248, 198, 114, ' + a.toFixed(3) + ')');
      glow.addColorStop(0.35, 'rgba(224, 138, 46, ' + (a * 0.52).toFixed(3) + ')');
      glow.addColorStop(0.7, 'rgba(143, 29, 50, ' + (a * 0.22).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(10, 7, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(light.x, light.y, light.radius * 0.95, 0, Gallery.TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLeadCamesAndSolder(ctx, size, cameWidth) {
    const n = cells.length;

    // 1. Soft dark occlusion where glass tucks into the lead channel.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(10, 7, 11, 0.52)';
    ctx.lineWidth = cameWidth * 1.95;
    for (let i = 0; i < n; i++) {
      const poly = cells[i].poly;
      if (!poly || poly.length < 3) continue;
      tracePolygon(ctx, poly);
      ctx.stroke();
    }

    // 2. Crisp hand-leaded obsidian cames.
    ctx.strokeStyle = OBSIDIAN_CAME;
    ctx.lineWidth = cameWidth;
    for (let i = 0; i < n; i++) {
      const poly = cells[i].poly;
      if (!poly || poly.length < 3) continue;
      tracePolygon(ctx, poly);
      ctx.stroke();
    }

    // 3. Subtle metallic copper-graphite specular highlight along lit lead ridges.
    ctx.lineWidth = Math.max(0.65, cameWidth * 0.24);
    for (let i = 0; i < n; i++) {
      const cell = cells[i];
      const poly = cell.poly;
      if (!poly || poly.length < 3) continue;
      const glint = Gallery.clamp(0.05 + cell.light * 0.16, 0.05, 0.24);
      ctx.strokeStyle = 'rgba(196, 126, 86, ' + glint.toFixed(3) + ')';
      tracePolygon(ctx, poly);
      ctx.stroke();
    }

    // 4. Hand-soldered joints with tiny warm glints at unique Voronoi vertices.
    const seen = Object.create(null);
    const beadRadius = cameWidth * 0.72;
    const glintRadius = cameWidth * 0.28;
    const w = size.width;
    const h = size.height;

    for (let i = 0; i < n; i++) {
      const poly = cells[i].poly;
      if (!poly || poly.length < 3) continue;
      for (let v = 0; v < poly.length; v++) {
        const pt = poly[v];
        if (pt.x < -8 || pt.x > w + 8 || pt.y < -8 || pt.y > h + 8) continue;

        const key = Math.round(pt.x * 0.5) + ',' + Math.round(pt.y * 0.5);
        if (seen[key]) continue;
        seen[key] = true;

        ctx.fillStyle = OBSIDIAN_CAME;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, beadRadius, 0, Gallery.TAU);
        ctx.fill();

        const illum = sampleIllumination(pt.x, pt.y);
        if (illum.level > 0.22) {
          const ga = Gallery.clamp((illum.level - 0.18) * 0.48, 0, 0.55);
          ctx.fillStyle = 'rgba(245, 193, 108, ' + ga.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(
            pt.x + illum.dx * beadRadius * 0.28,
            pt.y + illum.dy * beadRadius * 0.28,
            glintRadius,
            0,
            Gallery.TAU
          );
          ctx.fill();
        }
      }
    }
  }

  function drawNaveAirAndMotes(ctx, size, dt, time) {
    const rng = setup.moteRng;

    // Whisper-soft smoky cathedral air halo in front of the leaded glass.
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < activeLights.length; i++) {
      const light = activeLights[i];
      const halo = ctx.createRadialGradient(
        light.x,
        light.y,
        0,
        light.x,
        light.y,
        light.radius * 0.72
      );
      const a = Gallery.clamp(0.065 * light.intensity, 0, 0.095);
      halo.addColorStop(0, 'rgba(245, 193, 108, ' + a.toFixed(3) + ')');
      halo.addColorStop(0.5, 'rgba(184, 103, 62, ' + (a * 0.35).toFixed(3) + ')');
      halo.addColorStop(1, 'rgba(10, 7, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(light.x, light.y, light.radius * 0.72, 0, Gallery.TAU);
      ctx.fill();
    }

    // Rising faint warm dust and candle-ember motes drifting across the nave.
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.age += dt;
      m.y += m.vy * dt;
      const mx = m.x + Math.sin(time * m.swayFreq + m.phase) * m.swayAmp;

      if (m.age >= m.life || m.y < -12) {
        spawnMote(m, rng, size, false);
        m.y = size.height + rng.range(4, 24);
        continue;
      }

      const env = Math.sin((Math.PI * m.age) / m.life);
      const illum = sampleIllumination(mx, m.y);
      const brightness = Gallery.clamp(0.18 + illum.level * 0.72, 0.18, 1);
      const alpha = env * brightness * 0.52;
      if (alpha < 0.015) continue;

      const glowR = m.radius * (2.8 + illum.level * 1.4);
      const g = ctx.createRadialGradient(mx, m.y, 0, mx, m.y, glowR);
      g.addColorStop(0, 'rgba(255, 224, 152, ' + (alpha * 0.95).toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(224, 138, 46, ' + (alpha * 0.42).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(224, 138, 46, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, m.y, glowR, 0, Gallery.TAU);
      ctx.fill();
    }
    ctx.restore();

    // Gentle gothic night vignette framing the leaded window in stone darkness.
    const cx = size.width * 0.5;
    const cy = size.height * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.06;
    const vignette = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
    vignette.addColorStop(0, 'rgba(10, 7, 11, 0)');
    vignette.addColorStop(0.75, 'rgba(10, 7, 11, 0.24)');
    vignette.addColorStop(1, 'rgba(10, 7, 11, 0.66)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  function draw(ctx, size, dt, time) {
    const short = Math.min(size.width, size.height);
    const cameWidth = Gallery.clamp(short * 0.0052, 2.2, 5.2);

    updateSeedPositions(size, time);
    computeVoronoiCells(size);
    updateLights(size, dt, time);

    Gallery.fillBackground(ctx, size, OBSIDIAN_CAME);

    for (let i = 0; i < cells.length; i++) {
      drawStainedGlassPane(ctx, cells[i], cameWidth);
    }

    drawBacklightBlooms(ctx);
    drawLeadCamesAndSolder(ctx, size, cameWidth);
    drawNaveAirAndMotes(ctx, size, dt, time);
  }

  Gallery.animate({
    canvas: canvas,
    cycle: 300,
    setup: setup,
    draw: draw,
  });
})();
