/* Outrunning the Sound of Their Own Bells.
   Doppler wavefronts: moving emitters shed expanding rings in bursts, at exactly
   the wave speed, so every ring piles onto one bright wall at the bow.
   Runs through Gallery.animate (../shared.js). */
(function () {
  'use strict';
  var G = window.Gallery;
  var C = {
    seed: 303,
    emitters: [
      { a: 0.34, b: 0.20, dir: 1, phase: 0, layer: 0 },
      { a: 0.34, b: 0.20, dir: 1, phase: Math.PI, layer: 0 },
      { a: 0.42, b: 0.42, dir: -1, phase: Math.PI / 2, layer: 1 },
      { a: 0.42, b: 0.42, dir: -1, phase: Math.PI * 1.5, layer: 1 }
    ],
    mach: 1.0,
    emitInterval: 0.09,
    ringLife: 6.5,
    burstOn: 5,
    burstOff: 4,
    trailFade: 0.14,
    lineWidth: 1.1,
    emberEvery: 5,
    gain: 0.6
  };
  var canvas = document.querySelector('.piece-canvas');
  if (!G || !canvas) return;

  var TAU = Gallery.TAU;
  var GROUND_CSS = '#05060d';
  var SILVER = [223, 230, 240];
  var EMBER = [255, 90, 42];
  var STOPS = [
    [-1, EMBER],
    [-0.5, [255, 179, 71]],
    [0, SILVER],
    [1, [111, 227, 255]]
  ];
  var NC = 8;            // colour buckets
  var NA = 6;            // alpha buckets
  var SEGS = 8;          // arc segments per ring
  var MAX_RINGS = 900;
  var C_FACTOR = 0.16;   // near-layer wave speed, in S per second
  var FAR_SPEED = 0.6;
  var LAYER_ALPHA = [1, 0.45];
  var LAYER_WIDTH = [1, 0.6];

  var mach = C.mach || 0.8;
  var interval = C.emitInterval || 0.1;
  var life = C.ringLife || 6;
  var burstOn = Math.max(1, C.burstOn || 1);
  var burstOff = Math.max(0, C.burstOff || 0);
  var emberEvery = C.emberEvery || 0;
  var trailFade = C.trailFade == null ? 0.2 : C.trailFade;
  var lineWidth = C.lineWidth || 1;
  var gain = C.gain == null ? 1 : C.gain;
  var specs = C.emitters || [];

  function mixC(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function colorAt(d) {
    for (var i = 0; i < STOPS.length - 1; i++) {
      var s0 = STOPS[i], s1 = STOPS[i + 1];
      if (d <= s1[0]) return mixC(s0[1], s1[1], (d - s0[0]) / (s1[0] - s0[0]));
    }
    return STOPS[STOPS.length - 1][1].slice();
  }
  function rgba(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a.toFixed(3) + ')';
  }

  // Precomputed stroke styles: styles[layer][colourBucket * NA + alphaBucket], accents[layer][alphaBucket].
  var styles = [[], []];
  var accents = [[], []];
  for (var L = 0; L < 2; L++) {
    for (var ci = 0; ci < NC; ci++) {
      var col = colorAt(-1 + (ci + 0.5) * 2 / NC);
      if (L === 1) col = mixC(col, SILVER, 0.4);
      for (var ai = 0; ai < NA; ai++) {
        styles[L][ci * NA + ai] = rgba(col, Math.min(1, (ai + 0.5) / NA * LAYER_ALPHA[L] * gain));
      }
    }
    var emb = L === 1 ? mixC(EMBER, SILVER, 0.4) : EMBER;
    for (var aj = 0; aj < NA; aj++) {
      accents[L][aj] = rgba(emb, Math.min(1, (aj + 0.5) / NA * LAYER_ALPHA[L] * gain * 1.3));
    }
  }

  var seed = G.seedFromUrl(C.seed || 1);
  var W = 0, H = 0, S = 1, dpr = 1;
  var accum = null, actx = null, stat = null;
  var rings = [], emitters = [], simT = 0, lastNow = 0;
  var lastSets = [], trailGain = 1;

  function center(t) {
    var ph = TAU * t / 40;
    return { x: W / 2 + 0.01 * S * Math.sin(ph), y: H / 2 + 0.01 * S * Math.cos(ph * 1.3) };
  }
  function layerC(layer) { return C_FACTOR * S * (layer === 1 ? FAR_SPEED : 1); }

  function place(e, t) {
    var ctr = center(t);
    var cu = Math.cos(e.u), su = Math.sin(e.u);
    e.x = ctr.x + e.a * cu;
    e.y = ctr.y + e.b * su;
    e.heading = Math.atan2(e.dir * e.b * cu, -e.dir * e.a * su);
  }

  function makeEmitters() {
    emitters = specs.map(function (s) {
      var e = { a: s.a * S, b: (s.b == null ? s.a : s.b) * S, dir: s.dir || 1, u: s.phase || 0,
        layer: s.layer || 0, acc: 0, slot: 0, emitted: 0, x: 0, y: 0, heading: 0 };
      place(e, 0);
      return e;
    });
  }

  function emit(e, t) {
    if (e.slot % (burstOn + burstOff) < burstOn) {
      var accent = emberEvery > 0 && e.emitted % emberEvery === 0;
      rings.push({ x: e.x, y: e.y, t0: t, h: e.heading, layer: e.layer, accent: accent });
      e.emitted++;
      if (rings.length > MAX_RINGS) rings.shift();
    }
    e.slot++;
  }

  function advance(dt) {
    var t = simT + dt;
    for (var i = 0; i < emitters.length; i++) {
      var e = emitters[i];
      var su = Math.sin(e.u), cu = Math.cos(e.u);
      var dpdu = Math.sqrt(e.a * e.a * su * su + e.b * e.b * cu * cu) || 1;
      e.u += e.dir * mach * layerC(e.layer) * dt / dpdu;
      place(e, t);
      e.acc += dt;
      while (e.acc >= interval) { e.acc -= interval; emit(e, t); }
    }
    simT = t;
    var k = 0;
    while (k < rings.length && simT - rings[k].t0 >= life) k++;
    if (k) rings.splice(0, k);
  }

  function drawRings() {
    actx.globalCompositeOperation = 'source-over';
    actx.globalAlpha = 1;
    actx.fillStyle = 'rgba(5,6,13,' + trailFade + ')';
    actx.fillRect(0, 0, W, H);
    actx.globalCompositeOperation = 'lighter';
    var sets = [];
    for (var layer = 1; layer >= 0; layer--) {
      var paths = [], accPaths = [], any = false;
      var c = layerC(layer);
      for (var i = 0; i < rings.length; i++) {
        var R = rings[i];
        if (R.layer !== layer) continue;
        var age = simT - R.t0, r = c * age;
        if (r < 0.5 || age >= life) continue;
        if (R.x + r < 0 || R.x - r > W || R.y + r < 0 || R.y - r > H) continue;
        var al = Math.pow(1 - age / life, 1.5);
        var ai = Math.min(NA - 1, Math.floor(al * NA));
        any = true;
        if (R.accent) {
          var ap = accPaths[ai] || (accPaths[ai] = new Path2D());
          ap.moveTo(R.x + r, R.y);
          ap.arc(R.x, R.y, r, 0, TAU);
          continue;
        }
        for (var k = 0; k < SEGS; k++) {
          var a0 = k * TAU / SEGS, a1 = a0 + TAU / SEGS;
          var d = Math.cos(a0 + TAU / (SEGS * 2) - R.h);
          var ci = Math.min(NC - 1, Math.floor((d + 1) * 0.5 * NC));
          var idx = ci * NA + ai;
          var p = paths[idx] || (paths[idx] = new Path2D());
          p.moveTo(R.x + r * Math.cos(a0), R.y + r * Math.sin(a0));
          p.arc(R.x, R.y, r, a0, a1);
        }
      }
      if (any) sets.push({ layer: layer, paths: paths, accPaths: accPaths });
    }
    lastSets = sets;
    actx.globalAlpha = trailGain;
    strokeSets(actx, sets);
    actx.globalAlpha = 1;
    actx.globalCompositeOperation = 'source-over';
  }

  function strokeSets(target, sets) {
    for (var s = 0; s < sets.length; s++) {
      var set = sets[s], layer = set.layer;
      target.lineWidth = lineWidth * LAYER_WIDTH[layer];
      for (var j = 0; j < set.paths.length; j++) {
        if (!set.paths[j]) continue;
        target.strokeStyle = styles[layer][j];
        target.stroke(set.paths[j]);
      }
      target.lineWidth = lineWidth * LAYER_WIDTH[layer] * 2.5;
      for (var m = 0; m < set.accPaths.length; m++) {
        if (!set.accPaths[m]) continue;
        target.strokeStyle = accents[layer][m];
        target.stroke(set.accPaths[m]);
      }
    }
  }

  // Scale the accumulated trail so its steady-state haze stays well below white at any canvas size.
  function computeTrailGain() {
    var cover = 0;
    for (var i = 0; i < emitters.length; i++) {
      var e = emitters[i];
      var duty = burstOn / (burstOn + burstOff);
      cover += lineWidth * LAYER_WIDTH[e.layer] * duty * LAYER_ALPHA[e.layer] / (interval * layerC(e.layer));
    }
    var haze = cover * 0.4 * gain / Math.max(0.01, trailFade);
    trailGain = haze > 0 ? Math.min(1, 0.3 / haze) : 1;
  }

  function drawGlyphs(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < emitters.length; i++) {
      var e = emitters[i];
      var far = e.layer === 1, k = far ? 0.55 : 1;
      var R = 0.012 * S * (far ? 0.75 : 1);
      var tail = 0.05 * S * Math.min(2, mach) * (far ? 0.6 : 1);
      var tx = e.x - Math.cos(e.heading) * tail, ty = e.y - Math.sin(e.heading) * tail;
      var lg = ctx.createLinearGradient(e.x, e.y, tx, ty);
      lg.addColorStop(0, 'rgba(223,230,240,' + (0.5 * k).toFixed(3) + ')');
      lg.addColorStop(1, 'rgba(255,179,71,0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = Math.max(1, R * 0.35);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      var rg = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, R);
      rg.addColorStop(0, 'rgba(255,255,255,' + (0.9 * k).toFixed(3) + ')');
      rg.addColorStop(0.3, 'rgba(111,227,255,' + (0.45 * k).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(111,227,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(e.x - R, e.y - R, R * 2, R * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function offscreen() {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * dpr));
    c.height = Math.max(1, Math.round(H * dpr));
    var x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas: c, ctx: x };
  }

  function buildStatic() {
    var o = offscreen(), s = o.ctx;
    var rnd = G.createRandom(seed);
    for (var i = 0; i < 300; i++) {
      var sz = rnd.range(0.6, 1.6);
      s.fillStyle = 'rgba(223,230,240,' + rnd.range(0.04, 0.16).toFixed(3) + ')';
      s.fillRect(rnd.range(0, W), rnd.range(0, H), sz, sz);
    }
    s.strokeStyle = 'rgba(223,230,240,0.05)';
    s.lineWidth = 1;
    specs.forEach(function (sp) {
      s.beginPath();
      s.ellipse(W / 2, H / 2, sp.a * S, (sp.b == null ? sp.a : sp.b) * S, 0, 0, TAU);
      s.stroke();
    });
    var g = s.createRadialGradient(W / 2, H / 2, S * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, 'rgba(5,6,13,0)');
    g.addColorStop(1, 'rgba(2,3,8,0.7)');
    s.fillStyle = g;
    s.fillRect(0, 0, W, H);
    stat = o.canvas;
  }

  function rebuild(w, h) {
    W = w; H = h; S = Math.min(W, H);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var o = offscreen();
    accum = o.canvas; actx = o.ctx;
    actx.fillStyle = GROUND_CSS;
    actx.fillRect(0, 0, W, H);
    buildStatic();
    rings = []; simT = 0;
    makeEmitters();
    computeTrailGain();
    // Pre-simulate a full ring lifetime; draw the last 0.4 s so trails exist on frame one.
    var step = 1 / 60, n = Math.ceil(life / step), drawFrom = n - 24;
    for (var i = 0; i < n; i++) {
      advance(step);
      if (i >= drawFrom) drawRings();
    }
  }

  Gallery.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      G.fillBackground(ctx, size, GROUND_CSS);
      if (size.width > 2 && size.height > 2) rebuild(size.width, size.height);
    },
    draw: function (ctx, size, dtIn) {
      var w = size.width, h = size.height;
      if (!(w > 2 && h > 2)) return;
      if (w !== W || h !== H || !accum) rebuild(w, h);
      var now = performance.now();
      var dt;
      if (typeof dtIn === 'number' && isFinite(dtIn)) dt = dtIn > 0.5 ? dtIn / 1000 : dtIn;
      else dt = lastNow ? (now - lastNow) / 1000 : 1 / 60;
      lastNow = now;
      dt = Math.min(0.05, Math.max(0, dt));
      if (dt > 0) {
        advance(dt);
        drawRings();
      }
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(accum, 0, 0, W, H);
      // Crisp, non-accumulating pass so lines and cone edges sit above the trail haze.
      ctx.globalCompositeOperation = 'lighter';
      strokeSets(ctx, lastSets);
      drawGlyphs(ctx);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(stat, 0, 0, W, H);
      ctx.restore();
    }
  });
})();
