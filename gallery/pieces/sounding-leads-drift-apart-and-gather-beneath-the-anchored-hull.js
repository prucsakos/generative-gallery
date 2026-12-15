/* Sounding Leads Drift Apart and Gather Beneath the Anchored Hull.
   A pendulum wave: three ranks of length-tuned weights hang from one rail at
   three depths. Weight i of a rank makes K + i swings in T seconds, so each
   rank drifts out of step and gathers again every T seconds. Braided splines
   through every 2nd and 3rd weight and a fading trail buffer draw the lace.
   Runs through Gallery.animate. */
(function () {
  'use strict';

  var G = window.Gallery;
  var C = {
    seed: 3131,
    t0: 4,
    FADE: 0.030,
    trailOpacity: 0.9,
    tiers: [
      {
        // far rank: dim, blue, soft
        N: 36, K: 24, T: 24, A: 0.18, p: 1.0,
        brightness: 0.30, sprite: 18, indigo: 0.25, blur: 2,
        cordWidth: 0.8, cordAlpha: 0.8, trailCordAlpha: 0.14,
        strandAlpha: 0.08, strandWidth: 0.8,
        tracks: false, accentStep: 0
      },
      {
        // middle rank
        N: 36, K: 24, T: 36, A: 0.26, p: 1.0,
        brightness: 0.55, sprite: 13, indigo: 0.12, blur: 1,
        cordWidth: 1.0, cordAlpha: 0.8, trailCordAlpha: 0.14,
        strandAlpha: 0.08, strandWidth: 0.9,
        tracks: false, accentStep: 0
      },
      {
        // near rank: sharp, with a rust ember lead every sixth weight
        N: 36, K: 24, T: 48, A: 0.36, p: 1.0,
        brightness: 1, sprite: 9, indigo: 0, blur: 0,
        cordWidth: 1.4, cordAlpha: 0.8, trailCordAlpha: 0.14,
        strandAlpha: 0.08, strandWidth: 1.0,
        tracks: true, accentStep: 6, accentSprite: 14, accentTrailAlpha: 0.20
      }
    ]
  };
  var canvas = document.querySelector('.piece-canvas');
  if (!G || !canvas) return;

  var TAU = Math.PI * 2;
  var SUB = 3;                 // substeps per frame
  var PREROLL = 240;           // substeps simulated before the first frame
  var SUB_DT = 1 / (60 * SUB);
  var MIN_FADE = 0.06;         // fades are batched to at least this much (8-bit residue)

  function hex(h) {
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function mixc(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rgba(c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(4) + ')';
  }

  var TEAL = hex('1f6f78'), VERD = hex('4fb8a5'), TIN = hex('d9e4dc');
  var EMBER = hex('e2683c'), INDIGO = hex('262c6e'), WHITE = [255, 255, 255];

  function ramp(u) {
    u = Math.max(0, Math.min(1, u));
    return u < 0.5 ? mixc(TEAL, VERD, u * 2) : mixc(VERD, TIN, (u - 0.5) * 2);
  }

  // ---- configuration -------------------------------------------------------
  var DEFAULT_TIER = {
    N: 44, K: 24, T: 48, A: 0.34, p: 1.0,
    brightness: 1, sprite: 9, indigo: 0, blur: 0,
    cordWidth: 1.6, cordAlpha: 0.85, trailCordAlpha: 0.16,
    strandAlpha: 0.10, strandWidth: 1.0, stripAlpha: 0,
    tracks: true, accentStep: 0, accentSprite: 14, accentTrailAlpha: 0.2,
    rampLo: 0, rampHi: 1
  };
  var t0 = C.t0 != null ? C.t0 : 4;
  var FADE = C.FADE || 0.045;
  var FADE_EVERY = Math.max(1, Math.ceil(MIN_FADE / FADE));
  var FADE_BATCH = 1 - Math.pow(1 - FADE, FADE_EVERY);
  var TRAIL_OPACITY = C.trailOpacity != null ? C.trailOpacity : 0.9;
  var MOTES = C.motes != null ? C.motes : 70;

  var tierConfigs = (C.tiers && C.tiers.length ? C.tiers : [{}]).map(function (tc) {
    var o = {}, k;
    for (k in DEFAULT_TIER) o[k] = DEFAULT_TIER[k];
    for (k in C) if (k in DEFAULT_TIER) o[k] = C[k];
    for (k in tc) o[k] = tc[k];
    return o;
  });

  // ---- state ---------------------------------------------------------------
  var W = 0, H = 0, dpr = 1;
  var trail = document.createElement('canvas');
  var tctx = trail.getContext('2d');
  var bg = document.createElement('canvas');
  var tiers = [];
  var motes = [];
  var simT = 0, frameCount = 0, lastNow = 0;
  var seed = G.seedFromUrl ? G.seedFromUrl(C.seed || 1717) : (C.seed || 1717);

  function makeSprite(color, r, alpha) {
    var px = Math.max(2, Math.ceil(r * 2 * dpr));
    var c = document.createElement('canvas');
    c.width = px; c.height = px;
    var g = c.getContext('2d');
    var h = px / 2;
    var grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, rgba(mixc(color, WHITE, 0.55), alpha));
    grad.addColorStop(0.16, rgba(color, 0.85 * alpha));
    grad.addColorStop(0.45, rgba(color, 0.24 * alpha));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, px, px);
    return c;
  }

  function makeGradient(c, tier) {
    var x0 = tier.xs[0], x1 = tier.xs[tier.N - 1];
    if (!(x1 > x0)) x1 = x0 + 1;
    var g = c.createLinearGradient(x0, 0, x1, 0);
    for (var s = 0; s <= 6; s++) {
      var i = Math.round((s / 6) * (tier.N - 1));
      g.addColorStop(s / 6, rgba(tier.colors[i], 1));
    }
    return g;
  }

  function buildTier(cfg) {
    var tier = Object.create(cfg);
    var N = cfg.N, mx = W * 0.06, span = W - mx * 2;
    tier.xs = new Float32Array(N);
    tier.ys = new Float32Array(N);
    tier.prev = new Float32Array(N);
    tier.amp = new Float32Array(N);
    tier.freq = new Float32Array(N);
    tier.colors = [];
    tier.sprites = [];
    for (var i = 0; i < N; i++) {
      tier.xs[i] = mx + (N > 1 ? (i * span) / (N - 1) : span / 2);
      tier.amp[i] = cfg.A * H * Math.pow(cfg.K / (cfg.K + i), cfg.p);
      tier.freq[i] = (TAU * (cfg.K + i)) / cfg.T;
      var u = N > 1 ? i / (N - 1) : 0;
      var col = mixc(ramp(cfg.rampLo + (cfg.rampHi - cfg.rampLo) * u), INDIGO, cfg.indigo);
      tier.colors.push(col);
      var isAccent = cfg.accentStep > 0 && i % cfg.accentStep === 0;
      tier.sprites.push(isAccent
        ? makeSprite(EMBER, cfg.accentSprite, cfg.brightness)
        : makeSprite(col, cfg.sprite, cfg.brightness));
    }
    tier.gradTrail = makeGradient(tctx, tier);
    return tier;
  }

  function positions(tier, t, out) {
    var cy = H / 2, tt = t + t0;
    for (var i = 0; i < tier.N; i++) out[i] = cy + tier.amp[i] * Math.sin(tier.freq[i] * tt);
  }

  // Smooth curve through every `step`-th point starting at `start` (quadratic through midpoints).
  function curvePath(c, xs, ys, start, step) {
    var n = xs.length;
    if (start + step >= n) return false;
    c.beginPath();
    c.moveTo(xs[start], ys[start]);
    var i = start + step;
    for (; i + step < n; i += step) {
      c.quadraticCurveTo(xs[i], ys[i], (xs[i] + xs[i + step]) / 2, (ys[i] + ys[i + step]) / 2);
    }
    c.lineTo(xs[i], ys[i]);
    return true;
  }

  function deposit(tier) {
    var c = tctx, b = tier.brightness, xs = tier.xs, ys = tier.ys, prev = tier.prev, i;
    c.strokeStyle = tier.gradTrail;
    c.fillStyle = tier.gradTrail;

    if (tier.stripAlpha > 0) {
      c.globalAlpha = tier.stripAlpha * b;
      c.beginPath();
      c.moveTo(xs[0], prev[0]);
      for (i = 1; i < tier.N; i++) c.lineTo(xs[i], prev[i]);
      for (i = tier.N - 1; i >= 0; i--) c.lineTo(xs[i], ys[i]);
      c.closePath();
      c.fill();
    }

    c.lineWidth = tier.strandWidth;
    c.globalAlpha = tier.strandAlpha * b;
    for (var step = 2; step <= 3; step++) {
      for (var off = 0; off < step; off++) {
        if (curvePath(c, xs, ys, off, step)) c.stroke();
      }
    }

    if (curvePath(c, xs, ys, 0, 1)) {
      if (tier.blur > 0) {
        c.lineWidth = tier.cordWidth * (1 + tier.blur * 3);
        c.globalAlpha = tier.trailCordAlpha * b * 0.35;
        c.stroke();
      }
      c.lineWidth = tier.cordWidth;
      c.globalAlpha = tier.trailCordAlpha * b;
      c.stroke();
    }

    if (tier.accentStep > 0) {
      c.strokeStyle = rgba(EMBER, 1);
      c.globalAlpha = tier.accentTrailAlpha;
      c.lineWidth = 1.6;
      c.beginPath();
      for (i = 0; i < tier.N; i += tier.accentStep) {
        c.moveTo(xs[i], prev[i]);
        c.lineTo(xs[i], ys[i] + 0.01);
      }
      c.stroke();
    }
  }

  function substep(t) {
    tctx.globalCompositeOperation = 'source-over';
    for (var k = 0; k < tiers.length; k++) {
      var tier = tiers[k];
      positions(tier, t, tier.ys);
      deposit(tier);
      tier.prev.set(tier.ys);
    }
    tctx.globalAlpha = 1;
  }

  function fadeTick() {
    frameCount++;
    if (frameCount % FADE_EVERY !== 0) return;
    tctx.globalCompositeOperation = 'destination-out';
    tctx.globalAlpha = 1;
    tctx.fillStyle = 'rgba(0,0,0,' + FADE_BATCH.toFixed(4) + ')';
    tctx.fillRect(0, 0, W, H);
    tctx.globalCompositeOperation = 'source-over';
  }

  function buildBackground() {
    bg.width = Math.max(1, Math.round(W * dpr));
    bg.height = Math.max(1, Math.round(H * dpr));
    var g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var lin = g.createLinearGradient(0, 0, 0, H);
    lin.addColorStop(0, '#05070d');
    lin.addColorStop(1, '#0a1622');
    g.fillStyle = lin;
    g.fillRect(0, 0, W, H);
    var glow = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6);
    glow.addColorStop(0, 'rgba(38,44,110,0.16)');
    glow.addColorStop(1, 'rgba(38,44,110,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    var vig = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.55);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
  }

  function buildMotes() {
    var rnd = G.createRandom(seed);
    motes = [];
    for (var i = 0; i < MOTES; i++) {
      motes.push({
        x: rnd.range(0, W), y: rnd.range(0, H),
        vx: rnd.range(-4, 4), vy: rnd.range(-2.5, 2.5),
        r: rnd.range(0.5, 1.6), a: rnd.range(0.05, 0.22), ph: rnd.range(0, TAU)
      });
    }
  }

  function build(size) {
    W = size.width; H = size.height;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    trail.width = Math.max(1, Math.round(W * dpr));
    trail.height = Math.max(1, Math.round(H * dpr));
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';
    buildBackground();
    buildMotes();
    tiers = tierConfigs.map(buildTier);

    // Pre-roll the lace so it is present at load, ending at the current clock.
    var start = simT - (PREROLL - 1) * SUB_DT;
    for (var k = 0; k < tiers.length; k++) positions(tiers[k], start - SUB_DT, tiers[k].prev);
    for (var s = 0; s < PREROLL; s++) {
      substep(start + s * SUB_DT);
      if ((s + 1) % SUB === 0) fadeTick();
    }
  }

  function draw(ctx, size, gdt) {
    if (!(size && size.width > 0 && size.height > 0)) return;
    if (size.width !== W || size.height !== H) build(size);

    var now = performance.now();
    var dt = lastNow ? (now - lastNow) / 1000 : 1 / 60;
    lastNow = now;
    dt = Math.max(0, Math.min(0.05, dt));
    if (gdt === 0) dt = 0;

    if (dt > 0) {
      for (var s = 1; s <= SUB; s++) substep(simT + (dt * s) / SUB);
      simT += dt;
      fadeTick();
    }

    // (1) ground and motes
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(bg, 0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (var m = 0; m < motes.length; m++) {
      var mo = motes[m];
      mo.x += mo.vx * dt; mo.y += mo.vy * dt;
      if (mo.x < -4) mo.x += W + 8; else if (mo.x > W + 4) mo.x -= W + 8;
      if (mo.y < -4) mo.y += H + 8; else if (mo.y > H + 4) mo.y -= H + 8;
      ctx.fillStyle = rgba(TIN, mo.a * (0.55 + 0.45 * Math.sin(simT * 0.7 + mo.ph)));
      ctx.beginPath();
      ctx.arc(mo.x, mo.y, mo.r, 0, TAU);
      ctx.fill();
    }

    // (2) trail buffer
    ctx.globalAlpha = TRAIL_OPACITY;
    ctx.drawImage(trail, 0, 0, W, H);
    ctx.globalAlpha = 1;

    // (3) live layer, far ranks first
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var k = 0; k < tiers.length; k++) {
      var tier = tiers[k], i;
      if (tier.tracks) {
        ctx.strokeStyle = rgba(TIN, 0.04);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (i = 0; i < tier.N; i++) {
          var x = Math.round(tier.xs[i]) + 0.5;
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
        }
        ctx.stroke();
      }
      if (!tier.gradMain || tier.gradCtx !== ctx) {
        tier.gradMain = makeGradient(ctx, tier);
        tier.gradCtx = ctx;
      }
      if (curvePath(ctx, tier.xs, tier.ys, 0, 1)) {
        ctx.strokeStyle = tier.gradMain;
        if (tier.blur > 0) {
          ctx.lineWidth = tier.cordWidth * (1 + tier.blur * 3);
          ctx.globalAlpha = tier.cordAlpha * tier.brightness * 0.25;
          ctx.stroke();
        }
        ctx.lineWidth = tier.cordWidth;
        ctx.globalAlpha = tier.cordAlpha * tier.brightness;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (i = 0; i < tier.N; i++) {
        var sp = tier.sprites[i];
        var r = tier.accentStep > 0 && i % tier.accentStep === 0 ? tier.accentSprite : tier.sprite;
        ctx.drawImage(sp, tier.xs[i] - r, tier.ys[i] - r, r * 2, r * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  G.animate({
    canvas: canvas,
    setup: function (ctx, size) {
      if (size && size.width > 0 && size.height > 0 && (size.width !== W || size.height !== H)) build(size);
    },
    draw: draw,
    cycle: 300
  });
})();
