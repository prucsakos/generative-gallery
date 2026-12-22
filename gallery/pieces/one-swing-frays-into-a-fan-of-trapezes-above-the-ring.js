/* One Swing Frays into a Fan of Trapezes Above the Ring.
   A double pendulum ensemble: six hundred two-jointed trapezes leave one hinge
   a few thousandths of a radian apart, swing as one blade of light, then fray.
   Self-contained: the settings are in CFG below, and it runs through Gallery.animate. */
(function () {
  'use strict';

  var CFG = {
    seed: 1201,
    groups: [
      { x: 0.50, y: 0.42, n: 600, l1: 0.21, l2: 0.21, gOverL: 34, brightness: 1.0, ribbonWidth: 1.1 }
    ],
    spread: 0.006,
    fadeAlpha: 0.035,
    blend: 'lighter',
    ribbonAlpha: 0.5,
    trailWidth: 0.7,
    trailAlpha: 0.25,
    rodStep: 12,
    rodAlpha: 0.05,
    rodPersist: true,
    emberGain: 0.65,
    emberSize: 2.5,
    ramp: [
      { p: 0, c: '#6fe3ff' },
      { p: 0.5, c: '#8fa8ff' },
      { p: 1, c: '#c77dff' }
    ]
  };
  var TAU = Gallery.TAU;
  var GROUND = CFG.ground || '#070912';
  var BUCKETS = 16;
  var H = 1 / 240;             // fixed physics substep (s)
  var MAX_FRAME = 1 / 30;      // cap on wall time per frame (s)
  var CYCLE = CFG.cycle || 14; // seconds before the gentle restart
  var FADE_OUT = 1.2;
  var PREWARM = 0.35;
  var ALPHA_BIN_LEVEL = [0.8, 0.45, 0.2, 0.07];

  var canvas = document.querySelector('.piece-canvas');
  var seed = Gallery.seedFromUrl(CFG.seed || 9127);
  var rng = Gallery.createRandom(seed);

  // ---------- colour ramp ----------
  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function sampleRamp(stops, t) {
    if (t <= stops[0].p) return hexToRgb(stops[0].c);
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i].p) {
        var a = stops[i - 1], b = stops[i];
        var span = b.p - a.p;
        var k = span > 0 ? (t - a.p) / span : 1;
        var ca = hexToRgb(a.c), cb = hexToRgb(b.c);
        return [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k];
      }
    }
    return hexToRgb(stops[stops.length - 1].c);
  }
  var RAMP = CFG.ramp || [{ p: 0, c: '#6fe3ff' }, { p: 0.5, c: '#8fa8ff' }, { p: 1, c: '#c77dff' }];
  var bucketColor = [];
  for (var bc = 0; bc < BUCKETS; bc++) {
    var rgb = sampleRamp(RAMP, (bc + 0.5) / BUCKETS);
    bucketColor.push('rgb(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ')');
  }

  // ---------- physics ----------
  var G = 1, L1 = 1, L2 = 1, A1 = 0, A2 = 0;
  // Equal-mass double pendulum, angles measured from straight down.
  function accel(t1, t2, w1, w2) {
    var d = t1 - t2;
    var s = Math.sin(d), c = Math.cos(d);
    var den = 3 - Math.cos(2 * d);
    A1 = (-3 * G * Math.sin(t1) - G * Math.sin(t1 - 2 * t2) - 2 * s * (w2 * w2 * L2 + w1 * w1 * L1 * c)) / (L1 * den);
    A2 = (2 * s * (2 * w1 * w1 * L1 + 2 * G * Math.cos(t1) + w2 * w2 * L2 * c)) / (L2 * den);
  }

  var groups = [];
  var accum = null, actx = null, decor = null;
  var W = 0, Hh = 0, SHORT = 0, scale = 1;
  var simCarry = 0, cycleTime = 0, lastNow = 0;
  var startT1 = 2.25, startT2 = 2.60, mirror = 1;

  function buildGroups() {
    groups = [];
    var defs = CFG.groups || [];
    for (var gi = 0; gi < defs.length; gi++) {
      var d = defs[gi];
      var n = d.n;
      var l1 = d.l1 * SHORT;
      var l2 = d.l2 * SHORT;
      groups.push({
        px: d.x * W, py: d.y * Hh, l1: l1, l2: l2, g: d.gOverL * l1, n: n,
        bright: d.brightness == null ? 1 : d.brightness,
        ribbonWidth: d.ribbonWidth || CFG.ribbonWidth || 1,
        t1: new Float64Array(n), t2: new Float64Array(n),
        w1: new Float64Array(n), w2: new Float64Array(n),
        ex: new Float32Array(n), ey: new Float32Array(n),
        bx: new Float32Array(n), by: new Float32Array(n),
        ox: new Float32Array(n), oy: new Float32Array(n),
        flip: new Int32Array(n), segBin: new Uint8Array(Math.max(1, n - 1))
      });
    }
  }

  function releaseGroups() {
    var spread = CFG.spread || 0.006;
    for (var gi = 0; gi < groups.length; gi++) {
      var gr = groups[gi];
      for (var i = 0; i < gr.n; i++) {
        gr.t1[i] = mirror * startT1;
        gr.t2[i] = mirror * (startT2 + spread * i / gr.n);
        gr.w1[i] = 0;
        gr.w2[i] = 0;
        gr.flip[i] = Math.floor((gr.t2[i] + Math.PI) / TAU);
      }
      positions(gr);
      gr.ox.set(gr.bx);
      gr.oy.set(gr.by);
    }
  }

  function positions(gr) {
    for (var i = 0; i < gr.n; i++) {
      var ex = gr.px + gr.l1 * Math.sin(gr.t1[i]);
      var ey = gr.py + gr.l1 * Math.cos(gr.t1[i]);
      gr.ex[i] = ex;
      gr.ey[i] = ey;
      gr.bx[i] = ex + gr.l2 * Math.sin(gr.t2[i]);
      gr.by[i] = ey + gr.l2 * Math.cos(gr.t2[i]);
    }
  }

  function stepGroup(gr, steps) {
    G = gr.g; L1 = gr.l1; L2 = gr.l2;
    var h = H, h2 = H / 2, h6 = H / 6;
    for (var i = 0; i < gr.n; i++) {
      var a = gr.t1[i], b = gr.t2[i], c = gr.w1[i], d = gr.w2[i];
      for (var s = 0; s < steps; s++) {
        accel(a, b, c, d);
        var k1a = c, k1b = d, k1c = A1, k1d = A2;
        accel(a + h2 * k1a, b + h2 * k1b, c + h2 * k1c, d + h2 * k1d);
        var k2a = c + h2 * k1c, k2b = d + h2 * k1d, k2c = A1, k2d = A2;
        accel(a + h2 * k2a, b + h2 * k2b, c + h2 * k2c, d + h2 * k2d);
        var k3a = c + h2 * k2c, k3b = d + h2 * k2d, k3c = A1, k3d = A2;
        accel(a + h * k3a, b + h * k3b, c + h * k3c, d + h * k3d);
        var k4a = c + h * k3c, k4b = d + h * k3d, k4c = A1, k4d = A2;
        a += h6 * (k1a + 2 * k2a + 2 * k3a + k4a);
        b += h6 * (k1b + 2 * k2b + 2 * k3b + k4b);
        c += h6 * (k1c + 2 * k2c + 2 * k3c + k4c);
        d += h6 * (k1d + 2 * k2d + 2 * k3d + k4d);
      }
      gr.t1[i] = a; gr.t2[i] = b; gr.w1[i] = c; gr.w2[i] = d;
    }
  }

  // ---------- layers ----------
  function makeLayers(ctx, size) {
    W = size.width;
    Hh = size.height;
    SHORT = Math.min(W, Hh);
    scale = ctx.canvas.width / W || 1;

    accum = document.createElement('canvas');
    accum.width = ctx.canvas.width;
    accum.height = ctx.canvas.height;
    actx = accum.getContext('2d');
    actx.setTransform(scale, 0, 0, scale, 0, 0);
    actx.lineCap = 'round';
    actx.lineJoin = 'round';
    clearAccum();

    decor = document.createElement('canvas');
    decor.width = ctx.canvas.width;
    decor.height = ctx.canvas.height;
    var dctx = decor.getContext('2d');
    dctx.setTransform(scale, 0, 0, scale, 0, 0);
    // faint ring under the pivots
    dctx.strokeStyle = 'rgba(199,125,255,0.13)';
    dctx.lineWidth = 1.2;
    dctx.beginPath();
    dctx.ellipse(W * 0.5, Hh * 0.9, W * 0.38, Hh * 0.055, 0, 0, TAU);
    dctx.stroke();
    dctx.strokeStyle = 'rgba(111,227,255,0.06)';
    dctx.lineWidth = 6;
    dctx.stroke();
    // soft vignette
    var vg = dctx.createRadialGradient(W * 0.5, Hh * 0.45, SHORT * 0.25, W * 0.5, Hh * 0.5, Math.hypot(W, Hh) * 0.62);
    vg.addColorStop(0, 'rgba(3,4,10,0)');
    vg.addColorStop(1, 'rgba(3,4,10,0.6)');
    dctx.fillStyle = vg;
    dctx.fillRect(0, 0, W, Hh);
  }

  function clearAccum() {
    actx.globalCompositeOperation = 'source-over';
    actx.globalAlpha = 1;
    actx.fillStyle = GROUND;
    actx.fillRect(0, 0, W, Hh);
  }

  // ---------- drawing into the accumulation layer ----------
  var emberX = [], emberY = [];

  function drawFrame() {
    // (1) fade pass
    actx.globalCompositeOperation = 'source-over';
    actx.globalAlpha = CFG.fadeAlpha;
    actx.fillStyle = GROUND;
    actx.fillRect(0, 0, W, Hh);
    actx.globalCompositeOperation = CFG.blend || 'lighter';

    var maxLen = 0.3 * SHORT;
    for (var gi = 0; gi < groups.length; gi++) {
      var gr = groups[gi];
      var n = gr.n;

      // (2) ribbon through neighbouring lower bobs, 16 colour buckets x 4 alpha bins
      var segs = n - 1;
      for (var j = 0; j < segs; j++) {
        var dx = gr.bx[j + 1] - gr.bx[j], dy = gr.by[j + 1] - gr.by[j];
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len > maxLen) { gr.segBin[j] = 255; continue; }
        var f = 1 / (1 + len / 8);
        gr.segBin[j] = f > 0.6 ? 0 : f > 0.3 ? 1 : f > 0.12 ? 2 : 3;
      }
      actx.lineWidth = gr.ribbonWidth;
      for (var b = 0; b < BUCKETS; b++) {
        var s0 = Math.floor(b * segs / BUCKETS), s1 = Math.floor((b + 1) * segs / BUCKETS);
        if (s1 <= s0) continue;
        actx.strokeStyle = bucketColor[b];
        for (var k = 0; k < 4; k++) {
          var any = false;
          actx.beginPath();
          for (var q = s0; q < s1; q++) {
            if (gr.segBin[q] !== k) continue;
            actx.moveTo(gr.bx[q], gr.by[q]);
            actx.lineTo(gr.bx[q + 1], gr.by[q + 1]);
            any = true;
          }
          if (any) {
            actx.globalAlpha = CFG.ribbonAlpha * gr.bright * ALPHA_BIN_LEVEL[k];
            actx.stroke();
          }
        }
      }

      // (3) trails: previous to current lower bob
      actx.lineWidth = CFG.trailWidth;
      actx.globalAlpha = CFG.trailAlpha * gr.bright;
      for (var tb = 0; tb < BUCKETS; tb++) {
        var i0 = Math.floor(tb * n / BUCKETS), i1 = Math.floor((tb + 1) * n / BUCKETS);
        if (i1 <= i0) continue;
        actx.strokeStyle = bucketColor[tb];
        actx.beginPath();
        for (var p = i0; p < i1; p++) {
          var tx = gr.bx[p] - gr.ox[p], ty = gr.by[p] - gr.oy[p];
          if (tx * tx + ty * ty > maxLen * maxLen) continue;
          actx.moveTo(gr.ox[p], gr.oy[p]);
          actx.lineTo(gr.bx[p], gr.by[p]);
        }
        actx.stroke();
      }

      // (5) embers: lower arm passes over the top
      if (CFG.emberGain > 0) {
        for (var e = 0; e < n; e++) {
          var fl = Math.floor((gr.t2[e] + Math.PI) / TAU);
          if (fl !== gr.flip[e]) {
            gr.flip[e] = fl;
            emberX.push(gr.bx[e]);
            emberY.push(gr.by[e]);
          }
        }
      }
    }

    if (emberX.length) {
      actx.fillStyle = '#ff7a2e';
      if (CFG.emberGlow) {
        actx.globalAlpha = CFG.emberGlow.alpha;
        actx.beginPath();
        for (var g1 = 0; g1 < emberX.length; g1++) {
          actx.moveTo(emberX[g1] + CFG.emberGlow.radius, emberY[g1]);
          actx.arc(emberX[g1], emberY[g1], CFG.emberGlow.radius, 0, TAU);
        }
        actx.fill();
      }
      actx.globalAlpha = CFG.emberGain;
      actx.beginPath();
      var r = (CFG.emberSize || 2) / 2;
      for (var g2 = 0; g2 < emberX.length; g2++) {
        actx.moveTo(emberX[g2] + r, emberY[g2]);
        actx.arc(emberX[g2], emberY[g2], r, 0, TAU);
      }
      actx.fill();
      emberX.length = 0;
      emberY.length = 0;
    }
    // (4) rods into the persistent layer when configured
    if (CFG.rodPersist) drawRods(actx, 1);
    actx.globalAlpha = 1;
    actx.globalCompositeOperation = 'source-over';
  }

  // advance the simulation by a wall-time slice, then draw into the layer
  function advance(frameDt) {
    simCarry += Math.min(frameDt, MAX_FRAME);
    var steps = Math.floor(simCarry / H);
    simCarry -= steps * H;
    for (var gi = 0; gi < groups.length; gi++) {
      var gr = groups[gi];
      gr.ox.set(gr.bx);
      gr.oy.set(gr.by);
      if (steps > 0) stepGroup(gr, steps);
      positions(gr);
    }
    drawFrame();
  }

  function restart(randomAngles) {
    if (randomAngles) {
      startT1 = 2.25 + rng.range(-0.3, 0.3);
      startT2 = 2.60 + rng.range(-0.3, 0.3);
      mirror = rng.next() < 0.5 ? -1 : 1;
    }
    clearAccum();
    releaseGroups();
    simCarry = 0;
    cycleTime = 0;
    for (var t = 0; t < PREWARM; t += 1 / 60) advance(1 / 60);
    cycleTime = PREWARM;
  }

  function init(ctx, size) {
    makeLayers(ctx, size);
    buildGroups();
    restart(false);
    lastNow = performance.now();
  }

  // ---------- rods drawn live on the main canvas ----------
  function drawRods(ctx, vis) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.8;
    ctx.lineJoin = 'round';
    var step = CFG.rodStep || 12;
    for (var gi = 0; gi < groups.length; gi++) {
      var gr = groups[gi];
      ctx.globalAlpha = CFG.rodAlpha * gr.bright * vis;
      for (var b = 0; b < BUCKETS; b++) {
        var i0 = Math.floor(b * gr.n / BUCKETS), i1 = Math.floor((b + 1) * gr.n / BUCKETS);
        var start = Math.ceil(i0 / step) * step;
        if (start >= i1) continue;
        ctx.strokeStyle = bucketColor[b];
        ctx.beginPath();
        for (var i = start; i < i1; i += step) {
          ctx.moveTo(gr.px, gr.py);
          ctx.lineTo(gr.ex[i], gr.ey[i]);
          ctx.lineTo(gr.bx[i], gr.by[i]);
        }
        ctx.stroke();
      }
      // hinge
      ctx.globalAlpha = 0.55 * gr.bright * vis;
      ctx.fillStyle = '#dff6ff';
      ctx.beginPath();
      ctx.arc(gr.px, gr.py, 2.2, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      init(ctx, size);
    },
    draw: function (ctx, size) {
      if (!accum || accum.width !== ctx.canvas.width || accum.height !== ctx.canvas.height ||
          W !== size.width || Hh !== size.height) {
        init(ctx, size);
      }
      var now = performance.now();
      var frameDt = Math.min((now - lastNow) / 1000, MAX_FRAME);
      if (!(frameDt > 0)) frameDt = 0;
      lastNow = now;

      cycleTime += frameDt;
      if (cycleTime >= CYCLE + FADE_OUT) restart(true);
      advance(frameDt);

      var vis = 1;
      if (cycleTime > CYCLE) vis = Math.max(0, 1 - (cycleTime - CYCLE) / FADE_OUT);

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.globalAlpha = vis;
      ctx.drawImage(accum, 0, 0, size.width, size.height);
      ctx.globalAlpha = 1;
      if (vis > 0 && !CFG.rodPersist) drawRods(ctx, vis);
      ctx.drawImage(decor, 0, 0, size.width, size.height);
    }
  });

  window.addEventListener('keydown', function (ev) {
    if ((ev.key === 'r' || ev.key === 'R') && accum) restart(true);
  });
})();
