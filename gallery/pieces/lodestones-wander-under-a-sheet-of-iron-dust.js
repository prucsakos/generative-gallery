// Lodestones Wander Under a Sheet of Iron Dust.
// Five hidden dipoles spin on a ring; every filing needle relaxes toward the
// summed field of all ten poles and leaves a slow brushed trail behind it.
(function () {
  'use strict';
  var C = {
    seed: 5207,
    D: 5, homeRadius: 0.34, homeAngle: -Math.PI / 2,
    sep: 70, w: [0.80, -0.60], driftR: 20, driftPeriod: 23,
    pulse: 0, pulseF: [0],
    front: { spacing: 9, maxNeedles: 22000, len: [8, 18], width: 1.3, alpha: 1, k: 6, ramp: ['1f2a40', '8ea3c2', 'ffffff'] },
    back: { alpha: 0 },
    fade: 0.05,
    lines: 0, lineAlpha: 0, lineColor: 'f4f8ff',
    accentTop: 0.12, accent: 'f4f8ff', accent2: 'ffffff',
    ground: '06070b',
    haloR: 46, haloAlpha: 0.22, northGlow: 'e6eefc', southGlow: '9ab4dc'
  };
  var G = window.Gallery;
  var TAU = Math.PI * 2;
  var canvas = document.querySelector('.piece-canvas');
  if (!G || !canvas) return;

  function hex(h) {
    h = String(h).replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function lerp3(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function ramp(stops, t) {
    if (stops.length === 2) return lerp3(stops[0], stops[1], t);
    return t < 0.5 ? lerp3(stops[0], stops[1], t * 2) : lerp3(stops[1], stops[2], (t - 0.5) * 2);
  }
  function rgba(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a.toFixed(4) + ')';
  }
  function smooth(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  var ground = hex(C.ground || '07080c');
  var frontRamp = (C.front.ramp || ['2b3a55', '9fb4d0', 'e8eef7']).map(hex);
  var accent = hex(C.accent || 'ffd9a0');
  var accent2 = hex(C.accent2 || 'ffffff');
  var backRamp = C.back && C.back.alpha > 0 ? C.back.ramp.map(hex) : null;
  var lineColor = hex(C.lineColor || 'e8eef7');
  var northGlow = hex(C.northGlow || 'ffb070');
  var southGlow = hex(C.southGlow || '7fa6d8');

  var seed = G.seedFromUrl(C.seed || 1);
  var W = 0, H = 0, PX = 0, PY = 0, dpr = 1, scale = 1, eps2 = 196;
  var off = null, octx = null, vignette = null;
  var lodes = [];
  var poleX, poleY, poleQ, nPoles = 0;
  var layers = [];
  var simTime = 0, frame = 0;

  function buildLodes(rnd) {
    var D = C.D, short = Math.min(W, H);
    lodes = [];
    for (var i = 0; i < D; i++) {
      var a = C.homeAngle + (i / D) * TAU;
      lodes.push({
        hx: W / 2 + Math.cos(a) * short * C.homeRadius,
        hy: H / 2 + Math.sin(a) * short * C.homeRadius,
        a0: rnd.range(0, TAU),
        w: C.w[i % C.w.length],
        ph: rnd.range(0, TAU),
        f: C.pulseF ? C.pulseF[i % C.pulseF.length] : 0
      });
    }
    nPoles = D * 2;
    poleX = new Float64Array(nPoles);
    poleY = new Float64Array(nPoles);
    poleQ = new Float64Array(nPoles);
  }

  function updatePoles(t) {
    var sep = C.sep * scale, R = C.driftR * scale, T = C.driftPeriod || 23, pulse = C.pulse || 0;
    for (var i = 0; i < lodes.length; i++) {
      var L = lodes[i];
      var e = TAU * t / T + L.ph;
      var cx = L.hx + Math.cos(e) * R, cy = L.hy + Math.sin(e) * R * 0.6;
      var a = L.a0 + L.w * t;
      var s = 1 - pulse + pulse * Math.sin(TAU * L.f * t);
      var ox = Math.cos(a) * sep / 2, oy = Math.sin(a) * sep / 2;
      poleX[2 * i] = cx + ox; poleY[2 * i] = cy + oy; poleQ[2 * i] = s;
      poleX[2 * i + 1] = cx - ox; poleY[2 * i + 1] = cy - oy; poleQ[2 * i + 1] = -s;
    }
  }

  function buildLayer(spec, rnd, isFront) {
    var sp = spec.spacing;
    var est = (W * H) / (sp * sp * 0.866);
    if (est > spec.maxNeedles) sp *= Math.sqrt(est / spec.maxNeedles);
    var rowH = sp * 0.866, pts = [];
    for (var r = 0, y = rowH / 2; y < H + rowH; r++, y += rowH) {
      for (var x = (r % 2) * sp / 2; x < W + sp; x += sp) {
        pts.push(x + rnd.range(-0.28, 0.28) * sp, y + rnd.range(-0.28, 0.28) * rowH);
      }
    }
    var n = pts.length / 2;
    var L = {
      spec: spec, front: isFront, n: n,
      x: new Float32Array(n), y: new Float32Array(n), th: new Float32Array(n),
      len: new Float32Array(n), mag: new Float32Array(n),
      seg: new Float32Array(n * 4), bucket: new Uint8Array(n),
      lo: 0, hi: 1, B0: 1, acc1: Infinity, acc2: Infinity
    };
    for (var i = 0; i < n; i++) {
      L.x[i] = pts[2 * i]; L.y[i] = pts[2 * i + 1];
      L.len[i] = rnd.range(spec.len[0], spec.len[1]);
    }
    return L;
  }

  // Evaluate the summed field at every needle, then relax each needle toward it.
  function stepLayer(L, dt, init) {
    var k = L.spec.k, n = L.n, x = L.x, y = L.y, th = L.th, mag = L.mag, B0 = L.B0;
    for (var i = 0; i < n; i++) {
      var px = x[i], py = y[i], bx = 0, by = 0;
      for (var j = 0; j < nPoles; j++) {
        var dx = px - poleX[j], dy = py - poleY[j];
        var inv = poleQ[j] / (dx * dx + dy * dy + eps2);
        bx += dx * inv; by += dy * inv;
      }
      var m = Math.sqrt(bx * bx + by * by);
      mag[i] = m;
      var phi = Math.atan2(by, bx);
      if (init) th[i] = phi;
      else {
        var g = m / B0; if (g > 1) g = 1;
        th[i] += k * dt * Math.sin(2 * (phi - th[i])) * g;
      }
    }
  }

  function updateStats(L) {
    var n = L.n, stride = Math.max(1, Math.floor(n / 1500)), s = [];
    for (var i = 0; i < n; i += stride) s.push(L.mag[i] || 1e-9);
    s.sort(function (a, b) { return a - b; });
    function q(p) { return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; }
    L.lo = Math.log(q(0.05) + 1e-9);
    L.hi = Math.log(q(0.97) + 1e-9);
    if (L.hi - L.lo < 1e-3) L.hi = L.lo + 1e-3;
    L.B0 = q(0.5);
    var top = C.accentTop || 0;
    L.acc1 = top > 0 ? q(1 - top) : Infinity;
    L.acc2 = top > 0 ? q(1 - top / 3) : Infinity;
  }

  function drawLayer(ctx, L) {
    var spec = L.spec, n = L.n, seg = L.seg, bucket = L.bucket;
    var nb = L.front ? 4 : 3, lo = L.lo, span = L.hi - L.lo;
    for (var i = 0; i < n; i++) {
      var m = L.mag[i], t = smooth((Math.log(m + 1e-9) - lo) / span);
      var b;
      if (L.front && m >= L.acc2) b = 5;
      else if (L.front && m >= L.acc1) b = 4;
      else { b = Math.floor(t * nb); if (b >= nb) b = nb - 1; }
      bucket[i] = b;
      // The needle is stroked with square ends, which are much cheaper than round ones; it is made half a
      // line width longer at each end, which is the length a round end would have added.
      var h = L.len[i] * (0.35 + 0.65 * t) * 0.5 + spec.width * 0.5;
      var c = Math.cos(L.th[i]) * h, s = Math.sin(L.th[i]) * h;
      seg[4 * i] = L.x[i] - c; seg[4 * i + 1] = L.y[i] - s;
      seg[4 * i + 2] = L.x[i] + c; seg[4 * i + 3] = L.y[i] + s;
    }
    ctx.lineWidth = spec.width;
    ctx.lineCap = 'butt';
    var total = L.front ? 6 : 3;
    for (var bb = 0; bb < total; bb++) {
      var col, a;
      if (bb < nb) {
        var tt = (bb + 0.5) / nb;
        col = L.front ? ramp(frontRamp, tt) : ramp(backRamp, tt);
        a = spec.alpha * (0.18 + 0.82 * tt * tt);
        ctx.globalCompositeOperation = 'source-over';
      } else {
        col = bb === 4 ? accent : accent2;
        // additive accents scaled by fade so the trail steady state stays below clipping
        a = Math.min(1, (bb === 4 ? 0.9 : 1.3) * C.fade) * spec.alpha;
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.strokeStyle = rgba(col, a);
      ctx.beginPath();
      for (var k = 0; k < n; k++) {
        if (bucket[k] !== bb) continue;
        ctx.moveTo(seg[4 * k], seg[4 * k + 1]);
        ctx.lineTo(seg[4 * k + 2], seg[4 * k + 3]);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function trailPass(dt, init) {
    octx.globalCompositeOperation = 'source-over';
    octx.fillStyle = rgba(ground, C.fade);
    octx.fillRect(0, 0, W, H);
    for (var i = 0; i < layers.length; i++) {
      if (dt > 0 || init) stepLayer(layers[i], dt, init);
      drawLayer(octx, layers[i]);
    }
  }

  function build(ctx, size) {
    W = size.width; H = size.height;
    PX = ctx.canvas.width; PY = ctx.canvas.height;
    dpr = PX / W || 1;
    scale = Math.max(0.35, Math.min(1, Math.min(W, H) / 800));
    var eps = 14 * scale; eps2 = eps * eps;
    var rnd = G.createRandom(seed);
    simTime = 0; frame = 0;
    buildLodes(rnd);
    layers = [];
    if (backRamp) layers.push(buildLayer(C.back, rnd, false));
    layers.push(buildLayer(C.front, rnd, true));

    off = document.createElement('canvas');
    off.width = Math.max(1, PX); off.height = Math.max(1, PY);
    octx = off.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.fillStyle = rgba(ground, 1);
    octx.fillRect(0, 0, W, H);

    vignette = document.createElement('canvas');
    vignette.width = off.width; vignette.height = off.height;
    var vctx = vignette.getContext('2d');
    vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var r = Math.hypot(W, H) / 2;
    var vg = vctx.createRadialGradient(W / 2, H / 2, r * 0.45, W / 2, H / 2, r);
    vg.addColorStop(0, rgba(ground, 0));
    vg.addColorStop(1, rgba(ground, 0.78));
    vctx.fillStyle = vg;
    vctx.fillRect(0, 0, W, H);

    // Field at t = 0: thetas match exactly, then pre-roll trails at a frozen field.
    updatePoles(0);
    for (var i = 0; i < layers.length; i++) { stepLayer(layers[i], 0, true); updateStats(layers[i]); }
    var pre = Math.min(40, Math.ceil(2.5 / C.fade));
    for (var p = 0; p < pre; p++) trailPass(0, false);
  }

  function drawFieldLines(ctx) {
    var Ln = C.lines || 0;
    if (!Ln) return;
    var h = 6, r0 = 9 * scale + 3, sR2 = Math.pow(h * 1.3, 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(lineColor, C.lineAlpha);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    function dir(x, y, out) {
      var bx = 0, by = 0;
      for (var j = 0; j < nPoles; j++) {
        var dx = x - poleX[j], dy = y - poleY[j];
        var inv = poleQ[j] / (dx * dx + dy * dy + eps2);
        bx += dx * inv; by += dy * inv;
      }
      var m = Math.sqrt(bx * bx + by * by);
      if (m < 1e-12) return false;
      out[0] = bx / m; out[1] = by / m;
      return true;
    }
    var d = [0, 0];
    for (var p = 0; p < nPoles; p += 2) {
      for (var l = 0; l < Ln; l++) {
        var a = (l / Ln) * TAU + 0.13;
        var x = poleX[p] + Math.cos(a) * r0, y = poleY[p] + Math.sin(a) * r0;
        ctx.moveTo(x, y);
        for (var s = 0; s < 160; s++) {
          if (!dir(x, y, d)) break;
          var mx = x + d[0] * h / 2, my = y + d[1] * h / 2;
          if (!dir(mx, my, d)) break;
          x += d[0] * h; y += d[1] * h;
          ctx.lineTo(x, y);
          if (x < -20 || y < -20 || x > W + 20 || y > H + 20) break;
          var hit = false;
          for (var q = 1; q < nPoles; q += 2) {
            var ex = x - poleX[q], ey = y - poleY[q];
            if (ex * ex + ey * ey < sR2) { hit = true; break; }
          }
          if (hit) break;
        }
      }
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawHalos(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    var base = C.haloR * scale;
    for (var j = 0; j < nPoles; j++) {
      var q = Math.abs(poleQ[j]);
      var r = Math.max(1, base * (0.6 + 0.4 * q));
      var col = j % 2 === 0 ? northGlow : southGlow;
      var g = ctx.createRadialGradient(poleX[j], poleY[j], 0, poleX[j], poleY[j], r);
      g.addColorStop(0, rgba(col, C.haloAlpha * (0.4 + 0.6 * q)));
      g.addColorStop(0.35, rgba(col, C.haloAlpha * 0.35 * q));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(poleX[j] - r, poleY[j] - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  G.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      if (size.width < 2 || size.height < 2) return;
      build(ctx, size);
    },
    draw: function (ctx, size, dt) {
      if (size.width < 2 || size.height < 2) return;
      if (!off || size.width !== W || size.height !== H || ctx.canvas.width !== PX || ctx.canvas.height !== PY) {
        build(ctx, size);
      }
      var d = +dt || 0;
      if (d > 1) d /= 1000;          // tolerate ms
      if (d < 0) d = 0;
      if (d > 0.033) d = 0.033;
      simTime += d;
      frame++;
      updatePoles(simTime);
      if (frame % 15 === 0) for (var i = 0; i < layers.length; i++) updateStats(layers[i]);
      trailPass(d, false);

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(off, 0, 0, W, H);
      drawFieldLines(ctx);
      drawHalos(ctx);
      ctx.drawImage(vignette, 0, 0, W, H);
      ctx.restore();
    }
  });
})();
