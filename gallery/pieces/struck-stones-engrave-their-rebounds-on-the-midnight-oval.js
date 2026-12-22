/* Struck Stones Engrave Their Rebounds on the Midnight Oval.
   Elliptical dynamical billiards: stones are struck in every direction from a point that
   traces a figure eight through both foci, each rebound is solved in closed form as one
   chord hop, and the chords are accumulated as glowing envelopes (nested ovals and a
   hyperbolic sheaf). Self-contained; runs through Gallery.animate from ../shared.js. */
(function () {
  'use strict';

  var CFG = {
    SEED: 1101, ECC: 0.62, N: 180, N_BACK: 0, FAN_DEG: 360, AIM_P: 60, RATE: 40, LIFE: 60,
    TAU: 2.4, LW: 0.7, ALPHA: 0.011, EX: 1.0, EY: 0.35, FY: 2, P: 16,
    HUB_R: 0, HUB_ORBIT: 0, HUB_P: 30, LAYERS: 1, PULSE: 0, SPARK: 0.25, EMBER: 0.12
  };

  var G = window.Gallery || null;
  var TWO_PI = Gallery.TAU;
  var FAN = CFG.FAN_DEG * Math.PI / 180;
  var COLORS = ['#6fd6ff', '#a9c8ff', '#f2f0e6', '#f6c9c0', '#ff7a5c', '#ffb35a'];
  var COOL_MAP = [0, 1, 2, 0, 1, 2, 3];
  var INDIGO = '#3a4bd0';
  var AMBER = '#ffb35a';
  var MAX_HOPS = 6000;
  var FLUSH_LEN = 600;      // 150 segments per stroke so crossings still add up
  var FADE_STEP = 0.06;     // apply decay in steps big enough to survive 8-bit rounding
  var WARM_SECONDS = 0.6;
  var SUB_DT = 1 / 60;

  function mulberry32(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var seed = CFG.SEED;
  try { if (G && typeof G.seedFromUrl === 'function') seed = G.seedFromUrl(CFG.SEED); } catch (e) { seed = CFG.SEED; }
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var S = null;

  function makeLayer(back, n) {
    return {
      back: back, n: n,
      rateMul: back ? 0.5 : 1,
      lw: back ? 2.2 * CFG.LW : CFG.LW,
      alpha: back ? 0.4 * CFG.ALPHA : CFG.ALPHA,
      colors: back ? [INDIGO] : COLORS,
      segs: back ? [[]] : [[], [], [], [], [], []],
      x: new Float64Array(n), y: new Float64Array(n),
      dx: new Float64Array(n), dy: new Float64Array(n),
      age: new Int32Array(n), owe: new Float64Array(n), wait: new Uint8Array(n)
    };
  }

  function build(W, H, dpr) {
    var k1 = Math.sqrt(1 - CFG.ECC * CFG.ECC);
    var a = 0.46 * Math.min(W, 1.45 * H);
    a = Math.min(a, 0.47 * H / k1); // keep the minor axis on screen for round rinks
    var b = a * k1, c = a * CFG.ECC;

    var acc = document.createElement('canvas');
    acc.width = Math.max(1, Math.round(W * dpr));
    acc.height = Math.max(1, Math.round(H * dpr));
    var actx = acc.getContext('2d');
    actx.setTransform(dpr, 0, 0, dpr, acc.width / 2, acc.height / 2);
    actx.lineCap = 'round';

    var bloom = document.createElement('canvas');
    bloom.width = Math.max(1, Math.round(acc.width / 4));
    bloom.height = Math.max(1, Math.round(acc.height / 4));
    var bctx = bloom.getContext('2d');
    bctx.imageSmoothingEnabled = true;

    S = {
      W: W, H: H, dpr: dpr, a: a, b: b, c: c, a2: a * a, b2: b * b,
      acc: acc, actx: actx, bloom: bloom, bctx: bctx,
      rng: mulberry32(seed), t: 0, lastBeat: 0, pulseK: 1, fadeDebt: 0,
      glow: [0, 0], near: [0, 0], hopsStep: 0, sparks: [],
      hub: { x: 0, y: 0, r: CFG.HUB_R * b },
      layers: []
    };
    if (CFG.LAYERS >= 2) S.layers.push(makeLayer(true, CFG.N_BACK || CFG.N));
    S.layers.push(makeLayer(false, CFG.N));
    updateHub();

    for (var li = 0; li < S.layers.length; li++) {
      var L = S.layers[li];
      for (var i = 0; i < L.n; i++) {
        launch(L, i);
        if (CFG.PULSE > 0) L.owe[i] = 0;
        else { L.age[i] = Math.floor(S.rng() * CFG.LIFE); L.owe[i] = S.rng(); }
      }
    }

    var steps = Math.round(WARM_SECONDS / SUB_DT);
    if (reduced) steps += Math.round(3 / SUB_DT);
    for (var s = 0; s < steps; s++) step(SUB_DT);
  }

  function updateHub() {
    if (CFG.HUB_R > 0) {
      var ha = TWO_PI * S.t / CFG.HUB_P;
      S.hub.x = CFG.HUB_ORBIT * S.c * Math.cos(ha);
      S.hub.y = CFG.HUB_ORBIT * S.c * Math.sin(ha);
    }
  }

  function launch(L, i) {
    var sign = L.back ? -1 : 1;
    var ph = TWO_PI * S.t / CFG.P;
    var ex = sign * CFG.EX * S.c * Math.cos(ph);
    var ey = sign * CFG.EY * S.b * Math.sin(CFG.FY * ph);
    if (S.hub.r > 0) {
      var hx = ex - S.hub.x, hy = ey - S.hub.y, hd = Math.sqrt(hx * hx + hy * hy);
      var rr = S.hub.r * 1.02;
      if (hd < rr) {
        if (hd < 1e-9) { hx = 1; hy = 0; hd = 1; }
        ex = S.hub.x + hx * rr / hd; ey = S.hub.y + hy * rr / hd;
      }
    }
    var C = ex * ex / S.a2 + ey * ey / S.b2;
    if (C >= 0.995) { var sc = Math.sqrt(0.995 / C); ex *= sc; ey *= sc; }
    var ang = TWO_PI * S.t / CFG.AIM_P + FAN * (i / L.n - 0.5) + (S.rng() - 0.5) * 0.02;
    L.x[i] = ex; L.y[i] = ey;
    L.dx[i] = Math.cos(ang); L.dy[i] = Math.sin(ang);
    L.age[i] = 0; L.wait[i] = 0;
  }

  function flushBucket(L, bi) {
    var arr = L.segs[bi];
    if (!arr.length) return;
    var x = S.actx;
    x.globalAlpha = Math.min(1, L.alpha * S.pulseK);
    x.strokeStyle = L.colors[bi];
    x.lineWidth = L.lw;
    x.beginPath();
    for (var j = 0; j < arr.length; j += 4) { x.moveTo(arr[j], arr[j + 1]); x.lineTo(arr[j + 2], arr[j + 3]); }
    x.stroke();
    arr.length = 0;
  }

  function flushSparks() {
    var arr = S.sparks;
    if (!arr.length || CFG.SPARK <= 0) { arr.length = 0; return; }
    var x = S.actx;
    x.save();
    x.globalCompositeOperation = 'source-over'; // beads saturate to amber, not to white
    x.globalAlpha = Math.min(1, CFG.SPARK * S.pulseK);
    x.fillStyle = AMBER;
    x.beginPath();
    for (var j = 0; j < arr.length; j += 2) x.rect(arr[j] - 0.6, arr[j + 1] - 0.6, 1.2, 1.2);
    x.fill();
    x.restore();
    arr.length = 0;
  }

  function nearFocus(px, py, qx, qy, fx, r2) {
    var vx = qx - px, vy = qy - py, wx = fx - px, wy = -py;
    var vv = vx * vx + vy * vy;
    var u = vv > 0 ? (wx * vx + wy * vy) / vv : 0;
    if (u < 0) u = 0; else if (u > 1) u = 1;
    var ox = px + u * vx - fx, oy = py + u * vy;
    return ox * ox + oy * oy <= r2;
  }

  function hop(L, i) {
    var a2 = S.a2, b2 = S.b2;
    var px = L.x[i], py = L.y[i], dx = L.dx[i], dy = L.dy[i];
    var A = dx * dx / a2 + dy * dy / b2;
    var B = 2 * (px * dx / a2 + py * dy / b2);
    var C = px * px / a2 + py * py / b2 - 1;
    var disc = B * B - 4 * A * C;
    if (!(A > 0) || !(disc >= 0)) { launch(L, i); return; }
    var t = (-B + Math.sqrt(disc)) / (2 * A);
    if (!(t > 1e-6) || !isFinite(t)) { launch(L, i); return; }

    var wall = true, hub = S.hub;
    if (hub.r > 0) {
      var fx = px - hub.x, fy = py - hub.y, ff = fx * fx + fy * fy, r2 = hub.r * hub.r;
      if (ff > r2) {
        var fd = fx * dx + fy * dy;
        if (fd < 0) {
          var hd = fd * fd - (ff - r2);
          if (hd > 0) {
            var th = -fd - Math.sqrt(hd);
            if (th > 1e-6 && th < t) { t = th; wall = false; }
          }
        }
      }
    }

    var qx = px + t * dx, qy = py + t * dy, nx, ny;
    if (wall) { nx = qx / a2; ny = qy / b2; } else { nx = qx - hub.x; ny = qy - hub.y; }
    var nl = Math.sqrt(nx * nx + ny * ny);
    if (!(nl > 0)) { launch(L, i); return; }
    nx /= nl; ny /= nl;
    var dn = dx * nx + dy * ny;
    dx -= 2 * dn * nx; dy -= 2 * dn * ny;
    var dl = Math.sqrt(dx * dx + dy * dy);
    dx /= dl; dy /= dl;
    if (wall) { qx *= 0.999999; qy *= 0.999999; } else { qx += nx * 1e-3; qy += ny * 1e-3; }

    var bi = 0;
    if (!L.back) {
      if (L.age[i] >= CFG.LIFE * (1 - CFG.EMBER)) bi = 4 + (i & 1);
      else bi = COOL_MAP[Math.min(COOL_MAP.length - 1, Math.floor(i / L.n * COOL_MAP.length))];
    }
    var seg = L.segs[bi];
    seg.push(px, py, qx, qy);
    if (seg.length >= FLUSH_LEN) flushBucket(L, bi);

    var fr2 = 0.03 * S.a * 0.03 * S.a;
    if (nearFocus(px, py, qx, qy, S.c, fr2)) S.near[0]++;
    if (nearFocus(px, py, qx, qy, -S.c, fr2)) S.near[1]++;
    S.hopsStep++;

    if (wall) {
      S.sparks.push(qx, qy);
      if (S.sparks.length >= FLUSH_LEN) flushSparks();
    }

    L.x[i] = qx; L.y[i] = qy; L.dx[i] = dx; L.dy[i] = dy;
    L.age[i]++;
    if (L.age[i] >= CFG.LIFE) {
      if (CFG.PULSE > 0) { L.wait[i] = 1; L.owe[i] = 0; }
      else launch(L, i);
    }
  }

  function step(dt) {
    S.t += dt;
    updateHub();

    if (CFG.PULSE > 0) {
      if (S.t - S.lastBeat >= CFG.PULSE) {
        S.lastBeat += CFG.PULSE * Math.floor((S.t - S.lastBeat) / CFG.PULSE);
        for (var li0 = 0; li0 < S.layers.length; li0++) {
          var L0 = S.layers[li0];
          for (var j = 0; j < L0.n; j++) if (L0.wait[j]) { launch(L0, j); L0.owe[j] = 0; }
        }
      }
      S.pulseK = Math.exp(-2 * (S.t - S.lastBeat) / CFG.PULSE);
    } else {
      S.pulseK = 1;
    }

    var x = S.actx;
    S.fadeDebt += dt;
    var f = 1 - Math.exp(-S.fadeDebt / CFG.TAU);
    if (f >= FADE_STEP) {
      x.save();
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'destination-out';
      x.globalAlpha = f;
      x.fillStyle = '#000';
      x.fillRect(0, 0, S.acc.width, S.acc.height);
      x.restore();
      S.fadeDebt = 0;
    }

    x.globalCompositeOperation = 'lighter';
    S.near[0] = 0; S.near[1] = 0; S.hopsStep = 0;
    var budget = MAX_HOPS;
    var oweCap = CFG.RATE * 0.05 + 1;
    for (var li = 0; li < S.layers.length; li++) {
      var L = S.layers[li];
      var rate = CFG.RATE * L.rateMul;
      for (var i = 0; i < L.n; i++) {
        if (L.wait[i]) continue;
        L.owe[i] = Math.min(oweCap, L.owe[i] + rate * dt);
        while (L.owe[i] >= 1 && budget > 0) {
          L.owe[i] -= 1;
          budget--;
          hop(L, i);
          if (L.wait[i]) break;
        }
      }
      for (var bi = 0; bi < L.segs.length; bi++) flushBucket(L, bi);
    }
    flushSparks();
    x.globalAlpha = 1;

    var norm = Math.max(3, S.hopsStep * 0.25);
    var k = Math.min(1, dt * 6);
    for (var g = 0; g < 2; g++) {
      var target = Math.min(1, S.near[g] / norm);
      S.glow[g] += (target - S.glow[g]) * k;
    }
  }

  function composite(ctx, W, H) {
    var cx = W / 2, cy = H / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05060d';
    ctx.fillRect(0, 0, W, H);
    var vg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.sqrt(W * W + H * H) / 2);
    vg.addColorStop(0, '#0b1030');
    vg.addColorStop(1, '#05060d');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(169, 200, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, S.a, S.b, 0, 0, TWO_PI);
    ctx.stroke();
    if (S.hub.r > 0) {
      ctx.beginPath();
      ctx.arc(cx + S.hub.x, cy + S.hub.y, S.hub.r, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.drawImage(S.acc, 0, 0, W, H);

    S.bctx.clearRect(0, 0, S.bloom.width, S.bloom.height);
    S.bctx.drawImage(S.acc, 0, 0, S.acc.width, S.acc.height, 0, 0, S.bloom.width, S.bloom.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.4;
    ctx.drawImage(S.bloom, 0, 0, W, H);

    ctx.globalAlpha = 1;
    var gr = 0.09 * S.a;
    for (var g = 0; g < 2; g++) {
      var v = S.glow[g];
      if (v < 0.01) continue;
      var fx = cx + (g === 0 ? S.c : -S.c);
      var rg = ctx.createRadialGradient(fx, cy, 0, fx, cy, gr);
      rg.addColorStop(0, 'rgba(242, 240, 230, ' + (0.6 * v).toFixed(3) + ')');
      rg.addColorStop(0.35, 'rgba(111, 214, 255, ' + (0.25 * v).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(111, 214, 255, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(fx - gr, cy - gr, gr * 2, gr * 2);
    }
    ctx.restore();
  }

  var lastKey = '';
  function sizeOf(ctx, size) {
    var W = (size && size.width) || ctx.canvas.clientWidth || window.innerWidth || 1;
    var H = (size && size.height) || ctx.canvas.clientHeight || window.innerHeight || 1;
    return { W: W, H: H };
  }
  function ensure(ctx, size) {
    var s = sizeOf(ctx, size);
    var dpr = ctx.canvas.width / s.W;
    if (!(dpr > 0) || !isFinite(dpr)) dpr = 1;
    var key = s.W + 'x' + s.H + '@' + dpr.toFixed(3);
    if (key !== lastKey || !S) { lastKey = key; build(s.W, s.H, dpr); }
    return s;
  }

  function setup(ctx, size) {
    lastKey = '';
    var s = ensure(ctx, size);
    composite(ctx, s.W, s.H);
  }

  function draw(ctx, size, dt) {
    var s = ensure(ctx, size);
    dt = Number(dt);
    if (dt > 1) dt /= 1000;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 0.05);
    if (!reduced && dt > 0) step(dt);
    composite(ctx, s.W, s.H);
  }

  var canvas = document.querySelector('.piece-canvas');
  if (!canvas) return;

  if (G && typeof G.animate === 'function') {
    G.animate({ canvas: canvas, setup: setup, draw: draw, cycle: 300 });
  } else {
    var ctx = canvas.getContext('2d');
    var size = { width: 1, height: 1 };
    var resize = function () {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      size.width = Math.max(1, r.width || window.innerWidth);
      size.height = Math.max(1, r.height || window.innerHeight);
      canvas.width = Math.round(size.width * dpr);
      canvas.height = Math.round(size.height * dpr);
      ctx.setTransform(canvas.width / size.width, 0, 0, canvas.height / size.height, 0, 0);
    };
    resize();
    setup(ctx, size);
    window.addEventListener('resize', function () { resize(); setup(ctx, size); });
    var prev = performance.now();
    var loop = function (now) {
      var dt = (now - prev) / 1000;
      prev = now;
      draw(ctx, size, dt);
      if (!reduced) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
})();
