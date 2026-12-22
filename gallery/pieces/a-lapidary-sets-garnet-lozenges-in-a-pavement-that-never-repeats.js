/* A Lapidary Sets Garnet Lozenges in a Pavement That Never Repeats.
   De Bruijn multigrid quasicrystal: five families of parallel lines, one rhomb per
   crossing. The line offsets drift slowly, so stones flip in place (phason flips),
   flaring amber just before they turn; woven ribbons join the midpoints of opposite
   joints. Runs through Gallery.animate. */
(function () {
  'use strict';
  var G = window.Gallery;
  var canvas = document.querySelector('.piece-canvas');
  if (!G || !canvas) return;

  var C = {
    SEED: 5,
    DIRS: 5, STEP: Gallery.TAU / 5, Q: 2, EDGE_DIV: 22,
    FILL_A: 0.92, EDGE_A: 0.35, EDGE_W: 1,
    RIBBON_A: 0.22, RIBBON_W: 1, FADE: 1,
    DRIFT: 0.03, SPIN: 0.010,
    PULSE_K: 0.9, PULSE_W: 0.8,
    HEAT_W: 0.06, HEAT_GAIN: 0.7,
    HUES: [[350, 62], [222, 58]],
    LAYERS: [{ scale: 1, alpha: 1, spinSign: 1 }]
  };

  var TAU = Gallery.TAU;
  var N = C.DIRS || 5;
  var STEP = C.STEP || TAU / 5;
  var Q = C.Q || 2;
  var FADE = C.FADE == null ? 1 : C.FADE;
  var TRAIL = FADE < 1;
  var GROUND = '#07080d';
  var BONE = '236,227,208';
  var RIB_RGB = ['236,227,208', '247,205,146'];
  var LB = 6, AL = 4, HB = 5;
  var NCLS = Math.floor(N / 2);
  var MAX_R = 60;
  var PHASON = 0.6;

  // Per-frame alpha so that trails settle at the nominal alpha instead of saturating.
  function overA(a) { return TRAIL ? (a * FADE) / (1 - a * (1 - FADE)) : a; }
  function addA(a) { return TRAIL ? a * FADE : a; }
  // Trail mode floors the fill alpha so 8-bit rounding cannot erase faint tints.
  function fillAlpha(al) {
    return TRAIL ? Math.max(overA(C.FILL_A), 0.015) * al / AL : C.FILL_A * al / AL;
  }
  function smooth(e0, e1, x) {
    var t = (x - e0) / (e1 - e0);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  }

  var ex = [], ey = [], ux = [], uy = [];
  for (var i = 0; i < N; i++) {
    ex.push(Math.cos(i * STEP)); ey.push(Math.sin(i * STEP));
    ux.push(Math.cos(i * STEP * Q)); uy.push(Math.sin(i * STEP * Q));
  }
  var pairs = [];
  for (var j0 = 0; j0 < N; j0++) {
    for (var k0 = j0 + 1; k0 < N; k0++) {
      pairs.push({
        j: j0, k: k0,
        cls: Math.min(k0 - j0, N - (k0 - j0)),
        det: ex[j0] * ey[k0] - ey[j0] * ex[k0]
      });
    }
  }

  var seed = G.seedFromUrl(C.SEED || 7);
  var layers = (C.LAYERS || [{ scale: 1, alpha: 1, spinSign: 1 }]).map(function (L, li) {
    var rnd = G.createRandom(seed + li * 7919);
    var g0 = [], w = [], p = [];
    for (var n = 0; n < N; n++) {
      g0.push(rnd.range(0.6, 1.4));
      w.push(rnd.range(0.6, 1.4));
      p.push(rnd.range(0, TAU));
    }
    var hues = L.hues || C.HUES;
    var fills = [];
    for (var c = 0; c < NCLS; c++) {
      var hs = hues[c % hues.length];
      for (var lb = 0; lb < LB; lb++) {
        var light = 14 + 44 * (lb + 0.5) / LB;
        for (var al = 1; al <= AL; al++) {
          fills.push('hsla(' + hs[0] + ',' + hs[1] + '%,' + light.toFixed(1) + '%,' +
            fillAlpha(al).toFixed(4) + ')');
        }
      }
    }
    return { scale: L.scale, alpha: L.alpha, spin: L.spinSign, g0: g0, w: w, p: p, fills: fills };
  });

  var edgeStyles = [];
  for (var a1 = 1; a1 <= AL; a1++) edgeStyles.push('rgba(' + BONE + ',' + overA(C.EDGE_A * a1 / AL).toFixed(4) + ')');
  var emberStyles = [];
  for (var h1 = 1; h1 <= HB; h1++) {
    var ht = h1 / HB;
    emberStyles.push('rgba(255,' + Math.round(150 + 94 * ht) + ',' + Math.round(50 + 175 * ht) + ',' +
      addA(ht * C.HEAT_GAIN * 0.8).toFixed(4) + ')');
  }

  // The pointer, in CSS pixels from the canvas's top left corner, while it is over the page.
  var pointer = { active: false, x: 0, y: 0 };
  G.trackWindowPointer(function (event) {
    var box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.active = true;
  }, function (event) {
    // A mouse stays where it is when its button lifts; a finger, or a pointer that left, lets go.
    if (event && event.type === 'pointerup' && event.pointerType === 'mouse') return;
    pointer.active = false;
  });
  var shX = 0, shY = 0;
  var lastW = 0, lastH = 0;
  var vignette = null;
  var Ex = new Float64Array(N), Ey = new Float64Array(N), g = new Float64Array(N);

  function drawLayer(ctx, w, h, t, L) {
    var cx = w / 2, cy = h / 2;
    var hd = Math.sqrt(cx * cx + cy * cy);
    var edge = Math.min(w, h) / C.EDGE_DIV * L.scale * (1 + 0.015 * Math.sin(TAU * t / 9));
    var ang = C.SPIN * L.spin * t;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var i, n, m;
    for (i = 0; i < N; i++) {
      Ex[i] = (ex[i] * ca - ey[i] * sa) * edge;
      Ey[i] = (ex[i] * sa + ey[i] * ca) * edge;
      g[i] = L.g0[i] + 0.35 * Math.sin(C.DRIFT * L.w[i] * t + L.p[i]) + PHASON * (shX * ux[i] + shY * uy[i]);
    }
    // Constant recentring (from base offsets) so the pavement sits on the canvas centre.
    var ox = 0, oy = 0;
    for (i = 0; i < N; i++) { ox += (L.g0[i] + 0.5) * Ex[i]; oy += (L.g0[i] + 0.5) * Ey[i]; }
    var baseX = cx - ox, baseY = cy - oy;
    var rg = (hd + 4 * edge) / (edge * N / 2) + 2;
    if (rg > MAX_R) rg = MAX_R;
    var rg2 = rg * rg;

    var soft = 0.28 * hd;
    var rev = (hd + soft) * (1 - Math.exp(-t / 1.1));
    var pulseAmp = 0.4 + 0.6 * smooth(0, 4, t);
    var ribF = smooth(1.5, 3.5, t);
    var heatW = C.HEAT_W;

    var fillP = new Array(L.fills.length);
    var edgeP = new Array(AL);
    var ribP = new Array(N * 2);
    var embP = new Array(HB);

    for (var pi = 0; pi < pairs.length; pi++) {
      var pr = pairs[pi], j = pr.j, k = pr.k, det = pr.det;
      var nLo = Math.floor(g[j] - rg), nHi = Math.ceil(g[j] + rg);
      var mLo = Math.floor(g[k] - rg), mHi = Math.ceil(g[k] + rg);
      var clsBase = (pr.cls - 1) * LB * AL;
      for (n = nLo; n <= nHi; n++) {
        var a = n - g[j];
        for (m = mLo; m <= mHi; m++) {
          var b = m - g[k];
          var x = (ey[k] * a - ey[j] * b) / det;
          var y = (ex[j] * b - ex[k] * a) / det;
          if (x * x + y * y > rg2) continue;
          var vx = baseX, vy = baseY, px = 0, py = 0, dmin = 1;
          for (i = 0; i < N; i++) {
            var K;
            if (i === j) K = n;
            else if (i === k) K = m;
            else {
              var v = x * ex[i] + y * ey[i] + g[i];
              K = Math.ceil(v);
              var d = Math.abs(v - Math.round(v));
              if (d < dmin) dmin = d;
            }
            vx += K * Ex[i]; vy += K * Ey[i];
            px += K * ux[i]; py += K * uy[i];
          }
          var mx = vx + (Ex[j] + Ex[k]) * 0.5, my = vy + (Ey[j] + Ey[k]) * 0.5;
          if (mx < -edge || mx > w + edge || my < -edge || my > h + edge) continue;
          var dx = mx - cx, dy = my - cy;
          var ra = 1 - smooth(rev - soft, rev, Math.sqrt(dx * dx + dy * dy));
          var al = Math.round(ra * AL);
          if (al === 0) continue;

          var bx = vx + Ex[j], by = vy + Ey[j];
          var qx = bx + Ex[k], qy = by + Ey[k];
          var dxk = vx + Ex[k], dyk = vy + Ey[k];

          var lv = 0.5 + 0.5 * Math.cos(Math.sqrt(px * px + py * py) * C.PULSE_K - t * C.PULSE_W);
          lv = 0.5 + (lv - 0.5) * pulseAmp;
          var lb = Math.min(LB - 1, Math.max(0, Math.floor(lv * LB)));
          var fi = clsBase + lb * AL + (al - 1);
          var fp = fillP[fi] || (fillP[fi] = new Path2D());
          fp.moveTo(vx, vy); fp.lineTo(bx, by); fp.lineTo(qx, qy); fp.lineTo(dxk, dyk); fp.closePath();
          var ep = edgeP[al - 1] || (edgeP[al - 1] = new Path2D());
          ep.moveTo(vx, vy); ep.lineTo(bx, by); ep.lineTo(qx, qy); ep.lineTo(dxk, dyk); ep.closePath();

          if (ribF > 0 && al >= 3) {
            var rl = al - 3;
            var rj = ribP[j * 2 + rl] || (ribP[j * 2 + rl] = new Path2D());
            rj.moveTo((vx + bx) * 0.5, (vy + by) * 0.5); rj.lineTo((dxk + qx) * 0.5, (dyk + qy) * 0.5);
            var rk = ribP[k * 2 + rl] || (ribP[k * 2 + rl] = new Path2D());
            rk.moveTo((vx + dxk) * 0.5, (vy + dyk) * 0.5); rk.lineTo((bx + qx) * 0.5, (by + qy) * 0.5);
          }

          if (dmin < heatW && al >= 2) {
            var heat = 1 - dmin / heatW;
            heat *= heat;
            var hb = Math.round(heat * HB);
            if (hb > 0) {
              var hp = embP[hb - 1] || (embP[hb - 1] = new Path2D());
              hp.moveTo(vx, vy); hp.lineTo(bx, by); hp.lineTo(qx, qy); hp.lineTo(dxk, dyk); hp.closePath();
            }
          }
        }
      }
    }

    ctx.globalAlpha = L.alpha;
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < fillP.length; i++) {
      if (fillP[i]) { ctx.fillStyle = L.fills[i]; ctx.fill(fillP[i]); }
    }
    ctx.lineWidth = C.EDGE_W;
    ctx.lineJoin = 'round';
    for (i = 0; i < AL; i++) {
      if (edgeP[i]) { ctx.strokeStyle = edgeStyles[i]; ctx.stroke(edgeP[i]); }
    }
    ctx.globalCompositeOperation = 'lighter';
    if (ribF > 0) {
      ctx.lineWidth = C.RIBBON_W;
      ctx.lineCap = 'round';
      for (i = 0; i < ribP.length; i++) {
        if (!ribP[i]) continue;
        var lvl = (i % 2) === 0 ? 0.6 : 1;
        ctx.strokeStyle = 'rgba(' + RIB_RGB[Math.floor(i / 2) % 2] + ',' +
          addA(C.RIBBON_A * ribF * lvl).toFixed(4) + ')';
        ctx.stroke(ribP[i]);
      }
    }
    for (i = 0; i < HB; i++) {
      if (embP[i]) { ctx.fillStyle = emberStyles[i]; ctx.fill(embP[i]); }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function fullClear(ctx, size) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, size.width, size.height);
    lastW = size.width; lastH = size.height;
    var cx = size.width / 2, cy = size.height / 2, hd = Math.sqrt(cx * cx + cy * cy);
    vignette = ctx.createRadialGradient(cx, cy, hd * 0.35, cx, cy, hd);
    vignette.addColorStop(0, 'rgba(7,8,13,0)');
    vignette.addColorStop(1, 'rgba(7,8,13,0.75)');
  }

  G.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      fullClear(ctx, size);
    },
    draw: function (ctx, size, dt, time) {
      var w = size.width, h = size.height;
      if (!(w > 8 && h > 8)) return;
      var t = typeof time === 'number' && isFinite(time) ? time : 0;
      var step = typeof dt === 'number' && isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 1 / 60;

      if (w !== lastW || h !== lastH || !vignette) fullClear(ctx, size);
      else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = FADE;
        ctx.fillStyle = GROUND;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      var cx = w / 2, cy = h / 2, hd = Math.sqrt(cx * cx + cy * cy);
      var tx = 0, ty = 0;
      if (pointer.active) { tx = (pointer.x - cx) / hd; ty = (pointer.y - cy) / hd; }
      var ease = Math.min(1, step * 1.5);
      shX += (tx - shX) * ease;
      shY += (ty - shY) * ease;

      for (var li = 0; li < layers.length; li++) drawLayer(ctx, w, h, t, layers[li]);

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = TRAIL ? FADE : 1;
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  });
})();
