/* A White Beam Comes Apart Among the Turning Prisms.
   A 2D ray tracer: three white beams enter a hexagonal lattice of slowly rotating glass
   triangles and hexagons. Each ray carries one wavelength, and the refractive index of the
   glass depends on that wavelength, so every surface bends red, green and violet by a
   different angle and the white light opens into spectral fans. */
(function () {
  'use strict';
  var C = {
    seed: 23,
    layout: 'lattice',
    spacing: 0.19,
    prismCount: 14,
    sides: [3, 6],
    radius: 0.07,
    spin: [0.05, 0.12],
    beams: [
      { x: 0, y: 0.42, aimCentre: true, width: 0.008, spread: 0.003, sweepAmp: 0.06, sweepRate: 0.22 },
      { x: 0.58, y: 0, aimCentre: true, width: 0.008, spread: 0.003, sweepAmp: 0.06, sweepRate: 0.31 },
      { x: 1, y: 1, aimCentre: true, width: 0.008, spread: 0.003, sweepAmp: 0.06, sweepRate: 0.17 }
    ],
    raysPerFrame: 420,
    maxBounces: 12,
    dispersion: 0.13,
    fade: 0.035,
    rayAlpha: 0.030,
    warmBias: 0
  };
  var G = window.Gallery;
  var TAU = Gallery.TAU;
  var GROUND = '#05060b';
  var NB = 24;
  var EPS = 0.01;
  var canvas = document.querySelector('.piece-canvas');
  var seed = G.seedFromUrl(C.seed || 7);

  // ---- spectrum: 24 buckets from a piecewise linear approximation ----
  var STOPS = [
    [400, 120, 40, 255], [460, 40, 90, 255], [490, 0, 220, 255], [530, 40, 255, 70],
    [580, 255, 235, 0], [610, 255, 130, 0], [680, 255, 25, 20], [700, 200, 10, 30]
  ];
  function spectrum(w) {
    for (var i = 0; i < STOPS.length - 1; i++) {
      var a = STOPS[i], b = STOPS[i + 1];
      if (w <= b[0]) {
        var t = Math.max(0, (w - a[0]) / (b[0] - a[0]));
        return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
      }
    }
    var l = STOPS[STOPS.length - 1];
    return [l[1], l[2], l[3]];
  }
  var COLORS = [];
  for (var bi = 0; bi < NB; bi++) {
    var c = spectrum(400 + (bi + 0.5) * 300 / NB);
    COLORS.push('rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')');
  }

  // ---- state ----
  var W = 0, H = 0, M = 0, DW = 0, DH = 0, scale = 1;
  var prisms = [], beams = [], rng, rayRng, simTime = 0;
  var acc, accCtx, small, smallCtx, vignette;
  var outPaths, inPaths;

  // ---- scene construction (normalised to min dimension, same seed on resize) ----
  function makePrism(x, y, r, sides, spin, extra) {
    var p = { cx: x, cy: y, r: r, sides: sides, angle: rng.range(0, TAU), spin: spin,
      v: new Float64Array(sides * 2), orbit: null };
    if (extra) for (var k in extra) p[k] = extra[k];
    return p;
  }

  function buildScene() {
    rng = G.createRandom(seed);
    rayRng = G.createRandom(seed + 1013);
    prisms = []; beams = [];
    var cx = W / 2, cy = H / 2, i;

    // hexagonal lattice; the prismCount points nearest the centre each hold one prism
    var s = C.spacing * M, pts = [];
    for (var row = -6; row <= 6; row++) {
      for (var col = -8; col <= 8; col++) {
        var px = cx + (col + (row & 1 ? 0.5 : 0)) * s;
        var py = cy + row * s * Math.sqrt(3) / 2;
        pts.push({ x: px, y: py, row: row, col: col, d: Math.hypot(px - cx, py - cy) });
      }
    }
    pts.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < C.prismCount; i++) {
      var q = pts[i];
      prisms.push(makePrism(q.x, q.y, C.radius * M,
        C.sides[(q.row + q.col) & 1],
        rng.range(C.spin[0], C.spin[1]) * (q.row & 1 ? -1 : 1)));
    }

    C.beams.forEach(function (b, k) {
      var ox = b.x * W, oy = b.y * H;
      var dir = b.aimCentre ? Math.atan2(cy - oy, cx - ox) : b.dir;
      beams.push({ ox: ox, oy: oy, dir: dir, width: b.width * M, spread: b.spread,
        sweepAmp: b.sweepAmp, sweepRate: b.sweepRate, rotRate: b.rotRate || 0,
        phase: rng.range(0, TAU) });
    });
  }

  function updatePrisms(dt) {
    for (var i = 0; i < prisms.length; i++) {
      var p = prisms[i];
      p.angle += p.spin * dt;
      if (p.orbit) {
        var a = p.orbit.phase + p.orbit.rate * simTime;
        p.cx = W / 2 + Math.cos(a) * p.orbit.R;
        p.cy = H / 2 + Math.sin(a) * p.orbit.R;
      }
      for (var k = 0; k < p.sides; k++) {
        var va = p.angle + k * TAU / p.sides;
        p.v[2 * k] = p.cx + Math.cos(va) * p.r;
        p.v[2 * k + 1] = p.cy + Math.sin(va) * p.r;
      }
    }
  }

  // ---- tracing ----
  var hitT, hitEx, hitEy, hitP;
  function testPrism(pi, ox, oy, dx, dy) {
    var p = prisms[pi], v = p.v, n = p.sides;
    for (var k = 0; k < n; k++) {
      var j = (k + 1) % n;
      var x1 = v[2 * k], y1 = v[2 * k + 1];
      var ex = v[2 * j] - x1, ey = v[2 * j + 1] - y1;
      var den = dx * ey - dy * ex;
      if (den > -1e-12 && den < 1e-12) continue;
      var wx = x1 - ox, wy = y1 - oy;
      var t = (wx * ey - wy * ex) / den;
      if (t <= EPS || t >= hitT) continue;
      var u = (wx * dy - wy * dx) / den;
      if (u < 0 || u > 1) continue;
      hitT = t; hitEx = ex; hitEy = ey; hitP = pi;
    }
  }

  function boundsT(ox, oy, dx, dy) {
    var tx = dx > 0 ? (W - ox) / dx : dx < 0 ? -ox / dx : Infinity;
    var ty = dy > 0 ? (H - oy) / dy : dy < 0 ? -oy / dy : Infinity;
    return Math.max(0, Math.min(tx, ty, 2 * (W + H)));
  }

  function trace(ox, oy, dx, dy, w) {
    // wavelength dependent index: shorter wavelengths see denser glass and bend more
    var ratio = 550 / w;
    var n = 1.5 + C.dispersion * (ratio * ratio - 1);
    var r0 = (n - 1) / (n + 1); r0 *= r0;
    var b = Math.min(NB - 1, Math.max(0, ((w - 400) / 300 * NB) | 0));
    var inside = -1;
    for (var bounce = 0; bounce <= C.maxBounces; bounce++) {
      hitT = Infinity; hitP = -1;
      if (inside >= 0) {
        testPrism(inside, ox, oy, dx, dy);
      } else {
        for (var i = 0; i < prisms.length; i++) {
          var p = prisms[i];
          var px = p.cx - ox, py = p.cy - oy;
          var tc = px * dx + py * dy;
          if (tc + p.r < 0 || tc - p.r > hitT) continue;
          if (px * px + py * py - tc * tc > p.r * p.r) continue;
          testPrism(i, ox, oy, dx, dy);
        }
      }
      if (hitP < 0) {
        if (inside < 0) {
          var tb = boundsT(ox, oy, dx, dy);
          outPaths[b].moveTo(ox, oy);
          outPaths[b].lineTo(ox + dx * tb, oy + dy * tb);
        }
        return;
      }
      var hx = ox + dx * hitT, hy = oy + dy * hitT;
      var path = inside >= 0 ? inPaths[b] : outPaths[b];
      path.moveTo(ox, oy); path.lineTo(hx, hy);
      if (bounce === C.maxBounces) return;

      // normal facing against the incoming ray
      var len = Math.hypot(hitEx, hitEy);
      var nx = hitEy / len, ny = -hitEx / len;
      var cosI = -(dx * nx + dy * ny);
      if (cosI < 0) { nx = -nx; ny = -ny; cosI = -cosI; }
      var eta = inside >= 0 ? n : 1 / n;
      var k2 = 1 - eta * eta * (1 - cosI * cosI);
      var reflect = k2 < 0;
      if (!reflect) {
        var fr = r0 + (1 - r0) * Math.pow(1 - cosI, 5);
        reflect = rayRng.next() < fr;
      }
      if (reflect) {
        dx += 2 * cosI * nx; dy += 2 * cosI * ny;
      } else {
        var m = eta * cosI - Math.sqrt(k2);
        dx = eta * dx + m * nx; dy = eta * dy + m * ny;
        inside = inside >= 0 ? -1 : hitP;
      }
      var dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
      ox = hx + dx * EPS; oy = hy + dy * EPS;
      // energy loss of 0.92 per hit expressed as 8% termination probability
      if (rayRng.next() < 0.08) return;
    }
  }

  // ---- simulation step: emit, trace, stroke into accumulation ----
  function step(dt) {
    simTime += dt;
    updatePrisms(dt);
    outPaths = []; inPaths = [];
    for (var i = 0; i < NB; i++) { outPaths.push(new Path2D()); inPaths.push(new Path2D()); }

    var per = Math.floor(C.raysPerFrame / beams.length);
    var extra = C.raysPerFrame - per * beams.length;
    for (var bI = 0; bI < beams.length; bI++) {
      var bm = beams[bI];
      var base = bm.dir + bm.rotRate * simTime + bm.sweepAmp * Math.sin(simTime * bm.sweepRate + bm.phase);
      var count = per + (bI < extra ? 1 : 0);
      var ca = Math.cos(base), sa = Math.sin(base);
      for (var r = 0; r < count; r++) {
        var j = (rayRng.next() - 0.5) * bm.width;
        var a = base + (rayRng.next() - 0.5) * 2 * bm.spread;
        var w = rayRng.next() < C.warmBias ? 570 + 130 * rayRng.next() : 400 + 300 * rayRng.next();
        trace(bm.ox - sa * j, bm.oy + ca * j, Math.cos(a), Math.sin(a), w);
      }
    }

    accCtx.save();
    accCtx.globalCompositeOperation = 'source-over';
    accCtx.globalAlpha = C.fade;
    accCtx.fillStyle = GROUND;
    accCtx.fillRect(0, 0, W, H);
    accCtx.globalCompositeOperation = 'lighter';
    accCtx.lineWidth = 1;
    var inAlpha = Math.min(1, C.rayAlpha * 1.6);
    for (var q = 0; q < NB; q++) {
      accCtx.strokeStyle = COLORS[q];
      accCtx.globalAlpha = C.rayAlpha;
      accCtx.stroke(outPaths[q]);
      accCtx.globalAlpha = inAlpha;
      accCtx.stroke(inPaths[q]);
    }
    accCtx.restore();
  }

  // ---- (re)build on setup or resize ----
  function rebuild(ctx, size) {
    W = size.width; H = size.height; M = Math.min(W, H);
    DW = ctx.canvas.width; DH = ctx.canvas.height;
    scale = DW / W;
    acc = document.createElement('canvas');
    acc.width = DW; acc.height = DH;
    accCtx = acc.getContext('2d');
    accCtx.setTransform(scale, 0, 0, scale, 0, 0);
    accCtx.fillStyle = GROUND;
    accCtx.fillRect(0, 0, W, H);
    small = document.createElement('canvas');
    small.width = Math.max(1, DW >> 2); small.height = Math.max(1, DH >> 2);
    smallCtx = small.getContext('2d');
    vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vignette.addColorStop(0, 'rgba(2,3,6,0)');
    vignette.addColorStop(1, 'rgba(2,3,6,0.72)');
    simTime = 0;
    buildScene();
    for (var i = 0; i < 45; i++) step(1 / 60);
  }

  function composite(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(acc, 0, 0, W, H);

    smallCtx.drawImage(acc, 0, 0, small.width, small.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(small, 0, 0, W, H);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    var glass = new Path2D();
    for (var i = 0; i < prisms.length; i++) {
      var p = prisms[i], v = p.v;
      glass.moveTo(v[0], v[1]);
      for (var k = 1; k < p.sides; k++) glass.lineTo(v[2 * k], v[2 * k + 1]);
      glass.closePath();
    }
    ctx.fillStyle = 'rgba(200,220,255,0.04)';
    ctx.fill(glass);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(215,230,255,0.28)';
    ctx.stroke(glass);

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  G.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      if (size.width >= 1 && size.height >= 1 && ctx.canvas.width >= 1 && ctx.canvas.height >= 1) rebuild(ctx, size);
    },
    draw: function (ctx, size, dt) {
      if (size.width < 1 || size.height < 1 || ctx.canvas.width < 1 || ctx.canvas.height < 1) return;
      if (!acc || size.width !== W || size.height !== H || ctx.canvas.width !== DW || ctx.canvas.height !== DH) {
        rebuild(ctx, size);
      }
      dt = +dt || 0;
      if (dt > 1) dt /= 1000;
      dt = Math.min(Math.max(dt, 0), 1 / 30);
      step(dt);
      composite(ctx);
    }
  });
})();
