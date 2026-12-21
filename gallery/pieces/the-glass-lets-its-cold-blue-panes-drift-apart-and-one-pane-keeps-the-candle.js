// The Glass Lets Its Cold Blue Panes Drift Apart and One Pane Keeps the Candle: a Voronoi diagram that slowly shifts, read as frost
// on a window, in deep blues with one warm accent. A Voronoi diagram divides a surface among a set of points: every place belongs
// to the nearest point, so each point owns a cell, and the cells meet along straight edges that run exactly halfway between two
// points. Here a hundred and ten points are spread across the window and each wanders a little, so the cells slowly change shape
// and the edges slide, like cracks in ice that is never quite still. Every cell is a facet of deep blue, lighter toward one corner
// as if the light came through the window, with a paler inner facet, and the edges are drawn as frosted lines with a faint glow and
// a tiny crystal at each corner. A single warm point of light, a candle behind the glass, drifts slowly across the window, and
// whichever cell it is in fills with amber, which fades into the next cell as the candle moves on.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const SITES = 110;
  const CYCLE = 260;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let bx = null;
  let by = null;
  let ph = null; // each site's phases and speeds
  let tint = null;
  let warm = null;
  let backdrop = null;
  let lampPhase = [0, 0];
  let order = [];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    bx = new Float32Array(SITES);
    by = new Float32Array(SITES);
    ph = new Float32Array(SITES * 4);
    tint = new Float32Array(SITES);
    warm = new Float32Array(SITES);
    // Dart-throwing: sites keep a minimum distance, so the cells are even.
    const minD = Math.sqrt((w * h) / SITES) * 0.62;
    let count = 0;
    let tries = 0;
    while (count < SITES && tries < 20000) {
      tries++;
      const x = rng.range(-0.02, 1.02) * w;
      const y = rng.range(-0.02, 1.02) * h;
      let ok = true;
      for (let i = 0; i < count; i++) {
        const dx = bx[i] - x;
        const dy = by[i] - y;
        if (dx * dx + dy * dy < minD * minD) { ok = false; break; }
      }
      if (!ok) continue;
      bx[count] = x;
      by[count] = y;
      count++;
    }
    while (count < SITES) { bx[count] = rng.range(0, w); by[count] = rng.range(0, h); count++; }
    for (let i = 0; i < SITES; i++) {
      ph[i * 4] = rng.range(0, TAU);
      ph[i * 4 + 1] = rng.range(0, TAU);
      ph[i * 4 + 2] = rng.range(0.05, 0.14);
      ph[i * 4 + 3] = rng.range(0.05, 0.14);
      tint[i] = rng.next();
      warm[i] = 0;
    }
    lampPhase = [rng.range(0, TAU), rng.range(0, TAU)];
    order = new Array(SITES);
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0a1a3a');
      g.addColorStop(1, '#030914');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  // Clip a polygon (flat array of x,y pairs) to the side of the line halfway between (sx,sy) and (ox,oy) that is nearer to (sx,sy).
  function clip(poly, sx, sy, ox, oy) {
    const nx = ox - sx;
    const ny = oy - sy;
    const c = (ox * ox + oy * oy - sx * sx - sy * sy) / 2;
    const out = [];
    const n = poly.length / 2;
    for (let i = 0; i < n; i++) {
      const ax = poly[i * 2];
      const ay = poly[i * 2 + 1];
      const bxp = poly[((i + 1) % n) * 2];
      const byp = poly[((i + 1) % n) * 2 + 1];
      const da = nx * ax + ny * ay - c;
      const db = nx * bxp + ny * byp - c;
      if (da <= 0) out.push(ax, ay);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        out.push(ax + (bxp - ax) * t, ay + (byp - ay) * t);
      }
    }
    return out;
  }

  function draw(ctx, size, dt, time) {
    const sx = new Float32Array(SITES);
    const sy = new Float32Array(SITES);
    const amp = Math.sqrt((w * h) / SITES) * 0.3;
    for (let i = 0; i < SITES; i++) {
      sx[i] = bx[i] + amp * Math.sin(time * ph[i * 4 + 2] + ph[i * 4]);
      sy[i] = by[i] + amp * Math.sin(time * ph[i * 4 + 3] + ph[i * 4 + 1]);
    }
    // The candle: a slow wandering point.
    const lx = w * (0.5 + 0.34 * Math.sin(time * 0.037 + lampPhase[0]) + 0.1 * Math.sin(time * 0.091 + lampPhase[1]));
    const ly = h * (0.5 + 0.3 * Math.sin(time * 0.029 + lampPhase[1]) + 0.08 * Math.sin(time * 0.083 + lampPhase[0]));
    let lamp = 0;
    let best = 1e18;
    for (let i = 0; i < SITES; i++) {
      const d = (sx[i] - lx) * (sx[i] - lx) + (sy[i] - ly) * (sy[i] - ly);
      if (d < best) { best = d; lamp = i; }
    }
    const ease = 1 - Math.exp(-Math.min(dt, 0.1) * 0.9);
    for (let i = 0; i < SITES; i++) warm[i] += ((i === lamp ? 1 : 0) - warm[i]) * ease;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';

    const edges = new Path2D();
    const corners = new Path2D();
    const idx = new Array(SITES);
    const pad = 40;
    for (let i = 0; i < SITES; i++) {
      for (let j = 0; j < SITES; j++) idx[j] = j;
      const x0 = sx[i];
      const y0 = sy[i];
      idx.sort(function (a, b) {
        return (sx[a] - x0) * (sx[a] - x0) + (sy[a] - y0) * (sy[a] - y0) - ((sx[b] - x0) * (sx[b] - x0) + (sy[b] - y0) * (sy[b] - y0));
      });
      let poly = [-pad, -pad, w + pad, -pad, w + pad, h + pad, -pad, h + pad];
      let reach = Infinity;
      for (let q = 1; q < SITES; q++) {
        const j = idx[q];
        const dd = Math.hypot(sx[j] - x0, sy[j] - y0);
        if (dd / 2 > reach) break;
        poly = clip(poly, x0, y0, sx[j], sy[j]);
        if (poly.length < 6) break;
        reach = 0;
        for (let k = 0; k < poly.length; k += 2) reach = Math.max(reach, Math.hypot(poly[k] - x0, poly[k + 1] - y0));
      }
      if (poly.length < 6) continue;

      const n = poly.length / 2;
      const p = new Path2D();
      p.moveTo(poly[0], poly[1]);
      for (let k = 1; k < n; k++) p.lineTo(poly[k * 2], poly[k * 2 + 1]);
      p.closePath();

      // The facet: deep blue, lighter toward the upper right where the window light comes in.
      const lit = Gallery.clamp(0.5 + 0.5 * ((x0 / w) - (y0 / h)), 0, 1);
      const k = 0.35 + 0.65 * tint[i];
      const r = Math.round(10 + 22 * lit * k);
      const g = Math.round(28 + 60 * lit * k);
      const b = Math.round(66 + 90 * lit * k);
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.fill(p);

      // A paler inner facet, the polygon shrunk toward its point.
      const inner = new Path2D();
      for (let m = 0; m < n; m++) {
        const px = x0 + (poly[m * 2] - x0) * 0.62;
        const py = y0 + (poly[m * 2 + 1] - y0) * 0.62;
        if (m === 0) inner.moveTo(px, py); else inner.lineTo(px, py);
      }
      inner.closePath();
      ctx.fillStyle = 'rgba(120, 170, 235,' + (0.05 + 0.07 * lit * k).toFixed(3) + ')';
      ctx.fill(inner);

      if (warm[i] > 0.01) {
        ctx.save();
        ctx.clip(p);
        const rad = Math.max(30, reach * 1.15);
        const wg = ctx.createRadialGradient(x0, y0, 0, x0, y0, rad);
        wg.addColorStop(0, 'rgba(255, 190, 96,' + (0.95 * warm[i]).toFixed(3) + ')');
        wg.addColorStop(1, 'rgba(210, 110, 40,' + (0.45 * warm[i]).toFixed(3) + ')');
        ctx.fillStyle = wg;
        ctx.fillRect(x0 - rad, y0 - rad, rad * 2, rad * 2);
        ctx.restore();
      }

      for (let m = 0; m < n; m++) {
        const ax = poly[m * 2];
        const ay = poly[m * 2 + 1];
        const cx = poly[((m + 1) % n) * 2];
        const cy = poly[((m + 1) % n) * 2 + 1];
        edges.moveTo(ax, ay);
        edges.lineTo(cx, cy);
        if (ax > 0 && ax < w && ay > 0 && ay < h) {
          corners.moveTo(ax + 1.6 * unit, ay);
          corners.arc(ax, ay, 1.6 * unit, 0, TAU);
        }
      }
    }
    ctx.strokeStyle = 'rgba(120, 175, 255, 0.12)';
    ctx.lineWidth = 5 * unit;
    ctx.stroke(edges);
    ctx.strokeStyle = 'rgba(205, 226, 255, 0.55)';
    ctx.lineWidth = Math.max(0.8, 1.1 * unit);
    ctx.stroke(edges);
    ctx.fillStyle = 'rgba(235, 246, 255, 0.8)';
    ctx.fill(corners);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
