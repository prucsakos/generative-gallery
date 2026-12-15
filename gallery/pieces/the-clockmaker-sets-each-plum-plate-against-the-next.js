// The Clockmaker Sets Each Plum Plate Against the Next: a Voronoi diagram that slowly
// shifts, drawn as the plates of a clock movement. Every seed owns one plate, cut exactly
// (each cell is clipped by the bisector with every near neighbour), in burgundy and plum
// with a brushed grain, joined by seams of burnished copper with a rivet at each corner.
// Each seed turns in a small circle, neighbours in opposite directions like meshed
// wheels, and the whole movement advances with a faint tick once a second. Some seeds
// carry a ringed pin that turns as it goes. Every frame is a pure function of `time`.
(function () {
  'use strict';

  const DEFAULT_SEED = 4409;
  const TAU = Math.PI * 2;
  const PLATES = [
    [90, 20, 36], // burgundy
    [107, 26, 46],
    [74, 22, 48], // plum
    [91, 33, 70],
    [63, 21, 48],
    [114, 32, 54],
    [77, 18, 38],
  ];
  const SEAM_DARK = '#220a10';
  const RIVET = '#e2a06a';
  const AREA_PER_PLATE = 36000; // square pixels per plate, so the count follows the window
  const ORBIT = 0.27; // orbit radius, as a fraction of the spacing between seeds
  const SPEED = 0.034; // radians a seed turns per second
  const TICK_SHARE = 0.55; // how much of the turning happens in the once-a-second tick

  // Add ?seed=<number> to the URL for a different movement.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let sites = [];
  let unit = 1;
  let spacing = 100;
  let seamGradient = null;
  let vignette = null;
  let sheen = null;
  const order = [];
  let cache = null;

  function smooth(a, b, v) {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(1.5, Math.max(0.7, Math.min(w, h) / 900));
    const rng = Gallery.createRandom(seed);

    // A jittered hex layout, so the plates are even in size but never regular.
    const count = Math.max(20, Math.min(80, Math.round((w * h) / AREA_PER_PLATE)));
    spacing = Math.sqrt((w * h) / count);
    const rowGap = spacing * 0.866;
    sites = [];
    for (let row = -1, y = rowGap * 0.5; y < h + rowGap; row++, y += rowGap) {
      for (let col = -1, x = (row % 2 ? 0.5 : 0) * spacing; x < w + spacing; col++, x += spacing) {
        const hx = x + rng.range(-0.22, 0.22) * spacing;
        const hy = y + rng.range(-0.22, 0.22) * spacing;
        sites.push({
          hx: hx,
          hy: hy,
          phase: rng.range(0, TAU),
          dir: (row + col) % 2 === 0 ? 1 : -1,
          radius: spacing * ORBIT * rng.range(0.75, 1.1),
          plate: Math.floor(rng.range(0, PLATES.length)),
          tint: rng.range(-0.1, 0.1),
          grain: rng.range(0, Math.PI),
          ringed: rng.next() < 0.34,
          x: 0,
          y: 0,
          nn: spacing,
        });
      }
    }
    cache = { poly: [], buf: [new Array(64), new Array(64)] };

    seamGradient = ctx.createLinearGradient(0, 0, w, h);
    seamGradient.addColorStop(0, '#e9a874');
    seamGradient.addColorStop(0.5, '#b87333');
    seamGradient.addColorStop(1, '#8c5128');
    vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    vignette.addColorStop(0, 'rgba(20, 4, 10, 0)');
    vignette.addColorStop(1, 'rgba(20, 4, 10, 0.6)');
    sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255, 190, 150, 0.1)');
    sheen.addColorStop(0.45, 'rgba(255, 190, 150, 0)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  }

  // Seed positions at a moment: each turns in its own circle, in a tick and a drift.
  function moveSites(time) {
    const whole = Math.floor(time);
    const tick = whole + smooth(0, 0.3, time - whole);
    const turned = SPEED * ((1 - TICK_SHARE) * time + TICK_SHARE * tick);
    for (const s of sites) {
      const a = s.phase + s.dir * turned;
      s.x = s.hx + Math.cos(a) * s.radius;
      s.y = s.hy + Math.sin(a) * s.radius;
      s.angle = a;
    }
  }

  // Keeps the part of polygon `src` (flat x, y list) on the near side of the plane
  // nx * x + ny * y <= c, written to `dst`. Returns the new length.
  function clip(src, n, dst, nx, ny, c) {
    let m = 0;
    for (let k = 0; k < n; k += 2) {
      const ax = src[k];
      const ay = src[k + 1];
      const bx = src[(k + 2) % n];
      const by = src[(k + 3) % n];
      const da = nx * ax + ny * ay - c;
      const db = nx * bx + ny * by - c;
      if (da <= 0) {
        dst[m++] = ax;
        dst[m++] = ay;
      }
      if (da <= 0 !== db <= 0) {
        const t = da / (da - db);
        dst[m++] = ax + (bx - ax) * t;
        dst[m++] = ay + (by - ay) * t;
      }
    }
    return m;
  }

  // Every plate's polygon: the window clipped by the bisector with each nearer seed.
  function buildCells(size) {
    const n = sites.length;
    cache.poly.length = n;
    for (let i = 0; i < n; i++) {
      const s = sites[i];
      order.length = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dx = sites[j].x - s.x;
        const dy = sites[j].y - s.y;
        order.push({ j: j, d: dx * dx + dy * dy });
      }
      order.sort(function (p, q) {
        return p.d - q.d;
      });
      s.nn = Math.sqrt(order[0].d);

      let a = cache.buf[0];
      let b = cache.buf[1];
      a[0] = 0; a[1] = 0; a[2] = size.width; a[3] = 0; a[4] = size.width; a[5] = size.height; a[6] = 0; a[7] = size.height;
      let len = 8;
      let far = 0; // squared distance to the polygon's farthest corner
      for (let k = 0; k < len; k += 2) far = Math.max(far, (a[k] - s.x) ** 2 + (a[k + 1] - s.y) ** 2);
      for (let q = 0; q < order.length; q++) {
        if (order[q].d > 4 * far) break; // the bisector lies beyond every corner
        const o = sites[order[q].j];
        const nx = o.x - s.x;
        const ny = o.y - s.y;
        const c = nx * (s.x + o.x) * 0.5 + ny * (s.y + o.y) * 0.5;
        len = clip(a, len, b, nx, ny, c);
        const t = a; a = b; b = t;
        far = 0;
        for (let k = 0; k < len; k += 2) far = Math.max(far, (a[k] - s.x) ** 2 + (a[k + 1] - s.y) ** 2);
      }
      cache.poly[i] = a.slice(0, len);
    }
  }

  function trace(ctx, poly) {
    ctx.moveTo(poly[0], poly[1]);
    for (let k = 2; k < poly.length; k += 2) ctx.lineTo(poly[k], poly[k + 1]);
    ctx.closePath();
  }

  function drawPlates(ctx, size) {
    const w = size.width;
    const h = size.height;
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const poly = cache.poly[i];
      if (poly.length < 6) continue;
      // Lit from the upper left: plates there are a little brighter.
      const lit = 1.12 - 0.3 * ((s.x / w + s.y / h) / 2) + s.tint;
      const base = PLATES[s.plate];
      ctx.fillStyle = 'rgb(' + Math.round(base[0] * lit) + ',' + Math.round(base[1] * lit) + ',' + Math.round(base[2] * lit) + ')';
      ctx.beginPath();
      trace(ctx, poly);
      ctx.fill();

      // The bevel: a smaller, lighter plate set inside, with a bright edge.
      let cx = 0;
      let cy = 0;
      const count = poly.length / 2;
      for (let k = 0; k < poly.length; k += 2) {
        cx += poly[k];
        cy += poly[k + 1];
      }
      cx /= count;
      cy /= count;
      const inset = 8 * unit;
      ctx.beginPath();
      for (let k = 0; k < poly.length; k += 2) {
        const dx = poly[k] - cx;
        const dy = poly[k + 1] - cy;
        const d = Math.hypot(dx, dy) || 1;
        const f = Math.max(0, 1 - inset / d);
        if (k === 0) ctx.moveTo(cx + dx * f, cy + dy * f);
        else ctx.lineTo(cx + dx * f, cy + dy * f);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 190, 160, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 150, 100, 0.22)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // The brushed grain: fine parallel lines, a different angle on every plate.
      ctx.save();
      ctx.beginPath();
      trace(ctx, poly);
      ctx.clip();
      const reach = s.nn * 1.6;
      const gx = Math.cos(s.grain);
      const gy = Math.sin(s.grain);
      const step = 3 * unit;
      ctx.beginPath();
      for (let o = -reach; o <= reach; o += step) {
        const px = cx - gy * o;
        const py = cy + gx * o;
        ctx.moveTo(px - gx * reach, py - gy * reach);
        ctx.lineTo(px + gx * reach, py + gy * reach);
      }
      ctx.strokeStyle = 'rgba(255, 196, 160, 0.045)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSeams(ctx) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const path = new Path2D();
    for (let i = 0; i < cache.poly.length; i++) {
      const poly = cache.poly[i];
      if (poly.length < 6) continue;
      path.moveTo(poly[0], poly[1]);
      for (let k = 2; k < poly.length; k += 2) path.lineTo(poly[k], poly[k + 1]);
      path.closePath();
    }
    ctx.strokeStyle = SEAM_DARK;
    ctx.lineWidth = 6.5 * unit;
    ctx.stroke(path);
    ctx.strokeStyle = seamGradient;
    ctx.lineWidth = 3.2 * unit;
    ctx.stroke(path);
    ctx.save();
    ctx.translate(-0.7 * unit, -0.8 * unit);
    ctx.strokeStyle = 'rgba(255, 214, 178, 0.6)';
    ctx.lineWidth = 0.9 * unit;
    ctx.stroke(path);
    ctx.restore();

    // A rivet at every corner.
    ctx.fillStyle = RIVET;
    ctx.beginPath();
    for (let i = 0; i < cache.poly.length; i++) {
      const poly = cache.poly[i];
      for (let k = 0; k < poly.length; k += 2) {
        ctx.moveTo(poly[k] + 2.4 * unit, poly[k + 1]);
        ctx.arc(poly[k], poly[k + 1], 2.4 * unit, 0, TAU);
      }
    }
    ctx.fill();
  }

  function drawPins(ctx) {
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (s.ringed) {
        const r = s.nn * 0.4;
        ctx.strokeStyle = 'rgba(226, 160, 106, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([1.6 * unit, 4.4 * unit]);
        ctx.lineDashOffset = -s.angle * s.dir * r * 0.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(226, 160, 106, 0.28)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, r * 0.72, 0, TAU);
        ctx.stroke();
      }
      const pin = 3.6 * unit;
      ctx.fillStyle = SEAM_DARK;
      ctx.beginPath();
      ctx.arc(s.x, s.y, pin + 1.6 * unit, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c98150';
      ctx.beginPath();
      ctx.arc(s.x, s.y, pin, 0, TAU);
      ctx.fill();
      const a = s.angle * 3;
      ctx.strokeStyle = SEAM_DARK;
      ctx.lineWidth = 1.2 * unit;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(a) * pin * 0.85, s.y - Math.sin(a) * pin * 0.85);
      ctx.lineTo(s.x + Math.cos(a) * pin * 0.85, s.y + Math.sin(a) * pin * 0.85);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    moveSites(time);
    buildCells(size);
    drawPlates(ctx, size);
    drawSeams(ctx);
    drawPins(ctx);
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
