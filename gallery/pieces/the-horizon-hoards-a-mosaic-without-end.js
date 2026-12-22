/* The Horizon Hoards a Mosaic Without End
   A regular hyperbolic {7,3} tiling in the Poincare disk, drifting under
   Mobius isometries with depth-pulsed additive glow. */
(function () {
  'use strict';

  var cfg = {
    p: 7, q: 3,
    F: 0.35,              // ground fade per 60fps frame (trail persistence)
    A: 0.28,              // camera drift amplitude (disk units)
    driftFreq: 1,         // multiplier on drift frequencies
    rotSpeed: 0.05,       // camera rotation rad/s
    pulse: [[0.5, 1.6, 1.1]], // [amp, K, W]: amp*sin(K*dh - W*t + seed*seedPhase)
    seedPhase: 0.6,
    s: 0.55,              // inset hyperbolic scale (0 = off)
    LW: 0.010,            // line width factor (times S)
    fillScale: 1,
    strokeScale: 0.6,     // edges are stroked by both neighbours
    dual: false,          // spokes joined into the dual net
    dualAlpha: 0.5,
    layers: 1,
    backAlpha: 0.28,
    backRot: -0.03,
    emberMod: 0,
    exposure: 1.15,
    edgeSamples: 4,
    maxR: 0.992,
    maxTiles: 1500
  };

  var TAU = Gallery.TAU;
  var canvas = document.querySelector('.piece-canvas');
  if (!canvas || !window.Gallery) return;

  /* ---------- Mobius maps as [ax, ay, bx, by]: z -> (a z + b) / (conj(b) z + conj(a)) ---------- */
  function norm(M) {
    var det = M[0] * M[0] + M[1] * M[1] - M[2] * M[2] - M[3] * M[3];
    var k = det > 0 ? 1 / Math.sqrt(det) : 1;
    M[0] *= k; M[1] *= k; M[2] *= k; M[3] *= k;
    return M;
  }
  function mul(A, B) {
    var a1x = A[0], a1y = A[1], b1x = A[2], b1y = A[3];
    var a2x = B[0], a2y = B[1], b2x = B[2], b2y = B[3];
    return norm([
      a1x * a2x - a1y * a2y + b1x * b2x + b1y * b2y,
      a1x * a2y + a1y * a2x + b1y * b2x - b1x * b2y,
      a1x * b2x - a1y * b2y + b1x * a2x + b1y * a2y,
      a1x * b2y + a1y * b2x + b1y * a2x - b1x * a2y
    ]);
  }
  function rot(theta) { return [Math.cos(theta / 2), Math.sin(theta / 2), 0, 0]; }
  function trans(cx, cy) { return norm([1, 0, cx, cy]); }
  function apply(M, zx, zy, out) {
    var ax = M[0], ay = M[1], bx = M[2], by = M[3];
    var nx = ax * zx - ay * zy + bx, ny = ax * zy + ay * zx + by;
    var dx = bx * zx + by * zy + ax, dy = bx * zy - by * zx - ay;
    var dd = dx * dx + dy * dy;
    out[0] = (nx * dx + ny * dy) / dd;
    out[1] = (ny * dx - nx * dy) / dd;
    return out;
  }

  /* ---------- Tiling (built once) ---------- */
  var p = cfg.p, q = cfg.q;
  var vR = Math.sqrt(Math.cos(Math.PI / p + Math.PI / q) / Math.cos(Math.PI / p - Math.PI / q));
  var rm = Math.tanh(Math.acosh(Math.cos(Math.PI / q) / Math.sin(Math.PI / p)) / 2);

  var ID = [1, 0, 0, 0];
  var mx = rm * Math.cos(Math.PI / p), my = rm * Math.sin(Math.PI / p);
  var HALF = mul(mul(trans(mx, my), [0, 1, 0, 0]), trans(-mx, -my));
  var R = rot(TAU / p);
  var steps = [];
  var Rk = ID.slice();
  for (var k = 0; k < p; k++) { steps.push(mul(Rk, HALF)); Rk = mul(Rk, R); }

  var tiles = [];
  var BIN = 0.005, hash = Object.create(null);
  function binKey(ix, iy) { return ix * 4096 + iy; }
  function findNear(x, y) {
    var ix = Math.floor((x + 1) / BIN), iy = Math.floor((y + 1) / BIN);
    for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) {
      var list = hash[binKey(ix + i, iy + j)];
      if (!list) continue;
      for (var n = 0; n < list.length; n += 2) {
        var ddx = list[n] - x, ddy = list[n + 1] - y;
        if (ddx * ddx + ddy * ddy < 1e-6) return true;
      }
    }
    return false;
  }
  function addPoint(x, y) {
    var key = binKey(Math.floor((x + 1) / BIN), Math.floor((y + 1) / BIN));
    (hash[key] || (hash[key] = [])).push(x, y);
  }

  var rand = Gallery.createRandom(Gallery.seedFromUrl ? Gallery.seedFromUrl(4217) : 4217);
  var tmp = [0, 0];
  tiles.push({ m: ID, depth: 0, seed: rand.next() });
  addPoint(0, 0);
  for (var qi = 0; qi < tiles.length && tiles.length < cfg.maxTiles; qi++) {
    var T = tiles[qi];
    for (var si = 0; si < steps.length && tiles.length < cfg.maxTiles; si++) {
      var N = mul(T.m, steps[si]);
      apply(N, 0, 0, tmp);
      var r = Math.hypot(tmp[0], tmp[1]);
      if (r >= cfg.maxR || findNear(tmp[0], tmp[1])) continue;
      addPoint(tmp[0], tmp[1]);
      tiles.push({ m: N, depth: T.depth + 1, seed: rand.next() });
    }
  }
  for (var ti = 0; ti < tiles.length; ti++) {
    tiles[ti].parity = tiles[ti].depth % 2;
    tiles[ti].ember = cfg.emberMod > 0 && (ti * 7919) % cfg.emberMod === 0;
  }

  /* ---------- Canonical point lists ---------- */
  var E = cfg.edgeSamples;
  var outline = [];
  for (k = 0; k < p; k++) {
    var a0 = TAU * k / p, a1 = TAU * (k + 1) / p;
    var ux = vR * Math.cos(a0), uy = vR * Math.sin(a0);
    var w = apply(trans(-ux, -uy), vR * Math.cos(a1), vR * Math.sin(a1), [0, 0]);
    var back = trans(ux, uy);
    for (var j = 0; j < E; j++) {
      var pt = apply(back, w[0] * j / E, w[1] * j / E, [0, 0]);
      outline.push(pt[0], pt[1]);
    }
  }
  var inset = [];
  if (cfg.s > 0) {
    for (var oi = 0; oi < outline.length; oi += 2) {
      var ox = outline[oi], oy = outline[oi + 1];
      var orr = Math.hypot(ox, oy);
      var nr = Math.tanh(cfg.s * Math.atanh(orr));
      var oa = Math.atan2(oy, ox) + Math.PI / p;
      inset.push(nr * Math.cos(oa), nr * Math.sin(oa));
    }
  }
  var spokes = [];
  for (k = 0; k < p; k++) {
    var sa = Math.PI / p + TAU * k / p;
    spokes.push(rm * Math.cos(sa), rm * Math.sin(sa));
  }

  /* ---------- Colour ---------- */
  function hsl(h, s, l) {
    s /= 100; l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * s, hp = (h % 360) / 60;
    var x = c * (1 - Math.abs(hp % 2 - 1)), m = l - c / 2, rgb;
    if (hp < 1) rgb = [c, x, 0]; else if (hp < 2) rgb = [x, c, 0];
    else if (hp < 3) rgb = [0, c, x]; else if (hp < 4) rgb = [0, x, c];
    else if (hp < 5) rgb = [x, 0, c]; else rgb = [c, 0, x];
    return [(rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255];
  }
  function css(c, k) {
    k = k || 1;
    return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')';
  }
  var TEAL = [186, 70, 45], VERD = [160, 45, 50], GOLD = [44, 80, 68];
  var LUTN = 96, lutLight = [], lutDark = [];
  for (var li = 0; li < LUTN; li++) {
    var u = li / (LUTN - 1), A0, A1, f;
    if (u < 0.5) { A0 = TEAL; A1 = VERD; f = u / 0.5; }
    else { A0 = VERD; A1 = GOLD; f = Math.min(1, (u - 0.5) / 0.4); }
    var c = hsl(A0[0] + (A1[0] - A0[0]) * f, A0[1] + (A1[1] - A0[1]) * f, A0[2] + (A1[2] - A0[2]) * f);
    lutLight.push(css(c)); lutDark.push(css(c, 0.65));
  }
  var PALE_GOLD = css(hsl(44, 80, 68));
  var VERDIGRIS = css(hsl(160, 45, 50));
  var EMBER = css(hsl(14, 90, 55));
  var GARNET = css(hsl(350, 70, 40));
  var GROUND = 'rgb(5,6,14)';

  /* ---------- Frame ---------- */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(x) { x = clamp01(x); return x * x * (3 - 2 * x); }

  var clock = 0;
  var halo = null, ring = null, geomKey = '';
  var P = new Float64Array(outline.length);

  function ensureGradients(ctx, cx, cy, S) {
    var key = cx + ',' + cy + ',' + S;
    if (key === geomKey) return;
    geomKey = key;
    halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, S);
    halo.addColorStop(0, 'rgba(24,70,92,0.55)');
    halo.addColorStop(0.7, 'rgba(14,34,60,0.35)');
    halo.addColorStop(1, 'rgba(10,14,40,0)');
    ring = ctx.createRadialGradient(cx, cy, 0.95 * S, cx, cy, 1.06 * S);
    ring.addColorStop(0, 'rgba(240,200,110,0)');
    ring.addColorStop(0.45, 'rgba(240,200,110,0.42)');
    ring.addColorStop(1, 'rgba(240,200,110,0)');
  }

  function mapPath(ctx, G, pts, cx, cy, S) {
    for (var i = 0; i < pts.length; i += 2) {
      apply(G, pts[i], pts[i + 1], tmp);
      var x = cx + tmp[0] * S, y = cy + tmp[1] * S;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function pulseAt(dh, t, seed) {
    var b = 0.5;
    for (var i = 0; i < cfg.pulse.length; i++) {
      var h = cfg.pulse[i];
      b += h[0] * Math.sin(h[1] * dh - h[2] * t + seed * cfg.seedPhase);
    }
    return clamp01(b);
  }

  function drawLayer(ctx, M, t, gain, cx, cy, S, isBack, details) {
    for (var i = 0; i < tiles.length; i++) {
      var tile = tiles[i];
      var reveal = clamp01((t - tile.depth * 0.10) / 0.30);
      if (reveal <= 0) continue;
      var G = mul(M, tile.m);
      apply(G, 0, 0, tmp);
      var gx = tmp[0], gy = tmp[1];
      var rc = Math.hypot(gx, gy);
      if (rc >= 0.9995) continue;
      var conf = 1 - rc * rc;
      if (S * conf * vR < 1.2) continue;
      var dh = Math.log((1 + rc) / (1 - rc));
      var b = pulseAt(dh, t, tile.seed);
      var lw = Math.max(0.4, cfg.LW * S * conf);
      var g = gain * reveal;

      ctx.beginPath();
      mapPath(ctx, G, outline, cx, cy, S);
      ctx.lineWidth = lw;

      if (isBack) {
        ctx.globalAlpha = g * cfg.backAlpha * (0.35 + 0.5 * b) * cfg.strokeScale;
        ctx.strokeStyle = VERDIGRIS;
        ctx.stroke();
        continue;
      }

      var li = Math.min(LUTN - 1, (rc * LUTN) | 0);
      var col = tile.parity ? lutDark[li] : lutLight[li];

      if (tile.ember) {
        ctx.globalAlpha = g * (0.25 + 0.55 * b);
        ctx.fillStyle = EMBER;
      } else {
        ctx.globalAlpha = g * (0.08 + 0.30 * b) * cfg.fillScale;
        ctx.fillStyle = col;
      }
      ctx.fill();
      ctx.globalAlpha = g * (0.35 + 0.5 * b) * cfg.strokeScale;
      ctx.strokeStyle = col;
      ctx.stroke();

      if (!details || rc >= 0.93) continue;

      if (inset.length) {
        ctx.beginPath();
        mapPath(ctx, G, inset, cx, cy, S);
        if (tile.ember) {
          ctx.globalAlpha = g * (0.25 + 0.55 * b) * 0.8;
          ctx.fillStyle = GARNET;
          ctx.fill();
        }
        ctx.globalAlpha = g * (0.25 + 0.6 * b);
        ctx.strokeStyle = PALE_GOLD;
        ctx.lineWidth = Math.max(0.4, lw * 0.6);
        ctx.stroke();
      }

      if (cfg.dual) {
        ctx.beginPath();
        apply(G, 0, 0, tmp);
        var ox = cx + tmp[0] * S, oy = cy + tmp[1] * S;
        for (var s = 0; s < spokes.length; s += 2) {
          ctx.moveTo(ox, oy);
          apply(G, spokes[s] * 0.5, spokes[s + 1] * 0.5, tmp);
          ctx.lineTo(cx + tmp[0] * S, cy + tmp[1] * S);
          apply(G, spokes[s], spokes[s + 1], tmp);
          ctx.lineTo(cx + tmp[0] * S, cy + tmp[1] * S);
        }
        ctx.globalAlpha = g * cfg.dualAlpha;
        ctx.strokeStyle = PALE_GOLD;
        ctx.lineWidth = Math.max(0.4, lw * 0.5);
        ctx.stroke();
      }
    }
  }

  Gallery.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.restore();
      geomKey = '';
    },
    draw: function (ctx, size, dt) {
      dt = +dt;
      if (!isFinite(dt) || dt <= 0) return;
      if (dt > 1) dt /= 1000;
      dt = Math.min(dt, 0.1);
      clock += dt;
      var t = clock;

      var W = size.width, H = size.height, mn = Math.min(W, H);
      if (!(mn > 0)) return;
      var cx = W / 2, cy = H / 2, S = 0.46 * mn;
      var fade = 1 - Math.pow(1 - cfg.F, dt * 60);
      var gain = fade * cfg.exposure;
      var details = mn >= 260;

      ctx.save();
      ensureGradients(ctx, cx, cy, S);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = fade;
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, W, H);

      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.globalAlpha = gain;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, S, 0, TAU);
      ctx.fill();

      var amp = cfg.A * ease(t / 4), fr = cfg.driftFreq;
      var dx = amp * Math.cos(0.23 * fr * t), dy = amp * Math.sin(0.31 * fr * t + 1);
      var dl = Math.hypot(dx, dy);
      if (dl > cfg.A) { dx *= cfg.A / dl; dy *= cfg.A / dl; }

      if (cfg.layers > 1) {
        var Mb = mul(rot(cfg.backRot * t), trans(-dx, -dy));
        drawLayer(ctx, Mb, t, gain, cx, cy, S, true, details);
      }
      var M = mul(rot(cfg.rotSpeed * t), trans(dx, dy));
      drawLayer(ctx, M, t, gain, cx, cy, S, false, details);

      // horizon
      ctx.globalAlpha = gain;
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.06 * S, 0, TAU);
      ctx.arc(cx, cy, 0.95 * S, 0, TAU, true);
      ctx.fill();
      ctx.globalAlpha = gain * 0.9;
      ctx.strokeStyle = PALE_GOLD;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, S, 0, TAU);
      ctx.stroke();

      ctx.restore();
    }
  });
})();
