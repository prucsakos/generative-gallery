// Brass Astrolabes Turn Out of Phase in the Quiet Shop: layered horological moire
// patterns formed by concentric engraved brass rings, radial azimuth spokes, and
// counter-rotating parallel reticles drifting slowly out of phase under a warm
// workbench lamp. Static backdrop rulings and the graduated outer bezel are
// pre-baked at device pixel resolution on resize, while moving plates are drawn
// as batched vector strokes so every hairline stays razor sharp at any angle.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4729;

  // Antique horological palette: obsidian ground, antique brass, lamp gold,
  // burnished bronze, and hairline ivory precision rulings.
  const GROUND_CENTER = '#131116';
  const GROUND_MID = '#0c0b10';
  const GROUND_EDGE = '#08080c';
  const BRASS = [212, 173, 99];    // #d4ad63
  const GOLD = [242, 216, 155];    // #f2d89b
  const BRONZE = [138, 101, 52];   // #8a6534
  const IVORY = [236, 229, 214];   // #ece5d6

  const canvas = document.querySelector('.piece-canvas');
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  const pointer = Gallery.trackCanvasPointer(canvas, true);

  // Seeded orbital phases and starting angles so every seed composes a unique
  // interference choreography while remaining deterministic.
  const phase = {
    lineBase: rng.range(0, Math.PI),
    lineBreath: rng.range(0, TAU),
    materX: rng.range(0, TAU),
    materY: rng.range(0, TAU),
    tympanX: rng.range(0, TAU),
    tympanY: rng.range(0, TAU),
    spokes: rng.range(0, TAU),
    epicycle: rng.range(0, TAU),
    rete: rng.range(0, TAU),
    alidade: rng.range(0, TAU),
  };

  // Seeded faint star-chart field in the obsidian margins outside the bezel.
  const marginStars = [];
  for (let i = 0; i < 34; i++) {
    marginStars.push({
      angle: rng.range(0, TAU),
      dist: rng.range(1.14, 1.95),
      size: rng.range(0.6, 1.45),
      alpha: rng.range(0.14, 0.38),
      warm: rng.next() < 0.45,
    });
  }

  // Seeded star pointers anchored along the rotating ecliptic rete ring.
  const reteStars = [];
  const RETE_STAR_COUNT = 7;
  for (let i = 0; i < RETE_STAR_COUNT; i++) {
    const baseAngle = (i / RETE_STAR_COUNT) * TAU + rng.range(-0.18, 0.18);
    reteStars.push({
      angle: baseAngle,
      inward: rng.next() < 0.55,
      reach: rng.range(0.085, 0.165),
      curve: rng.range(-0.14, 0.14),
    });
  }

  // Layout state rebuilt on setup / resize.
  let layout = {
    width: 1,
    height: 1,
    cx: 0.5,
    cy: 0.5,
    short: 1,
    diag: 1,
    R: 1,
    ringStep: 7,
    lineStep: 8,
    spokeCount: 180,
    isSmall: false,
  };

  let backdropCanvas = null;
  let bezelCanvas = null;
  let vignetteGrad = null;
  let sheenGrad = null;

  // Smoothed oiled-brass pointer offset for the eccentric tympan plate.
  const smoothOffset = { x: 0, y: 0 };

  function rgba(rgb, alpha) {
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + alpha + ')';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function makeOffscreen(width, height, dpr) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(width * dpr));
    off.height = Math.max(1, Math.round(height * dpr));
    const octx = off.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: off, ctx: octx };
  }

  // Pre-bake the obsidian workbench ground, warm bench-lamp pool, and faint
  // antique star-chart markings that sit beneath the turning brass plates.
  function buildBackdrop(dpr) {
    const w = layout.width;
    const h = layout.height;
    const cx = layout.cx;
    const cy = layout.cy;
    const short = layout.short;
    const diag = layout.diag;
    const R = layout.R;

    const surface = makeOffscreen(w, h, dpr);
    const c = surface.ctx;

    // Deep charcoal-obsidian ground.
    const baseGrad = c.createRadialGradient(cx, cy, 0, cx, cy, diag * 0.58);
    baseGrad.addColorStop(0, GROUND_CENTER);
    baseGrad.addColorStop(0.52, GROUND_MID);
    baseGrad.addColorStop(1, GROUND_EDGE);
    c.fillStyle = baseGrad;
    c.fillRect(0, 0, w, h);

    // Warm overhead clockmaker's lamp pool from upper-left.
    const lampX = cx - short * 0.18;
    const lampY = cy - short * 0.2;
    const lampGrad = c.createRadialGradient(lampX, lampY, 0, lampX, lampY, short * 0.88);
    lampGrad.addColorStop(0, rgba(GOLD, 0.09));
    lampGrad.addColorStop(0.38, rgba(BRASS, 0.048));
    lampGrad.addColorStop(0.72, rgba(BRONZE, 0.018));
    lampGrad.addColorStop(1, 'rgba(8, 8, 12, 0)');
    c.fillStyle = lampGrad;
    c.fillRect(0, 0, w, h);

    // Subtle warm center glow behind the astrolabe chamber.
    const centerGlow = c.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 1.15);
    centerGlow.addColorStop(0, rgba(GOLD, 0.065));
    centerGlow.addColorStop(0.65, rgba(BRONZE, 0.025));
    centerGlow.addColorStop(1, 'rgba(8, 8, 12, 0)');
    c.fillStyle = centerGlow;
    c.fillRect(0, 0, w, h);

    // Faint antique star-chart reference circles and cardinal workbench rulings.
    c.lineWidth = 0.7;
    c.strokeStyle = rgba(BRONZE, 0.13);
    c.beginPath();
    c.arc(cx, cy, R * 1.24, 0, TAU);
    c.moveTo(cx + R * 1.48, cy);
    c.arc(cx, cy, R * 1.48, 0, TAU);
    // Cardinal meridian & horizon hairlines extending outward from the bezel.
    const gap = R * 1.09;
    c.moveTo(0, cy);
    c.lineTo(cx - gap, cy);
    c.moveTo(cx + gap, cy);
    c.lineTo(w, cy);
    c.moveTo(cx, 0);
    c.lineTo(cx, cy - R * 1.18);
    c.moveTo(cx, cy + gap);
    c.lineTo(cx, h);
    c.stroke();

    // Diagonal 45-degree rhumb hairlines in the far margins.
    c.strokeStyle = rgba(BRONZE, 0.075);
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = Math.PI * 0.25 + k * (Math.PI * 0.5);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      c.moveTo(cx + ca * R * 1.12, cy + sa * R * 1.12);
      c.lineTo(cx + ca * diag * 0.65, cy + sa * diag * 0.65);
    }
    c.stroke();

    // Faint constellation chords between neighboring margin stars.
    const pts = [];
    for (let i = 0; i < marginStars.length; i++) {
      const s = marginStars[i];
      const sx = cx + Math.cos(s.angle) * R * s.dist;
      const sy = cy + Math.sin(s.angle) * R * s.dist;
      pts.push({ x: sx, y: sy, s: s });
    }
    const maxChord = R * 0.42;
    c.lineWidth = 0.55;
    c.strokeStyle = rgba(BRASS, 0.07);
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (d < maxChord && d > R * 0.14) {
          c.moveTo(pts[i].x, pts[i].y);
          c.lineTo(pts[j].x, pts[j].y);
        }
      }
    }
    c.stroke();

    // Subtle ivory and warm-gold pinprick stars in the margins.
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.x < -4 || p.x > w + 4 || p.y < -4 || p.y > h + 4) continue;
      c.fillStyle = rgba(p.s.warm ? GOLD : IVORY, p.s.alpha);
      c.beginPath();
      c.arc(p.x, p.y, p.s.size, 0, TAU);
      c.fill();
    }

    backdropCanvas = surface.canvas;
  }

  // Pre-bake the static graduated outer brass bezel (limb) and top suspension
  // throne (kursi), using directional metallic brass gradients for museum finish.
  function buildBezel(dpr) {
    const w = layout.width;
    const h = layout.height;
    const cx = layout.cx;
    const cy = layout.cy;
    const R = layout.R;
    const innerR = R * 0.99;
    const outerR = R * 1.072;

    const surface = makeOffscreen(w, h, dpr);
    const c = surface.ctx;

    // Directional metallic brass gradient simulating the upper-left bench lamp.
    const brassMetal = c.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
    brassMetal.addColorStop(0, rgba(GOLD, 0.92));
    brassMetal.addColorStop(0.32, rgba(BRASS, 0.85));
    brassMetal.addColorStop(0.7, rgba(BRONZE, 0.8));
    brassMetal.addColorStop(1, rgba(BRASS, 0.68));

    // Recessed dark obsidian track under the graduated limb so every degree tick
    // reads crisply above the background parallel reticles.
    c.beginPath();
    c.arc(cx, cy, outerR, 0, TAU, false);
    c.moveTo(cx + innerR, cy);
    c.arc(cx, cy, innerR, 0, TAU, true);
    c.fillStyle = 'rgba(8, 8, 12, 0.68)';
    c.fill();

    // Subtle warm bevel sheen on the limb band.
    const limbGlow = c.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
    limbGlow.addColorStop(0, rgba(GOLD, 0.14));
    limbGlow.addColorStop(0.5, rgba(BRASS, 0.04));
    limbGlow.addColorStop(1, rgba(BRONZE, 0.08));
    c.fillStyle = limbGlow;
    c.fill();

    // Primary inner, mid, and outer turned bezel rings.
    c.lineWidth = layout.isSmall ? 1.0 : 1.35;
    c.strokeStyle = brassMetal;
    c.beginPath();
    c.arc(cx, cy, outerR, 0, TAU);
    c.stroke();

    c.lineWidth = layout.isSmall ? 0.9 : 1.15;
    c.beginPath();
    c.arc(cx, cy, innerR, 0, TAU);
    c.stroke();

    // Delicate inner hairline track inside the limb.
    c.lineWidth = 0.65;
    c.strokeStyle = rgba(IVORY, 0.3);
    c.beginPath();
    c.arc(cx, cy, R * 1.015, 0, TAU);
    c.stroke();

    // Precision degree graduations (360 ticks on full view, 120 on compact preview).
    const degStep = layout.isSmall ? 3 : 1;
    const minorTicks = [];
    const midTicks = [];
    const majorTicks = [];
    const cardinalTicks = [];

    for (let deg = 0; deg < 360; deg += degStep) {
      const a = (deg * Math.PI) / 180 - Math.PI / 2;
      if (deg % 30 === 0) {
        cardinalTicks.push(a);
      } else if (deg % 15 === 0) {
        majorTicks.push(a);
      } else if (deg % 5 === 0) {
        midTicks.push(a);
      } else {
        minorTicks.push(a);
      }
    }

    // Batch draw each graduation tier.
    function strokeTickSet(angles, r0, r1, width, style) {
      if (angles.length === 0) return;
      c.lineWidth = width;
      c.strokeStyle = style;
      c.beginPath();
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        c.moveTo(cx + ca * r0, cy + sa * r0);
        c.lineTo(cx + ca * r1, cy + sa * r1);
      }
      c.stroke();
    }

    strokeTickSet(minorTicks, R * 1.015, R * 1.036, 0.6, rgba(BRONZE, 0.58));
    strokeTickSet(midTicks, R * 1.008, R * 1.050, 0.75, rgba(BRASS, 0.78));
    strokeTickSet(majorTicks, R * 0.996, R * 1.064, 0.95, rgba(GOLD, 0.88));
    strokeTickSet(cardinalTicks, R * 0.992, R * 1.084, 1.15, rgba(IVORY, 0.86));

    // Tiny engraved diamond pips at every 30-degree zodiacal division.
    const pipR = R * 1.096;
    const pipSize = clamp(R * 0.0085, 1.3, 2.8);
    c.fillStyle = rgba(IVORY, 0.75);
    c.beginPath();
    for (let i = 0; i < cardinalTicks.length; i++) {
      // Skip 12 o'clock where the suspension throne sits.
      if (i === 0) continue;
      const a = cardinalTicks[i];
      const px = cx + Math.cos(a) * pipR;
      const py = cy + Math.sin(a) * pipR;
      c.moveTo(px, py - pipSize);
      c.lineTo(px + pipSize, py);
      c.lineTo(px, py + pipSize);
      c.lineTo(px - pipSize, py);
      c.closePath();
    }
    c.fill();

    // Subtle astrolabe throne (kursi) & suspension ring at 12 o'clock.
    const throneBaseY = cy - outerR;
    const throneW = R * 0.16;
    const throneH = R * 0.072;
    c.fillStyle = 'rgba(12, 11, 16, 0.86)';
    c.strokeStyle = brassMetal;
    c.lineWidth = layout.isSmall ? 0.9 : 1.15;
    c.beginPath();
    c.moveTo(cx - throneW, throneBaseY + R * 0.015);
    c.quadraticCurveTo(cx - throneW * 0.45, throneBaseY - throneH * 0.2, cx - throneW * 0.24, throneBaseY - throneH);
    c.lineTo(cx + throneW * 0.24, throneBaseY - throneH);
    c.quadraticCurveTo(cx + throneW * 0.45, throneBaseY - throneH * 0.2, cx + throneW, throneBaseY + R * 0.015);
    c.closePath();
    c.fill();
    c.stroke();

    // Suspension shackle ring & brass rivet pin.
    const ringY = throneBaseY - throneH * 0.96;
    const ringR = R * 0.042;
    c.beginPath();
    c.arc(cx, ringY, ringR, 0, TAU);
    c.stroke();

    c.lineWidth = 0.65;
    c.strokeStyle = rgba(IVORY, 0.55);
    c.beginPath();
    c.arc(cx, ringY, ringR * 0.62, 0, TAU);
    c.stroke();

    c.fillStyle = rgba(GOLD, 0.9);
    c.beginPath();
    c.arc(cx, throneBaseY - throneH * 0.42, clamp(R * 0.008, 1.2, 2.4), 0, TAU);
    c.fill();

    bezelCanvas = surface.canvas;
  }

  function setup(ctx, size) {
    if (size.width <= 0 || size.height <= 0) return;

    const short = Math.min(size.width, size.height);
    const diag = Math.hypot(size.width, size.height);
    const R = short * 0.402;
    const isSmall = short < 380;

    layout = {
      width: size.width,
      height: size.height,
      cx: size.width / 2,
      cy: size.height / 2,
      short: short,
      diag: diag,
      R: R,
      // Calibrated pitch so both full-screen and small ?preview cards render
      // unmistakable, aliasing-free moire blooms.
      ringStep: clamp(short * 0.0102, 4.6, 9.0),
      lineStep: clamp(short * 0.0118, 5.6, 10.6),
      spokeCount: short < 360 ? 120 : (short < 680 ? 180 : 240),
      isSmall: isSmall,
    };

    // Cache static frame-wide gradients for zero per-frame allocation.
    vignetteGrad = ctx.createRadialGradient(layout.cx, layout.cy, R * 0.82, layout.cx, layout.cy, diag * 0.56);
    vignetteGrad.addColorStop(0, 'rgba(8, 8, 12, 0)');
    vignetteGrad.addColorStop(0.65, 'rgba(8, 8, 12, 0.28)');
    vignetteGrad.addColorStop(1, 'rgba(8, 8, 12, 0.72)');

    sheenGrad = ctx.createRadialGradient(
      layout.cx - R * 0.32,
      layout.cy - R * 0.32,
      R * 0.04,
      layout.cx,
      layout.cy,
      R * 1.08
    );
    sheenGrad.addColorStop(0, rgba(GOLD, 0.068));
    sheenGrad.addColorStop(0.55, rgba(BRASS, 0.02));
    sheenGrad.addColorStop(1, 'rgba(8, 8, 12, 0)');

    const dpr = size.width > 0 ? canvas.width / size.width : Math.min(window.devicePixelRatio || 1, 2);
    buildBackdrop(dpr);
    buildBezel(dpr);
  }

  // Batched parallel hairline grating covering the full canvas at a given angle.
  function drawParallelReticle(ctx, angle, step, offsetPerp, lineWidth, strokeStyle) {
    const halfSpan = layout.diag * 0.55;
    const count = Math.ceil(halfSpan / step);
    const wrappedOffset = ((offsetPerp % step) + step) % step;

    ctx.save();
    ctx.translate(layout.cx, layout.cy);
    ctx.rotate(angle);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = strokeStyle;
    ctx.beginPath();
    for (let i = -count; i <= count; i++) {
      const y = i * step + wrappedOffset;
      ctx.moveTo(-halfSpan, y);
      ctx.lineTo(halfSpan, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Batched concentric engraved ring plate split into minor & major (every Nth)
  // rulings for authentic brushed-brass depth.
  function drawConcentricPlate(ctx, px, py, minR, maxR, step, majorEvery, minorStyle, majorStyle, minorWidth, majorWidth) {
    const total = Math.floor(maxR / step);

    // Minor rulings.
    ctx.lineWidth = minorWidth;
    ctx.strokeStyle = minorStyle;
    ctx.beginPath();
    for (let i = 1; i <= total; i++) {
      if (i % majorEvery === 0) continue;
      const r = i * step;
      if (r < minR) continue;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, TAU);
    }
    ctx.stroke();

    // Major engraved rulings.
    ctx.lineWidth = majorWidth;
    ctx.strokeStyle = majorStyle;
    ctx.beginPath();
    for (let i = majorEvery; i <= total; i += majorEvery) {
      const r = i * step;
      if (r < minR) continue;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, TAU);
    }
    ctx.stroke();
  }

  // Batched radial azimuth spoke plate fanning out from a counter-drifting pivot.
  function drawRadialSpokePlate(ctx, px, py, innerR, outerR, count, angleOffset, majorEvery, minorStyle, majorStyle, minorWidth, majorWidth) {
    ctx.lineWidth = minorWidth;
    ctx.strokeStyle = minorStyle;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      if (i % majorEvery === 0) continue;
      const a = angleOffset + (i / count) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.moveTo(px + ca * innerR, py + sa * innerR);
      ctx.lineTo(px + ca * outerR, py + sa * outerR);
    }
    ctx.stroke();

    ctx.lineWidth = majorWidth;
    ctx.strokeStyle = majorStyle;
    ctx.beginPath();
    for (let i = 0; i < count; i += majorEvery) {
      const a = angleOffset + (i / count) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.moveTo(px + ca * innerR, py + sa * innerR);
      ctx.lineTo(px + ca * outerR, py + sa * outerR);
    }
    ctx.stroke();
  }

  // Orbiting smaller epicycle brass reticle disc that glides across the main
  // plates, creating localized optical interference blooms.
  function drawEpicyclePlate(ctx, ex, ey, rEpi, spinAngle) {
    const epiStep = Math.max(4.0, layout.ringStep * 0.86);

    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, rEpi, 0, TAU);
    ctx.clip();

    // Fine concentric rings inside the sub-dial (additive moire overlap).
    ctx.globalCompositeOperation = 'lighter';
    drawConcentricPlate(
      ctx,
      ex,
      ey,
      rEpi * 0.08,
      rEpi,
      epiStep,
      4,
      rgba(GOLD, 0.24),
      rgba(IVORY, 0.34),
      0.72,
      0.86
    );

    // Subtle 12-spoke star reticle turning inside the epicycle.
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = rgba(BRASS, 0.24);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = spinAngle + (i / 12) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.moveTo(ex + ca * rEpi * 0.14, ey + sa * rEpi * 0.14);
      ctx.lineTo(ex + ca * rEpi, ey + sa * rEpi);
    }
    ctx.stroke();
    ctx.restore();

    // Crisp engraved double rim and tiny degree ticks around the epicycle.
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 0.95;
    ctx.strokeStyle = rgba(BRASS, 0.72);
    ctx.beginPath();
    ctx.arc(ex, ey, rEpi, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = 0.6;
    ctx.strokeStyle = rgba(IVORY, 0.44);
    ctx.beginPath();
    ctx.arc(ex, ey, rEpi * 0.955, 0, TAU);
    for (let i = 0; i < 36; i++) {
      const a = spinAngle + (i / 36) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const r0 = i % 3 === 0 ? rEpi * 0.915 : rEpi * 0.955;
      ctx.moveTo(ex + ca * r0, ey + sa * r0);
      ctx.lineTo(ex + ca * rEpi, ey + sa * rEpi);
    }
    ctx.stroke();

    // Delicate pivot jewel at the epicycle's axle.
    const pinR = clamp(layout.R * 0.015, 2.0, 4.2);
    ctx.fillStyle = '#110f14';
    ctx.strokeStyle = rgba(GOLD, 0.85);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(ex, ey, pinR, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = rgba(IVORY, 0.9);
    ctx.beginPath();
    ctx.arc(ex - pinR * 0.22, ey - pinR * 0.22, pinR * 0.34, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Classic eccentric astrolabe ecliptic ring (the rete) with 12 zodiacal ticks
  // and 7 delicate star pointers carrying ivory-gold star glints.
  function drawEclipticRete(ctx, angle) {
    const cx = layout.cx;
    const cy = layout.cy;
    const R = layout.R;
    const offset = R * 0.205;
    const rx = cx + Math.cos(angle) * offset;
    const ry = cy + Math.sin(angle) * offset;
    const outerEcl = R * 0.565;
    const innerEcl = R * 0.525;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // Subtle dark backing along the slender ecliptic band so it floats above the moire.
    ctx.beginPath();
    ctx.arc(rx, ry, outerEcl, 0, TAU, false);
    ctx.moveTo(rx + innerEcl, ry);
    ctx.arc(rx, ry, innerEcl, 0, TAU, true);
    ctx.fillStyle = 'rgba(11, 10, 14, 0.42)';
    ctx.fill();

    // Engraved double brass rims.
    ctx.lineWidth = layout.isSmall ? 0.85 : 1.05;
    ctx.strokeStyle = rgba(GOLD, 0.68);
    ctx.beginPath();
    ctx.arc(rx, ry, outerEcl, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = 0.7;
    ctx.strokeStyle = rgba(BRASS, 0.55);
    ctx.beginPath();
    ctx.arc(rx, ry, innerEcl, 0, TAU);
    ctx.stroke();

    // 12 zodiacal division rulings across the ecliptic band.
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = rgba(IVORY, 0.58);
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = angle + (i / 12) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.moveTo(rx + ca * innerEcl, ry + sa * innerEcl);
      ctx.lineTo(rx + ca * outerEcl, ry + sa * outerEcl);
    }
    ctx.stroke();

    // Delicate tapered star pointers anchored to the ecliptic ring.
    const tipR = clamp(R * 0.007, 1.0, 2.2);
    for (let i = 0; i < reteStars.length; i++) {
      const st = reteStars[i];
      const a = angle + st.angle;
      const baseR = st.inward ? innerEcl : outerEcl;
      const dir = st.inward ? -1 : 1;
      const len = R * st.reach;
      const tipAngle = a + st.curve;
      const tipDist = baseR + dir * len;

      const x0 = rx + Math.cos(a - 0.032) * baseR;
      const y0 = ry + Math.sin(a - 0.032) * baseR;
      const x1 = rx + Math.cos(a + 0.032) * baseR;
      const y1 = ry + Math.sin(a + 0.032) * baseR;
      const tx = rx + Math.cos(tipAngle) * tipDist;
      const ty = ry + Math.sin(tipAngle) * tipDist;
      const midR = baseR + dir * len * 0.52;
      const mx0 = rx + Math.cos(a + st.curve * 0.4 - 0.015) * midR;
      const my0 = ry + Math.sin(a + st.curve * 0.4 - 0.015) * midR;
      const mx1 = rx + Math.cos(a + st.curve * 0.4 + 0.015) * midR;
      const my1 = ry + Math.sin(a + st.curve * 0.4 + 0.015) * midR;

      // Keep outer pointers comfortably inside the bezel.
      if (Math.hypot(tx - cx, ty - cy) > R * 0.96) continue;

      ctx.fillStyle = rgba(BRASS, 0.54);
      ctx.strokeStyle = rgba(GOLD, 0.74);
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(mx0, my0, tx, ty);
      ctx.quadraticCurveTo(mx1, my1, x1, y1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny ivory star glint at each pointer tip.
      ctx.fillStyle = rgba(IVORY, 0.9);
      ctx.beginPath();
      ctx.arc(tx, ty, tipR, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  // Slender counterweighted sighting rule (alidade) and central turned-brass
  // pivot jewel catching the warm bench lamp.
  function drawAlidadeAndPivot(ctx, angle, time) {
    const cx = layout.cx;
    const cy = layout.cy;
    const R = layout.R;
    const armLen = R * 0.992;
    const waistW = clamp(R * 0.022, 2.2, 6.2);
    const hubR = clamp(R * 0.044, 4.2, 12.5);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Tapered double-ended sighting rule body.
    ctx.fillStyle = 'rgba(13, 11, 16, 0.72)';
    ctx.strokeStyle = rgba(GOLD, 0.78);
    ctx.lineWidth = layout.isSmall ? 0.85 : 1.05;
    ctx.beginPath();
    ctx.moveTo(-armLen, 0);
    ctx.lineTo(-armLen * 0.84, -waistW * 0.55);
    ctx.lineTo(-hubR * 1.35, -waistW);
    ctx.lineTo(hubR * 1.35, -waistW);
    ctx.lineTo(armLen * 0.84, -waistW * 0.55);
    ctx.lineTo(armLen, 0);
    ctx.lineTo(armLen * 0.84, waistW * 0.55);
    ctx.lineTo(hubR * 1.35, waistW);
    ctx.lineTo(-hubR * 1.35, waistW);
    ctx.lineTo(-armLen * 0.84, waistW * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Precision hairline ivory sighting fissure running down the spine.
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = rgba(IVORY, 0.76);
    ctx.beginPath();
    ctx.moveTo(-armLen * 0.96, 0);
    ctx.lineTo(-hubR * 1.25, 0);
    ctx.moveTo(hubR * 1.25, 0);
    ctx.lineTo(armLen * 0.96, 0);
    ctx.stroke();

    // Small engraved sighting vanes / index notches near each end.
    const vaneX = armLen * 0.74;
    const vaneH = waistW * 1.25;
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = rgba(BRASS, 0.85);
    ctx.beginPath();
    ctx.moveTo(-vaneX, -vaneH);
    ctx.lineTo(-vaneX, vaneH);
    ctx.moveTo(vaneX, -vaneH);
    ctx.lineTo(vaneX, vaneH);
    ctx.stroke();

    ctx.restore();

    // Turned-brass central axle collar and pivot jewel.
    ctx.save();
    const hubGrad = ctx.createRadialGradient(
      cx - hubR * 0.35,
      cy - hubR * 0.35,
      hubR * 0.1,
      cx,
      cy,
      hubR
    );
    hubGrad.addColorStop(0, rgba(GOLD, 0.95));
    hubGrad.addColorStop(0.55, rgba(BRASS, 0.92));
    hubGrad.addColorStop(1, rgba(BRONZE, 0.95));

    ctx.fillStyle = '#0e0d12';
    ctx.strokeStyle = hubGrad;
    ctx.lineWidth = layout.isSmall ? 1.4 : 2.1;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Inner gold bezel ring.
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = rgba(IVORY, 0.65);
    ctx.beginPath();
    ctx.arc(cx, cy, hubR * 0.62, 0, TAU);
    ctx.stroke();

    // Warm jewel core with subtle breathing lamp glint.
    const glintPulse = 0.72 + 0.28 * Math.sin(time * 0.85);
    const coreR = hubR * 0.36;
    const coreGrad = ctx.createRadialGradient(
      cx - coreR * 0.3,
      cy - coreR * 0.3,
      0,
      cx,
      cy,
      coreR
    );
    coreGrad.addColorStop(0, rgba(IVORY, 0.96 * glintPulse));
    coreGrad.addColorStop(0.45, rgba(GOLD, 0.9));
    coreGrad.addColorStop(1, rgba(BRONZE, 0.85));
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, TAU);
    ctx.fill();

    // Delicate additive jewel sparkle.
    ctx.globalCompositeOperation = 'lighter';
    const haloGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, hubR * 1.4);
    haloGrad.addColorStop(0, rgba(GOLD, 0.24 * glintPulse));
    haloGrad.addColorStop(1, 'rgba(242, 216, 155, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, hubR * 1.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    if (!backdropCanvas || !bezelCanvas) return;

    const cx = layout.cx;
    const cy = layout.cy;
    const R = layout.R;

    // Smoothly ease pointer-driven eccentricity of the upper reticle plate
    // with weighted damping so it feels like turning oiled antique brass.
    let targetX = 0;
    let targetY = 0;
    if (pointer.position) {
      const dx = pointer.position.x - cx;
      const dy = pointer.position.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001) {
        const maxShift = R * 0.26;
        const mag = maxShift * Math.tanh(dist / (R * 1.15));
        targetX = (dx / dist) * mag;
        targetY = (dy / dist) * mag;
      }
    }
    const ease = 1 - Math.exp(-2.8 * Math.min(dt || 0.016, 0.1));
    smoothOffset.x += (targetX - smoothOffset.x) * ease;
    smoothOffset.y += (targetY - smoothOffset.y) * ease;

    // 1. Pre-baked obsidian workbench ground, warm lamp pool & star chart.
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdropCanvas, 0, 0, size.width, size.height);

    // 2. Full-field twin counter-rotating parallel engraved reticle plates.
    // The crossing angle breathes gently within the sweet spot (~1.4 to 6.4 deg)
    // so broad, luminous moire bands sweep continuously across the bench.
    ctx.globalCompositeOperation = 'lighter';
    const baseLineAngle = phase.lineBase + time * 0.0075;
    const crossAngle = 0.068 + 0.044 * Math.sin(time * 0.072 + phase.lineBreath);
    const driftPerp = time * 1.4 + (smoothOffset.x * 0.18 - smoothOffset.y * 0.14);

    drawParallelReticle(
      ctx,
      baseLineAngle - crossAngle * 0.5,
      layout.lineStep,
      0,
      0.74,
      rgba(BRONZE, 0.21)
    );
    drawParallelReticle(
      ctx,
      baseLineAngle + crossAngle * 0.5,
      layout.lineStep * 1.032,
      driftPerp,
      0.7,
      rgba(BRASS, 0.18)
    );

    // Soft obsidian corner vignette to keep the bench edges velvety dark
    // while letting the lamp-lit moire bloom around the central astrolabe.
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vignetteGrad;
    ctx.fillRect(0, 0, size.width, size.height);

    // 3. Faint outer concentric altitude echoes spilling softly past the bezel.
    ctx.globalCompositeOperation = 'lighter';
    drawConcentricPlate(
      ctx,
      cx,
      cy,
      R * 1.08,
      R * 1.38,
      layout.ringStep * 1.75,
      4,
      rgba(BRONZE, 0.09),
      rgba(BRASS, 0.12),
      0.65,
      0.75
    );

    // 4. The Main Astrolabe Moire Chamber (clipped neatly inside the brass bezel).
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.99, 0, TAU);
    ctx.clip();

    // Subtle darkened obsidian recess inside the astrolabe chamber for luminous contrast.
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(9, 8, 13, 0.34)';
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    ctx.globalCompositeOperation = 'lighter';

    // Plate I — The Mater: brushed antique brass concentric rings with slow micro-orbit.
    const materX = cx + Math.cos(time * 0.062 + phase.materX) * R * 0.026;
    const materY = cy + Math.sin(time * 0.049 + phase.materY) * R * 0.026;
    drawConcentricPlate(
      ctx,
      materX,
      materY,
      layout.ringStep * 1.4,
      R * 1.32,
      layout.ringStep,
      5,
      rgba(BRASS, 0.25),
      rgba(GOLD, 0.35),
      0.78,
      0.92
    );

    // Plate II — The Tympan: Vernier-detuned concentric rings orbiting in a smooth
    // Lissajous micro-eccentricity plus the pointer's weighted offset.
    const tympanAutoX =
      R * (0.145 * Math.cos(time * 0.125 + phase.tympanX) + 0.052 * Math.sin(time * 0.048 + phase.tympanY));
    const tympanAutoY =
      R * (0.135 * Math.sin(time * 0.102 + phase.tympanY) + 0.048 * Math.cos(time * 0.061 + phase.tympanX));
    const tympanX = cx + tympanAutoX + smoothOffset.x;
    const tympanY = cy + tympanAutoY + smoothOffset.y;

    drawConcentricPlate(
      ctx,
      tympanX,
      tympanY,
      layout.ringStep * 1.4,
      R * 1.46,
      layout.ringStep * 1.044,
      5,
      rgba(GOLD, 0.23),
      rgba(IVORY, 0.31),
      0.76,
      0.86
    );

    // Plate III — Precision Radial Degree-Spokes counter-rotating from an opposing pivot.
    const spokeX = cx - (tympanX - cx) * 0.42;
    const spokeY = cy - (tympanY - cy) * 0.42;
    const spokeAngle = phase.spokes - time * 0.019;
    drawRadialSpokePlate(
      ctx,
      spokeX,
      spokeY,
      R * 0.115,
      R * 1.5,
      layout.spokeCount,
      spokeAngle,
      12,
      rgba(BRASS, 0.17),
      rgba(IVORY, 0.24),
      0.68,
      0.84
    );

    // Plate IV — Orbiting Epicycle Sub-Astrolabe Disc gliding along the inner track.
    const epiOrbitAngle = phase.epicycle + time * 0.052;
    const epiOrbitR = R * 0.36;
    const epiX = cx + Math.cos(epiOrbitAngle) * epiOrbitR - smoothOffset.x * 0.18;
    const epiY = cy + Math.sin(epiOrbitAngle) * epiOrbitR - smoothOffset.y * 0.18;
    drawEpicyclePlate(ctx, epiX, epiY, R * 0.31, -time * 0.085 + phase.epicycle);

    // Warm directional lamp sheen across the brushed brass plates.
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    ctx.restore();

    // 5. Rotating eccentric ecliptic ring (rete) & star pointers.
    drawEclipticRete(ctx, phase.rete + time * 0.027);

    // 6. Pre-baked static graduated outer brass bezel & suspension throne.
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bezelCanvas, 0, 0, size.width, size.height);

    // 7. Slowly turning counterweighted alidade & central pivot jewel.
    const alidadeAngle = phase.alidade - time * 0.014 + (smoothOffset.x - smoothOffset.y) * 0.0008;
    drawAlidadeAndPivot(ctx, alidadeAngle, time);
  }

  Gallery.animate({
    canvas: canvas,
    cycle: 300,
    setup: setup,
    draw: draw,
  });
})();
