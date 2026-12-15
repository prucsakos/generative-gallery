/* The Oar Sheds Paired Whirlpools of Cold Light Across the Fjord.
   Regularized point vortices shed in pairs by two circling blades advect
   thousands of tracer streaks, colored by speed and by the sense of spin.
   Runs through Gallery.animate from ../shared.js. */
(function () {
  'use strict';

  var cfg = {
    seed: 3,
    EMITTERS: [
      { path: 'circle', r: 0.30, w: 0.60, shed: 'pair', interval: 0.60 },
      { path: 'circle', r: 0.15, w: -0.90, shed: 'pair', interval: 0.40 }
    ],
    U: [0, 0],
    GAMMA: 0.075, DELTA: 0.035, OFFSET: 0.040, HALFLIFE: 6, MAXV: 22,
    // draw order: deep layer first (slower, wider, half brightness), then surface
    LAYERS: [
      { n: 2400, scale: 0.55, lw: 2.2, bright: 0.5 },
      { n: 3600, scale: 1, lw: 1.1, bright: 1 }
    ],
    FADE: 0.055, ACCENT: 1, PULSE: 0.35
  };
  var Gal = window.Gallery || null;
  var canvas = document.querySelector('.piece-canvas');
  if (!canvas) return;

  var TAU = Math.PI * 2;
  var INV2PI = 1 / TAU;
  var SUB = 1 / 120;
  var BG = '#03070c';
  var TEAL = ['#0b3b4a', '#12808a', '#2fd0c0', '#7fead8', '#c4fbf0', '#eaffff'];
  var EMBER = ['#5a2408', '#a04a12', '#d9731f', '#ffb057', '#ffd595', '#fff0d2'];
  var RAMPS = [TEAL, EMBER];

  // ---- config ---------------------------------------------------------------
  var EMITTERS = cfg.EMITTERS || [];
  var U = cfg.U || [0, 0];
  var GAMMA = cfg.GAMMA || 0.085;
  var DELTA = cfg.DELTA || 0.035;
  var OFFSET = cfg.OFFSET || 0.04;
  var HALFLIFE = cfg.HALFLIFE || 5;
  var MAXV = Math.max(1, cfg.MAXV || 16);
  var FADE = cfg.FADE || 0.06;
  var ACCENT = cfg.ACCENT ? 1 : 0;
  var PULSE = cfg.PULSE || 0;
  // layers are listed in draw order (deep layer first)
  var LAYERS = cfg.LAYERS || [{ n: 5000, scale: 1, lw: 1.1, bright: 1 }];
  var NTR = 0;
  for (var li0 = 0; li0 < LAYERS.length; li0++) NTR += LAYERS[li0].n;

  // ---- random ---------------------------------------------------------------
  var seed = (Gal && typeof Gal.seedFromUrl === 'function') ? Gal.seedFromUrl(cfg.seed || 1) : (cfg.seed || 1);
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeRandom() {
    if (Gal && typeof Gal.createRandom === 'function') {
      var r = Gal.createRandom(seed);
      if (r && typeof r.next === 'function') return function () { return r.next(); };
    }
    return mulberry32(seed);
  }
  var rnd = makeRandom();

  // ---- state ----------------------------------------------------------------
  var VX = new Float64Array(MAXV), VY = new Float64Array(MAXV), VG = new Float64Array(MAXV);
  var VUX = new Float64Array(MAXV), VUY = new Float64Array(MAXV);
  var nv = 0;
  var T = new Float32Array(NTR * 6); // x, y, px, py, age, life
  var W = 0, H = 0, S = 1, built = false;
  var gpx, D2, off, Ux, Uy, vref, killG, margin, glowR, spawnR;
  var simT = 0, acc = 0, lastNow = 0;
  var buf = null, bctx = null, vig = null;
  var emState = [];

  // ---- vortices -------------------------------------------------------------
  function addVortex(x, y, g) {
    var idx;
    if (nv < MAXV) idx = nv++;
    else {
      idx = 0;
      var weakest = Infinity;
      for (var i = 0; i < nv; i++) {
        var a = Math.abs(VG[i]);
        if (a < weakest) { weakest = a; idx = i; }
      }
    }
    VX[idx] = x; VY[idx] = y; VG[idx] = g;
  }

  function pathPos(e, t) {
    var cx = W / 2, cy = H / 2;
    if (e.path === 'eight') return [cx + e.ax * S * Math.cos(e.wx * t), cy + e.ay * S * Math.sin(e.wy * t)];
    if (e.path === 'circle') {
      var ang = (e.a0 || 0) + e.w * t;
      return [cx + e.r * S * Math.cos(ang), cy + e.r * S * Math.sin(ang)];
    }
    return [e.fx * W, e.fy * H];
  }

  function shed(e, st, t) {
    var g0 = gpx * (1 + PULSE * Math.sin(TAU * 0.5 * t));
    var p = pathPos(e, t);
    var nx, ny, len;
    if (e.shed === 'pair') {
      var q1 = pathPos(e, t - 0.01), q2 = pathPos(e, t + 0.01);
      var vx = q2[0] - q1[0], vy = q2[1] - q1[1];
      len = Math.sqrt(vx * vx + vy * vy);
      if (len > 1e-6) { nx = -vy / len; ny = vx / len; } else { nx = 0; ny = 1; }
      addVortex(p[0] + nx * off, p[1] + ny * off, g0);
      addVortex(p[0] - nx * off, p[1] - ny * off, -g0);
    } else {
      len = Math.sqrt(Ux * Ux + Uy * Uy);
      if (len > 1e-6) { nx = -Uy / len; ny = Ux / len; } else { nx = 0; ny = 1; }
      var s = st.side;
      // rows placed so the street self-propels with the current (downstream)
      addVortex(p[0] + nx * s * off, p[1] + ny * s * off, s * g0);
      st.side = -s;
    }
  }

  function stepVortices(h) {
    simT += h;
    for (var k = 0; k < EMITTERS.length; k++) {
      var e = EMITTERS[k], st = emState[k];
      while (simT >= st.next) { shed(e, st, st.next); st.next += e.interval; }
    }
    var i, j;
    for (i = 0; i < nv; i++) {
      var xi = VX[i], yi = VY[i], ax = 0, ay = 0;
      for (j = 0; j < nv; j++) {
        if (j === i) continue;
        var dx = xi - VX[j], dy = yi - VY[j];
        var q = VG[j] / (dx * dx + dy * dy + D2);
        ax -= dy * q; ay += dx * q;
      }
      VUX[i] = ax * INV2PI + Ux;
      VUY[i] = ay * INV2PI + Uy;
    }
    var decay = Math.pow(0.5, h / HALFLIFE);
    var m = 0;
    for (i = 0; i < nv; i++) {
      var x = VX[i] + VUX[i] * h, y = VY[i] + VUY[i] * h, g = VG[i] * decay;
      if (Math.abs(g) < killG || x < -margin || x > W + margin || y < -margin || y > H + margin) continue;
      VX[m] = x; VY[m] = y; VG[m] = g; m++;
    }
    nv = m;
  }

  // ---- tracers --------------------------------------------------------------
  function respawn(o) {
    var x, y;
    if (nv > 0 && rnd() < 0.6) {
      var j = (rnd() * nv) | 0, a = rnd() * TAU, r = Math.sqrt(rnd()) * spawnR;
      x = VX[j] + Math.cos(a) * r; y = VY[j] + Math.sin(a) * r;
      if (x < 0 || x > W || y < 0 || y > H) { x = rnd() * W; y = rnd() * H; }
    } else { x = rnd() * W; y = rnd() * H; }
    T[o] = x; T[o + 1] = y; T[o + 2] = x; T[o + 3] = y;
    T[o + 4] = 0; T[o + 5] = 2 + 4 * rnd();
  }

  function stepTracers(h, draw) {
    var paths = null, used = null;
    if (draw) {
      paths = []; used = [];
      for (var p = 0; p < LAYERS.length * 12; p++) { paths.push(new Path2D()); used.push(0); }
    }
    var base = 0;
    for (var li = 0; li < LAYERS.length; li++) {
      var L = LAYERS[li], sc = L.scale, end = base + L.n;
      for (var i = base; i < end; i++) {
        var o = i * 6, x = T[o], y = T[o + 1];
        var ux = 0, uy = 0, w = 0;
        for (var j = 0; j < nv; j++) {
          var dx = x - VX[j], dy = y - VY[j];
          var q = VG[j] / (dx * dx + dy * dy + D2);
          ux -= dy * q; uy += dx * q; w += q;
        }
        ux = ux * INV2PI + Ux; uy = uy * INV2PI + Uy;
        var nx = x + ux * sc * h, ny = y + uy * sc * h;
        var age = T[o + 4] + h, life = T[o + 5];
        if (age >= life || nx < 0 || nx > W || ny < 0 || ny > H || nx !== nx || ny !== ny) { respawn(o); continue; }
        T[o] = nx; T[o + 1] = ny; T[o + 2] = x; T[o + 3] = y; T[o + 4] = age;
        if (!draw) continue;
        var env = Math.sin(Math.PI * age / life);
        var lv = Math.sqrt(ux * ux + uy * uy) / vref;
        lv = (lv >= 1 ? 1 : Math.pow(lv, 0.75)) * env;
        var b = (lv * 6) | 0; if (b > 5) b = 5;
        var idx = (li * 2 + (ACCENT && w > 0 ? 1 : 0)) * 6 + b;
        paths[idx].moveTo(x, y); paths[idx].lineTo(nx, ny); used[idx] = 1;
      }
      base = end;
    }
    if (!draw) return;
    bctx.globalCompositeOperation = 'lighter';
    bctx.lineCap = 'round';
    for (var l2 = 0; l2 < LAYERS.length; l2++) {
      bctx.lineWidth = LAYERS[l2].lw;
      var bright = LAYERS[l2].bright;
      for (var hue = 0; hue < 2; hue++) {
        for (var bb = 0; bb < 6; bb++) {
          var k = (l2 * 2 + hue) * 6 + bb;
          if (!used[k]) continue;
          bctx.strokeStyle = RAMPS[hue][bb];
          bctx.globalAlpha = (0.10 + 0.048 * bb) * bright;
          bctx.stroke(paths[k]);
        }
      }
    }
    bctx.globalAlpha = 1;
    bctx.globalCompositeOperation = 'source-over';
  }

  function fade(h) {
    // FADE is per 1/60 s frame; normalized so slow frames don't over-brighten
    var a = 1 - Math.pow(1 - FADE, h * 60);
    bctx.globalCompositeOperation = 'source-over';
    bctx.globalAlpha = 1;
    bctx.fillStyle = 'rgba(3, 7, 12, ' + a.toFixed(4) + ')';
    bctx.fillRect(0, 0, W, H);
  }

  // ---- build / frame --------------------------------------------------------
  function build(w, h) {
    W = w; H = h; S = Math.max(1, Math.min(w, h));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    buf = document.createElement('canvas');
    buf.width = Math.max(1, Math.round(w * dpr));
    buf.height = Math.max(1, Math.round(h * dpr));
    bctx = buf.getContext('2d');
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.fillStyle = BG;
    bctx.fillRect(0, 0, w, h);

    vig = document.createElement('canvas');
    vig.width = buf.width; vig.height = buf.height;
    var vctx = vig.getContext('2d');
    vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var R = Math.sqrt(w * w + h * h) / 2;
    var vg = vctx.createRadialGradient(w / 2, h / 2, R * 0.35, w / 2, h / 2, R);
    vg.addColorStop(0, 'rgba(0, 2, 6, 0)');
    vg.addColorStop(1, 'rgba(0, 2, 6, 0.62)');
    vctx.fillStyle = vg;
    vctx.fillRect(0, 0, w, h);

    gpx = GAMMA * S * S;
    var dpx = DELTA * S;
    D2 = dpx * dpx;
    off = OFFSET * S;
    Ux = U[0] * S; Uy = U[1] * S;
    vref = gpx / (4 * Math.PI * dpx);
    killG = 0.06 * gpx;
    margin = 0.15 * S;
    glowR = 0.05 * S;
    spawnR = 0.12 * S;

    rnd = makeRandom();
    nv = 0; simT = 0; acc = 0;
    emState = [];
    for (var k = 0; k < EMITTERS.length; k++) emState.push({ next: EMITTERS[k].phase || 0, side: 1 });
    for (var i = 0; i < NTR; i++) {
      var o = i * 6;
      respawn(o);
      T[o] = rnd() * W; T[o + 1] = rnd() * H; T[o + 2] = T[o]; T[o + 3] = T[o + 1];
      T[o + 4] = rnd() * T[o + 5];
    }

    // fast start: 150 silent steps, then 40 drawn steps
    var hp = 1 / 50, n;
    for (n = 0; n < 150; n++) { advanceVortices(hp); stepTracers(hp, false); }
    for (n = 0; n < 40; n++) { advanceVortices(hp); fade(hp); stepTracers(hp, true); }
    built = true;
  }

  function advanceVortices(h) {
    var n = Math.max(1, Math.ceil(h / SUB - 1e-9));
    for (var i = 0; i < n; i++) stepVortices(h / n);
  }

  function frameSeconds(dt) {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var pd = lastNow ? (now - lastNow) / 1000 : 1 / 60;
    lastNow = now;
    var d = (typeof dt === 'number' && isFinite(dt) && dt >= 0) ? (dt > 0.25 ? dt / 1000 : dt) : pd;
    return Math.min(d, 0.25);
  }

  function paint(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(buf, 0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < nv; i++) {
      var a = Math.min(1, Math.abs(VG[i]) / gpx) * 0.22;
      if (a < 0.004) continue;
      var c = (ACCENT && VG[i] > 0) ? '255, 176, 87' : '127, 234, 216';
      var x = VX[i], y = VY[i];
      var gr = ctx.createRadialGradient(x, y, 0, x, y, glowR);
      gr.addColorStop(0, 'rgba(' + c + ', ' + a.toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + c + ', 0)');
      ctx.fillStyle = gr;
      ctx.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(vig, 0, 0, W, H);
    ctx.restore();
  }

  function sizeOf(size) {
    var w = size && size.width, h = size && size.height;
    if (!(w > 0 && h > 0)) { w = canvas.clientWidth; h = canvas.clientHeight; }
    return [w, h];
  }

  function setup(ctx, size) {
    var s = sizeOf(size);
    if (!(s[0] > 0 && s[1] > 0)) return;
    build(s[0], s[1]);
    lastNow = 0;
    paint(ctx);
  }

  function draw(ctx, size, dt) {
    var s = sizeOf(size);
    if (!(s[0] > 0 && s[1] > 0)) return;
    if (!built || s[0] !== W || s[1] !== H) build(s[0], s[1]);
    var d = frameSeconds(dt);
    if (d > 0) {
      acc += d;
      var n = 0;
      while (acc >= SUB && n < 4) { stepVortices(SUB); acc -= SUB; n++; }
      if (acc > SUB) acc = SUB;
      var ht = Math.min(d, 1 / 30);
      fade(ht);
      stepTracers(ht, true);
    }
    paint(ctx);
  }

  if (Gal && typeof Gal.animate === 'function') {
    Gal.animate({ canvas: canvas, setup: setup, draw: draw, cycle: 300 });
  } else {
    // minimal fallback if shared.js is unavailable
    var ctx2 = canvas.getContext('2d');
    var loop = function () {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.round(r.width) || window.innerWidth, h = Math.round(r.height) || window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      }
      ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx2, { width: w, height: h });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
})();
