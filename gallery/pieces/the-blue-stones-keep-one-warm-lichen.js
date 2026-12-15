// The Blue Stones Keep One Warm Lichen: a Voronoi diagram that slowly shifts, drawn as a wall of
// cut blue stones. Every seed owns one stone, and each stone is cut exactly (its cell is clipped
// by the bisector with every near neighbour). The stones are slate, indigo and steel blues, lit
// from the upper left, with a faint bevel, set in dark mortar; a mottled, speckled, cracked
// grain with a few flecks of mica lies over the whole wall. The seeds drift in slow circles, so
// the mortar lines slowly shift. One stone at a time carries a warm lichen: a crust of small
// amber rosettes, each with rings, that grows out from the middle of the stone, holds, and
// fades as the next stone's lichen begins to grow on a neighbour.
//
// Every frame is a pure function of `time`, so a resize only rebuilds the layout.
(function () {
  'use strict';

  const DEFAULT_SEED = 7171;
  const TAU = Math.PI * 2;
  const BLUES = [
    [40, 62, 98], // slate
    [34, 58, 104], // indigo
    [26, 46, 84],
    [50, 78, 118], // steel
    [30, 54, 94],
    [58, 74, 104], // grey-blue
    [24, 44, 78],
  ];
  const MORTAR_TOP = '#0a1020';
  const MORTAR_BOTTOM = '#04070f';
  const AREA_PER_STONE = 44000; // square pixels per stone, so the count follows the window
  const ORBIT = 0.18; // radius of a seed's circle, as a fraction of the spacing between seeds
  const SPEED = 0.016; // radians a seed turns per second
  const GAP = 3.4; // half the mortar width, in px times `unit`
  const PERIOD = 42; // seconds between the start of one lichen and the next
  const ROSETTES = 170;
  const OVERSCAN = 70; // cells reach this far outside the window, so no stone is edged by mortar there

  // Add ?seed=<number> to the URL for a different wall.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let sites = [];
  let unit = 1;
  let spacing = 100;
  let walk = [];
  let rosettes = {};
  let ground = null;
  let grain = null;
  let finish = null;
  let cache = null;
  const order = [];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.5);
    const rng = Gallery.createRandom(seed);

    // A jittered hex layout: stones even in size but never regular. It runs past the window.
    const count = clamp(Math.round((w * h) / AREA_PER_STONE), 14, 60);
    spacing = Math.sqrt((w * h) / count);
    const rowGap = spacing * 0.866;
    sites = [];
    for (let row = -1, y = -rowGap * 0.5; y < h + rowGap * 1.5; row++, y += rowGap) {
      for (let col = -1, x = -spacing + (row % 2 ? 0.5 : 0) * spacing; x < w + spacing * 1.5; col++, x += spacing) {
        const hx = x + rng.range(-0.2, 0.2) * spacing;
        const hy = y + rng.range(-0.2, 0.2) * spacing;
        sites.push({
          hx: hx,
          hy: hy,
          phase: rng.range(0, TAU),
          dir: (row + col) % 2 === 0 ? 1 : -1,
          speed: rng.range(0.7, 1.3),
          radius: spacing * ORBIT * rng.range(0.6, 1.1),
          shade: Math.floor(rng.range(0, BLUES.length)),
          tint: rng.range(-0.08, 0.08),
          x: 0,
          y: 0,
          nn: spacing,
        });
      }
    }
    cache = { poly: [], ins: [], buf: [new Array(64), new Array(64)] };

    // Which stones are neighbours, from the home layout, and the route the lichen will take.
    const n = sites.length;
    const nbrs = sites.map(function (s, i) {
      const near = [];
      for (let j = 0; j < n; j++) if (j !== i) near.push({ j: j, d: Math.hypot(sites[j].hx - s.hx, sites[j].hy - s.hy) });
      near.sort(function (p, q) { return p.d - q.d; });
      return near.slice(0, 6).map(function (p) { return p.j; });
    });
    const inside = [];
    sites.forEach(function (s, i) {
      if (s.hx > w * 0.12 && s.hx < w * 0.88 && s.hy > h * 0.12 && s.hy < h * 0.88) inside.push(i);
    });
    walk = [];
    let cur = inside[Math.floor(rng.range(0, inside.length))];
    let prev = -1;
    for (let k = 0; k < 16; k++) {
      walk.push(cur);
      const choices = nbrs[cur].filter(function (j) { return j !== prev && inside.indexOf(j) !== -1; });
      const pool = choices.length ? choices : nbrs[cur];
      prev = cur;
      cur = pool[Math.floor(rng.range(0, pool.length))];
    }
    rosettes = {};

    ground = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, MORTAR_TOP);
      g.addColorStop(1, MORTAR_BOTTOM);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });

    // The grain over the wall: soft mottling, speckle, hairline cracks and flecks of mica.
    const grng = Gallery.createRandom(seed + 91);
    grain = layer(ctx, function (c) {
      for (let i = 0; i < 80; i++) {
        const x = grng.next() * w;
        const y = grng.next() * h;
        const r = grng.range(0.06, 0.24) * Math.min(w, h);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        const light = grng.next() < 0.5;
        g.addColorStop(0, light ? 'rgba(150, 184, 236,' + grng.range(0.025, 0.06) + ')' : 'rgba(0, 4, 14,' + grng.range(0.04, 0.09) + ')');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
      const specks = Math.round(clamp((w * h) / 700, 500, 3000));
      for (let i = 0; i < specks; i++) {
        c.fillStyle = grng.next() < 0.55 ? 'rgba(186, 208, 244,' + grng.range(0.03, 0.12) + ')' : 'rgba(0, 3, 12,' + grng.range(0.15, 0.4) + ')';
        c.fillRect(grng.next() * w, grng.next() * h, grng.range(0.6, 1.8), grng.range(0.6, 1.8));
      }
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let i = 0; i < 16; i++) {
        let x = grng.next() * w;
        let y = grng.next() * h;
        let a = grng.range(0, TAU);
        const pts = [[x, y]];
        for (let s = 0; s < 14; s++) {
          a += grng.range(-0.6, 0.6);
          x += Math.cos(a) * grng.range(8, 24);
          y += Math.sin(a) * grng.range(8, 24);
          pts.push([x, y]);
        }
        [[0, 'rgba(0, 3, 12, 0.5)', 1.3], [1, 'rgba(170, 200, 245, 0.07)', 0.8]].forEach(function (pass) {
          c.strokeStyle = pass[1];
          c.lineWidth = pass[2];
          c.beginPath();
          pts.forEach(function (p, k) {
            if (k === 0) c.moveTo(p[0] + pass[0], p[1] + pass[0]);
            else c.lineTo(p[0] + pass[0], p[1] + pass[0]);
          });
          c.stroke();
        });
      }
      for (let i = 0; i < 160; i++) {
        const x = grng.next() * w;
        const y = grng.next() * h;
        c.fillStyle = 'rgba(214, 232, 255,' + grng.range(0.12, 0.35) + ')';
        c.beginPath();
        c.arc(x, y, grng.range(0.5, 1.2), 0, TAU);
        c.fill();
      }
    });

    // The cold light over everything, and the vignette.
    finish = layer(ctx, function (c) {
      const sheen = c.createLinearGradient(0, 0, w, h);
      sheen.addColorStop(0, 'rgba(170, 200, 255, 0.1)');
      sheen.addColorStop(0.5, 'rgba(170, 200, 255, 0)');
      sheen.addColorStop(1, 'rgba(0, 0, 8, 0.22)');
      c.fillStyle = sheen;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 5, 14, 0)');
      v.addColorStop(1, 'rgba(2, 5, 14, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function moveSites(time) {
    for (const s of sites) {
      const a = s.phase + s.dir * s.speed * SPEED * time;
      s.x = s.hx + Math.cos(a) * s.radius;
      s.y = s.hy + Math.sin(a) * s.radius;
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

  // Every stone's polygon: the window (and its margin) clipped by the bisector with each nearer seed.
  function buildCells(size) {
    const n = sites.length;
    cache.poly.length = n;
    cache.ins.length = n;
    const x0 = -OVERSCAN;
    const y0 = -OVERSCAN;
    const x1 = size.width + OVERSCAN;
    const y1 = size.height + OVERSCAN;
    for (let i = 0; i < n; i++) {
      const s = sites[i];
      order.length = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dx = sites[j].x - s.x;
        const dy = sites[j].y - s.y;
        order.push({ j: j, d: dx * dx + dy * dy });
      }
      order.sort(function (p, q) { return p.d - q.d; });
      s.nn = Math.sqrt(order[0].d);

      let a = cache.buf[0];
      let b = cache.buf[1];
      a[0] = x0; a[1] = y0; a[2] = x1; a[3] = y0; a[4] = x1; a[5] = y1; a[6] = x0; a[7] = y1;
      let len = 8;
      let far = 0;
      for (let k = 0; k < len; k += 2) far = Math.max(far, (a[k] - s.x) ** 2 + (a[k + 1] - s.y) ** 2);
      for (let q = 0; q < order.length; q++) {
        if (order[q].d > 4 * far) break;
        const o = sites[order[q].j];
        const nx = o.x - s.x;
        const ny = o.y - s.y;
        const c = nx * (s.x + o.x) * 0.5 + ny * (s.y + o.y) * 0.5;
        len = clip(a, len, b, nx, ny, c);
        const t = a; a = b; b = t;
        far = 0;
        for (let k = 0; k < len; k += 2) far = Math.max(far, (a[k] - s.x) ** 2 + (a[k + 1] - s.y) ** 2);
      }
      const poly = a.slice(0, len);
      cache.poly[i] = poly;

      // The stone itself: the cell drawn in, by the width of half the mortar.
      let cx = 0;
      let cy = 0;
      const cnt = poly.length / 2;
      for (let k = 0; k < poly.length; k += 2) {
        cx += poly[k];
        cy += poly[k + 1];
      }
      cx /= cnt || 1;
      cy /= cnt || 1;
      const inset = (GAP + 2.4) * unit;
      const ins = new Array(poly.length);
      for (let k = 0; k < poly.length; k += 2) {
        const dx = poly[k] - cx;
        const dy = poly[k + 1] - cy;
        const d = Math.hypot(dx, dy) || 1;
        const f = Math.max(0.05, 1 - inset / d);
        ins[k] = cx + dx * f;
        ins[k + 1] = cy + dy * f;
      }
      cache.ins[i] = ins;
    }
  }

  function tracePath(ctx, poly) {
    ctx.moveTo(poly[0], poly[1]);
    for (let k = 2; k < poly.length; k += 2) ctx.lineTo(poly[k], poly[k + 1]);
    ctx.closePath();
  }

  function drawStones(ctx, size) {
    ctx.lineJoin = 'round';
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const ins = cache.ins[i];
      if (ins.length < 6) continue;
      // Lit from the upper left: stones there are a little brighter.
      const lit = 1.6 - 0.55 * ((s.x / size.width + s.y / size.height) / 2) + s.tint;
      const base = BLUES[s.shade];
      const r = s.nn * 0.55;
      const g = ctx.createLinearGradient(s.x - r, s.y - r, s.x + r, s.y + r);
      g.addColorStop(0, 'rgb(' + clamp(Math.round(base[0] * lit * 1.18), 0, 255) + ',' + clamp(Math.round(base[1] * lit * 1.18), 0, 255) + ',' + clamp(Math.round(base[2] * lit * 1.14), 0, 255) + ')');
      g.addColorStop(1, 'rgb(' + Math.round(base[0] * lit * 0.74) + ',' + Math.round(base[1] * lit * 0.74) + ',' + Math.round(base[2] * lit * 0.8) + ')');
      ctx.beginPath();
      tracePath(ctx, ins);
      ctx.fillStyle = g;
      ctx.strokeStyle = g;
      ctx.lineWidth = 4.8 * unit; // the stroke rounds the corners
      ctx.stroke();
      ctx.fill();

      // The bevel: a light lip along the upper left edges and a dark one along the lower right.
      ctx.save();
      ctx.beginPath();
      tracePath(ctx, ins);
      ctx.clip();
      ctx.lineWidth = 2.2 * unit;
      ctx.strokeStyle = 'rgba(196, 220, 255, 0.2)';
      ctx.translate(-1.6 * unit, -1.6 * unit);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 4, 14, 0.4)';
      ctx.translate(3.2 * unit, 3.2 * unit);
      ctx.stroke();
      ctx.restore();
    }
  }

  // A stone's lichen: rosettes scattered about its middle, each with a size and a turn.
  function rosettesFor(i) {
    if (rosettes[i]) return rosettes[i];
    const rng = Gallery.createRandom(seed * 31 + i * 7);
    const list = [];
    for (let k = 0; k < ROSETTES; k++) {
      list.push({ a: rng.range(0, TAU), d: Math.sqrt(rng.next()) * spacing * 0.5, r: (0.05 + 0.09 * rng.next()) * spacing, t: rng.next() });
    }
    rosettes[i] = list;
    return list;
  }

  function drawLichen(ctx, i, g, alpha) {
    const s = sites[i];
    const ins = cache.ins[i];
    if (ins.length < 6 || alpha <= 0.003) return;
    const list = rosettesFor(i);
    const reach = g * spacing * 0.62;
    const soft = spacing * 0.2;

    ctx.save();
    ctx.beginPath();
    tracePath(ctx, ins);
    ctx.clip();

    // A warm glow under the crust.
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(224, 140, 70,' + 0.06 * alpha + ')';
    ctx.beginPath();
    for (const q of list) {
      if (q.d > reach) continue;
      const x = s.x + Math.cos(q.a) * q.d;
      const y = s.y + Math.sin(q.a) * q.d;
      const rr = q.r * 2.2 * clamp((reach - q.d) / soft, 0, 1);
      ctx.moveTo(x + rr, y);
      ctx.arc(x, y, rr, 0, TAU);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    for (const q of list) {
      if (q.d > reach) continue;
      const grow = clamp((reach - q.d) / soft, 0, 1);
      const x = s.x + Math.cos(q.a) * q.d;
      const y = s.y + Math.sin(q.a) * q.d;
      const r = q.r * grow;
      if (r < 0.4) continue;
      ctx.fillStyle = 'rgba(' + Math.round(226 + 24 * q.t) + ',' + Math.round(148 + 34 * q.t) + ',' + Math.round(80 + 26 * q.t) + ',' + 0.95 * alpha + ')';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.lineWidth = Math.max(0.6, r * 0.12);
      ctx.strokeStyle = 'rgba(250, 206, 144,' + 0.75 * alpha + ')';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.64, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120, 66, 38,' + 0.6 * alpha + ')';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.92, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 232, 178,' + alpha + ')';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.5, r * 0.18), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // A thin warm light along the edge of the stone that carries it.
    ctx.strokeStyle = 'rgba(236, 168, 104,' + 0.34 * alpha * g + ')';
    ctx.lineWidth = 1.5 * unit;
    ctx.beginPath();
    tracePath(ctx, ins);
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    moveSites(time);
    buildCells(size);
    drawStones(ctx, size);
    ctx.drawImage(grain, 0, 0, size.width, size.height);

    // Each lichen grows over its first half period, holds, then fades while the next begins.
    const T = time + PERIOD * 0.45;
    for (let k = 0; k < walk.length; k++) {
      const age = T - k * PERIOD;
      if (age < 0 || age > PERIOD * 1.4) continue;
      const g = smooth(0, PERIOD * 0.62, age);
      const a = 1 - smooth(PERIOD * 0.95, PERIOD * 1.4, age);
      drawLichen(ctx, walk[k], g, a);
    }
    ctx.drawImage(finish, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
