/* Every Ring Passes Once Through Every Other — a Hopf fibration.
 * Closed-form fibers on the 3-sphere, rotated in 4D (x,w and y,z planes),
 * stereographically projected to 3D, then drawn with additive light into a
 * persistent trail buffer. Three nested tori of linked circles in midnight
 * indigo, glacier cyan and pearl white, with a few ember amber hoops. */
(function () {
  'use strict';

  var G = window.Gallery;
  var canvas = document.querySelector('.piece-canvas');
  if (!G || !canvas) return;

  /* Every tunable number of the piece. */
  var CFG = {
    seed: 11,
    shells: [
      { eta: 0.42, drift: 0.05, color: [228, 78, 62] },
      { eta: 0.79, drift: -0.035, color: [192, 85, 60] },
      { eta: 1.15, drift: 0.02, color: [185, 25, 88] }
    ],
    fibersPerShell: 44,
    core: 1.1,
    coreAlpha: 0.45,
    haloAlpha: 0.07,
    fade: 0.22,
    rot: { a: 0.10, b: 0.06 },
    beads: { m: 3, w: 1.6 },
    amberEvery: 11
  };
  var TAU = G.TAU || Math.PI * 2;

  var SEG = 32, ARCS = 8, PER = SEG / ARCS, NPT = SEG + 1;
  var D = 5.2, PITCH = 0.45, YAW = 0.07, T_OFFSET = 9, UNFURL = 0.9;
  var GROUND = '#05060b';
  var AMBER = [32, 95, 62];
  var LEVELS = 4;
  var cP = Math.cos(PITCH), sP = Math.sin(PITCH);

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { return u * u * (3 - 2 * u); }
  function hsl(c, dl) {
    return 'hsl(' + c[0] + ',' + c[1] + '%,' + Math.min(96, c[2] + dl) + '%)';
  }
  function palette(c) {
    var out = [];
    for (var i = 0; i < LEVELS; i++) out.push(hsl(c, (10 * i) / (LEVELS - 1)));
    return out;
  }

  /* ---- configuration ---- */
  var shells = CFG.shells || [];
  var perShell = (CFG.fibersPerShell | 0) || 44;
  var amberEvery = CFG.amberEvery | 0;
  var coreW = num(CFG.core, 1.1);
  var coreA = num(CFG.coreAlpha, 0.5);
  var haloA = num(CFG.haloAlpha, 0.07);
  var fade = clamp(num(CFG.fade, 0.2), 0.01, 1);
  var arcsShown = clamp((CFG.arcsShown | 0) || ARCS, 1, ARCS);
  var beads = CFG.beads || null;
  var rot = CFG.rot || {};
  var rotA = num(rot.a, 0.1), rotB = num(rot.b, 0.06);
  var pulseAmp = num(rot.pulseAmp, 0), pulsePeriod = num(rot.pulsePeriod, 8);
  var wave = CFG.etaWave || null;
  var echo = CFG.echo || null;

  /* ---- fibers ---- */
  var amberPal = palette(AMBER);
  var fibers = [];
  var idx = 0;
  shells.forEach(function (sh, si) {
    var pal = palette(sh.color || [200, 80, 60]);
    for (var j = 0; j < perShell; j++) {
      var isAmber = amberEvery > 0 && idx % amberEvery === 0;
      fibers.push({
        eta0: sh.eta,
        phi0: (TAU * j) / perShell + si * 0.37,
        drift: num(sh.drift, 0),
        wave: !!wave,
        colors: isAmber ? amberPal : pal,
        core: coreW,
        index: idx
      });
      idx++;
    }
  });
  (CFG.polar || []).forEach(function (p) {
    fibers.push({
      eta0: p.eta, phi0: 0, drift: 0, wave: false,
      colors: amberPal, core: num(p.core, coreW), index: idx++
    });
  });

  /* ---- dust stars ---- */
  var rand = G.createRandom(G.seedFromUrl(num(CFG.seed, 7)));
  var stars = [];
  for (var i = 0; i < 140; i++) {
    stars.push({
      x: rand.next(), y: rand.next(),
      a: 0.05 + 0.2 * rand.next(),
      r: 0.6 + 0.9 * rand.next()
    });
  }

  /* ---- scratch buffers, reused every frame ---- */
  var px = new Float32Array(NPT), py = new Float32Array(NPT), pz = new Float32Array(NPT);
  var ok = new Uint8Array(NPT);

  var W = 0, H = 0, cx = 0, cy = 0, f = 1, maxJump2 = 1;
  var buf = null, bctx = null, vig = null;

  function ensure(size) {
    var w = Math.max(1, Math.round(size.width)), h = Math.max(1, Math.round(size.height));
    if (buf && w === W && h === H) return;
    W = w; H = h;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    buf = document.createElement('canvas');
    buf.width = Math.max(1, Math.round(W * dpr));
    buf.height = Math.max(1, Math.round(H * dpr));
    bctx = buf.getContext('2d');
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.fillStyle = GROUND;
    bctx.fillRect(0, 0, W, H);
    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';

    vig = document.createElement('canvas');
    vig.width = buf.width; vig.height = buf.height;
    var v = vig.getContext('2d');
    v.setTransform(dpr, 0, 0, dpr, 0, 0);
    var R = Math.sqrt(W * W + H * H) / 2;
    var g = v.createRadialGradient(W / 2, H / 2, R * 0.35, W / 2, H / 2, R);
    g.addColorStop(0, 'rgba(5,6,11,0)');
    g.addColorStop(1, 'rgba(5,6,11,0.72)');
    v.fillStyle = g;
    v.fillRect(0, 0, W, H);
  }

  /* Sample one fiber into px/py/pz/ok. */
  function project(eta, phi, unf, scale, cA, sA, cB, sB, cY, sY) {
    var ce = Math.cos(eta), se = Math.sin(eta);
    for (var k = 0; k < NPT; k++) {
      var s = (TAU * unf * k) / SEG;
      var x = ce * Math.cos(s + phi), y = ce * Math.sin(s + phi);
      var z = se * Math.cos(s), w = se * Math.sin(s);
      var x1 = x * cA - w * sA, w1 = x * sA + w * cA;
      var y1 = y * cB - z * sB, z1 = y * sB + z * cB;
      var den = 1 - w1;
      if (den < 0.04) den = 0.04;
      var X = x1 / den, Y = y1 / den, Z = z1 / den;
      if (X * X + Y * Y + Z * Z > 81) { ok[k] = 0; continue; }
      X *= scale; Y *= scale; Z *= scale;
      var X2 = X * cY - Z * sY, Z2 = X * sY + Z * cY;
      var Y3 = Y * cP - Z2 * sP, Z3 = Y * sP + Z2 * cP;
      var dz = D + Z3;
      if (dz < 0.8) { ok[k] = 0; continue; }
      ok[k] = 1;
      px[k] = cx + (f * X2) / dz;
      py[k] = cy - (f * Y3) / dz;
      pz[k] = Z3;
    }
  }

  var rx = new Float32Array(NPT), ry = new Float32Array(NPT), anyDrawn = false;
  /* Adds the points rx/ry [0, m) to the path as one smooth curve through the first and last point. */
  function smoothRun(c, m) {
    anyDrawn = anyDrawn || m >= 2;
    if (m < 2) return;
    c.moveTo(rx[0], ry[0]);
    if (m === 2) { c.lineTo(rx[1], ry[1]); return; }
    c.lineTo((rx[0] + rx[1]) / 2, (ry[0] + ry[1]) / 2);
    for (var i = 1; i < m - 1; i++) {
      var ex = i === m - 2 ? rx[m - 1] : (rx[i] + rx[i + 1]) / 2;
      var ey = i === m - 2 ? ry[m - 1] : (ry[i] + ry[i + 1]) / 2;
      c.quadraticCurveTo(rx[i], ry[i], ex, ey);
    }
  }

  /* Stroke the 8 arcs of the sampled fiber. */
  function strokeArcs(c, fb, width, cAlpha, hAlpha, t, phi, unf, alphaIn, useMask) {
    for (var a = 0; a < ARCS; a++) {
      if (useMask && ((a - fb.index) % ARCS + ARCS) % ARCS >= arcsShown) continue;
      var k0 = a * PER, k1 = k0 + PER, zsum = 0, n = 0, k;
      for (k = k0; k <= k1; k++) if (ok[k]) { zsum += pz[k]; n++; }
      if (n < 2) continue;

      anyDrawn = false;
      c.beginPath();
      // Fewer samples per ring, joined by smooth curves: the ring looks as round as 64 straight pieces
      // did, with half the vertices to stroke.
      var any = false, run = 0;
      for (k = k0; k <= k1; k++) {
        var good = ok[k] === 1;
        if (good && run > 0) {
          var ddx = px[k] - px[k - 1], ddy = py[k] - py[k - 1];
          if (ddx * ddx + ddy * ddy > maxJump2) { smoothRun(c, run); run = 0; }
        }
        if (good) { rx[run] = px[k]; ry[run] = py[k]; run++; } else { smoothRun(c, run); run = 0; }
      }
      smoothRun(c, run);
      any = anyDrawn;

      if (!any) continue;

      var zc = zsum / n;
      var gain = clamp(1.25 - 0.22 * zc, 0.15, 1.3);
      var mult = 1;
      if (beads) {
        var sMid = (TAU * unf * (k0 + PER / 2)) / SEG;
        mult = 0.55 + 0.45 * Math.cos(beads.m * sMid - beads.w * t + phi);
      }
      var lw = width * clamp(D / (D + zc), 0.35, 3);
      var level = Math.round(clamp((gain - 0.15) / 1.15, 0, 1) * (LEVELS - 1));
      c.strokeStyle = fb.colors[level];
      if (hAlpha > 0) {
        c.globalAlpha = clamp(hAlpha * gain * mult * alphaIn, 0, 1);
        c.lineWidth = lw * 5;
        c.stroke();
      }
      c.globalAlpha = clamp(cAlpha * gain * mult * alphaIn, 0, 1);
      c.lineWidth = lw;
      c.stroke();
    }
  }

  /* Draw every fiber at time t. */
  function layer(c, t, scale, width, cAlpha, hAlpha, unf, alphaIn, isEcho) {
    var B = rotB * t;
    var A = rotA * t + pulseAmp * Math.sin((TAU * t) / pulsePeriod);
    var cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
    var yaw = YAW * t, cY = Math.cos(yaw), sY = Math.sin(yaw);
    for (var i = 0; i < fibers.length; i++) {
      var fb = fibers[i];
      var phi = fb.phi0 + fb.drift * t;
      var eta = fb.eta0;
      if (fb.wave) eta = clamp(eta + wave.amp * Math.sin(wave.k * phi + wave.speed * t), 0.02, 1.55);
      project(eta, phi, unf, scale, cA, sA, cB, sB, cY, sY);
      strokeArcs(c, fb, isEcho ? width : fb.core, cAlpha, hAlpha, t, phi, unf, alphaIn, arcsShown < ARCS);
    }
  }

  var T = 0;

  function frame(ctx, size, dt) {
    dt = Number(dt);
    if (!isFinite(dt) || dt < 0) dt = 1 / 60;
    if (dt > 1) dt /= 1000;
    if (dt > 0.05) dt = 0.05;
    T += dt;

    ensure(size);
    cx = W / 2; cy = H / 2;
    f = 0.42 * Math.min(W, H) * D;
    var jump = Math.max(W, H) * 0.6;
    maxJump2 = jump * jump;

    var t = T + T_OFFSET;
    var u = smooth(clamp(T / UNFURL, 0, 1));
    var unf = Math.max(0.02, u);

    /* trail fade */
    bctx.globalCompositeOperation = 'source-over';
    bctx.globalAlpha = fade;
    bctx.fillStyle = GROUND;
    bctx.fillRect(0, 0, W, H);

    /* additive light */
    bctx.globalCompositeOperation = 'lighter';
    layer(bctx, t, 1, coreW, coreA, haloA, unf, u, false);
    bctx.globalCompositeOperation = 'source-over';
    bctx.globalAlpha = 1;

    /* composite to screen */
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(buf, 0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    if (echo) {
      /* far echo: drawn straight to screen, no trail accumulation */
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      layer(ctx, t - num(echo.lag, 0.5), num(echo.scale, 1.6), num(echo.core, 4),
        num(echo.alpha, 0.1), 0, unf, u, true);
    }
    ctx.fillStyle = '#cfe2ff';
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      ctx.globalAlpha = st.a;
      ctx.fillRect(st.x * W, st.y * H, st.r, st.r);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(vig, 0, 0, W, H);
    ctx.restore();
  }

  G.animate({
    canvas: canvas,
    cycle: 300,
    setup: function (ctx, size) {
      ensure(size);
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, size.width, size.height);
    },
    draw: function (ctx, size, dt) {
      frame(ctx, size, dt);
    }
  });
})();
