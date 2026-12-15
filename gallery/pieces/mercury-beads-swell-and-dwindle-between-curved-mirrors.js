/* Mercury Beads Swell and Dwindle Between Curved Mirrors.
   Steiner chains of tangent discs carried through a moving circle inversion:
   seven beads per shell, three stacked chambers, cinnabar embers where beads touch. */
(function () {
  'use strict';

  var G = window.Gallery;
  var canvas = document.querySelector('.piece-canvas');
  if (!G || !canvas) return;

  var C = {
    N: 7, S: 4, eMid: 0.44, eAmp: 0.12, omega: 2 * Math.PI / 7, beatRate: 0.8, K: 2,
    fade: 0.10, fillAlpha: 0.7, rimAlpha: 0.45, childMin: 60, childDepth: 1,
    eChild: 0.3, L: 3, accentHue: 12, accentSat: 90, accentLight: 56,
    kissAlpha: 0.95, kissScale: 2, psi0: 4.1, maxKids: [4]
  };

  var TAU = Math.PI * 2;

  // Add ?seed=<number> for another chain: the inversion pole starts at a different angle and
  // the shells of beads start at different turns. The default seed is the original.
  var DEFAULT_SEED = 1;
  var seed = G.seedFromUrl(DEFAULT_SEED);
  var rng = G.createRandom(seed);
  var shellOffset = 0;
  if (seed !== DEFAULT_SEED) {
    C.psi0 = rng.range(0, TAU);
    shellOffset = rng.range(0, TAU);
  }
  var MAX_BEADS = 900;
  var MAX_KISSES = 1400;
  var LOG_SPAN = 2 * Math.log(5);

  var sinPN = Math.sin(Math.PI / C.N);
  var cosPN = Math.cos(Math.PI / C.N);
  var rho = (1 - sinPN) / (1 + sinPN);

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { return x * x * (3 - 2 * x); }
  function ease(x) { for (var i = 0; i < C.K; i++) x = smooth(x); return x; }
  function ratchet(u) { var f = Math.floor(u); return f + ease(u - f); }
  function angDiff(a, b) { var d = a - b; return ((d + Math.PI) % TAU + TAU) % TAU - Math.PI; }
  function hsla(h, s, l, a) {
    return 'hsla(' + h.toFixed(1) + ',' + clamp(s, 0, 100).toFixed(1) + '%,' +
      clamp(l, 0, 98).toFixed(1) + '%,' + clamp01(a).toFixed(3) + ')';
  }

  function shellPhase(j, t, sign) {
    var dir = (j % 2 === 0) ? 1 : -1;
    return sign * dir * C.omega * ratchet(t * C.beatRate * (1 + 0.15 * j)) + j * Math.PI / C.N + shellOffset;
  }

  // Inversion circle orthogonal to the unit circle: maps the unit disc onto itself.
  function makeInv(e, psi) {
    return { cx: Math.cos(psi) / e, cy: Math.sin(psi) / e, R2: 1 / (e * e) - 1 };
  }
  function mapDisc(inv, px, py, r) {
    var dx = px - inv.cx, dy = py - inv.cy;
    var den = dx * dx + dy * dy - r * r;
    if (!(den > 1e-12)) return null;
    var g = inv.R2 / den;
    return { x: inv.cx + g * dx, y: inv.cy + g * dy, r: g * r, g: g };
  }
  function mapPoint(inv, qx, qy) {
    var dx = qx - inv.cx, dy = qy - inv.cy;
    var d2 = dx * dx + dy * dy;
    if (!(d2 > 1e-12)) return null;
    var k = inv.R2 / d2;
    return { x: inv.cx + k * dx, y: inv.cy + k * dy, k: k };
  }

  // ---------- geometry (pure function of t and pole) ----------
  var budget = { beads: 0, kisses: 0 };

  function addKiss(out, inv, X, Y, R, qx, qy, gBase, a) {
    if (budget.kisses >= MAX_KISSES || a <= 0.004) return;
    var m = mapPoint(inv, qx, qy);
    if (!m) return;
    var size = C.kissScale * clamp(0.0045 * R * Math.sqrt(m.k), 0, 4.5);
    if (size < 0.45) return;
    budget.kisses++;
    out.kisses.push({ x: X + R * m.x, y: Y + R * m.y, s: size, a: a });
  }

  function chamber(out, X, Y, R, shells, inv, sign, gBase, alpha, depth, t, childFade) {
    var start = out.beads.length;
    for (var j = 0; j <= shells; j++) {
      var reveal = depth === 0 ? smooth(clamp01((t - 0.08 * j) / 0.3)) : 1;
      var a = alpha * reveal;
      if (a <= 0.003) continue;
      if (j === shells) { // central disc closes the middle
        var mc = mapDisc(inv, 0, 0, Math.pow(rho, shells));
        if (mc && R * mc.r >= 0.6 && budget.beads < MAX_BEADS) {
          budget.beads++;
          out.beads.push({ t: 0, x: X + R * mc.x, y: Y + R * mc.y, r: R * mc.r, g: gBase * mc.g, a: a });
        }
        continue;
      }
      var sc = Math.pow(rho, j);
      var aj = sc * (1 + rho) / 2, rj = sc * (1 - rho) / 2, kd = aj * cosPN;
      var phi = shellPhase(j, t, sign);
      for (var k = 0; k < C.N; k++) {
        if (budget.beads >= MAX_BEADS) break;
        var th = TAU * k / C.N + phi, ct = Math.cos(th), st = Math.sin(th);
        var m = mapDisc(inv, aj * ct, aj * st, rj);
        if (!m) continue;
        var sr = R * m.r;
        if (sr >= 0.6) {
          budget.beads++;
          out.beads.push({ t: 0, x: X + R * m.x, y: Y + R * m.y, r: sr, g: gBase * m.g, a: a });
        }
        var ka = a * C.kissAlpha;
        var th2 = th + Math.PI / C.N;
        addKiss(out, inv, X, Y, R, kd * Math.cos(th2), kd * Math.sin(th2), gBase, ka);
        addKiss(out, inv, X, Y, R, sc * ct, sc * st, gBase, ka);
        addKiss(out, inv, X, Y, R, sc * rho * ct, sc * rho * st, gBase, ka);
      }
    }

    // child chambers inside the largest beads
    if (depth >= C.childDepth || childFade <= 0.002) return;
    var cands = [];
    for (var i = start; i < out.beads.length; i++) {
      var b = out.beads[i];
      if (b.t === 0 && b.r > C.childMin) cands.push(b);
    }
    cands.sort(function (p, q) { return q.r - p.r; });
    var maxK = C.maxKids[depth] || 1;
    var cs = Math.min(C.S, 3);
    var need = C.N * cs + 1;
    for (var c = 0; c < cands.length && c < maxK; c++) {
      if (MAX_BEADS - budget.beads < need) break;
      var p = cands[c];
      out.beads.push({ t: 1, x: p.x, y: p.y, r: p.r, a: childFade * alpha });
      var cpsi = -(C.psi0 + 0.21 * t) * 1.3 + c * 2.1 + depth * 0.7;
      var ce = C.eChild + 0.05 * Math.sin(0.61 * t + c);
      chamber(out, p.x, p.y, p.r * 0.985, cs, makeInv(ce, cpsi), -sign, p.g, alpha * childFade,
        depth + 1, t, childFade);
    }
  }

  function buildLayer(i, t, e, psi, cx, cy, Rs, childFade) {
    var Ly = { beads: [], kisses: [], mirrors: [], alpha: Math.pow(0.45, i), hueShift: 10 * i };
    var inv = makeInv(e, psi + i * TAU / C.L);
    var R = Rs * (1 - 0.07 * i);
    for (var m = 0; m < 3; m++) {
      var md = mapDisc(inv, 0, 0, Math.pow(rho, m));
      if (md) Ly.mirrors.push({ x: cx + R * md.x, y: cy + R * md.y, r: R * md.r });
    }
    chamber(Ly, cx, cy, R, C.S, inv, 1, 1, Ly.alpha, 0, t, i === 0 ? childFade : 0);
    return Ly;
  }

  function beadTone(b, hueShift) {
    var tg = clamp01(0.5 + Math.log(b.g) / LOG_SPAN);
    return { h: 215 - 30 * tg + hueShift, s: 26 + 34 * tg, l: 55 + 27 * tg };
  }

  // ---------- rendering ----------
  function renderLayer(ctx, Ly) {
    var i, b, n;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1;
    ctx.strokeStyle = hsla(205, 35, 72, 0.16 * Ly.alpha);
    for (i = 0; i < Ly.mirrors.length; i++) {
      n = Ly.mirrors[i];
      if (!(n.r > 0) || !isFinite(n.r)) continue;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, TAU); ctx.stroke();
    }

    for (i = 0; i < Ly.beads.length; i++) {
      b = Ly.beads[i];
      if (!(b.r > 0) || !isFinite(b.x) || !isFinite(b.y) || !isFinite(b.r)) continue;
      if (b.t === 1) { // dark floor of a child chamber
        ctx.globalCompositeOperation = 'source-over';
        var fg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        fg.addColorStop(0, 'rgba(5,7,12,' + (0.88 * b.a).toFixed(3) + ')');
        fg.addColorStop(0.84, 'rgba(5,7,12,' + (0.82 * b.a).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(5,7,12,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
        continue;
      }
      ctx.globalCompositeOperation = 'lighter';
      var tone = beadTone(b, Ly.hueShift);
      if (b.r < 3) {
        ctx.fillStyle = hsla(tone.h, tone.s + 10, tone.l + 6, b.a * Math.max(C.fillAlpha, C.rimAlpha) * 0.9);
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
        continue;
      }
      var fa = b.a * C.fillAlpha;
      if (fa > 0.002) {
        var gr = ctx.createRadialGradient(b.x - 0.35 * b.r, b.y - 0.40 * b.r, 0, b.x, b.y, b.r);
        gr.addColorStop(0, hsla(tone.h, tone.s * 0.5, 97, fa));
        gr.addColorStop(0.2, hsla(tone.h, tone.s, tone.l + 8, fa * 0.95));
        gr.addColorStop(0.62, hsla(tone.h, tone.s, tone.l * 0.72, fa * 0.72));
        gr.addColorStop(0.93, hsla(tone.h, tone.s + 10, tone.l * 0.5, fa * 0.35));
        gr.addColorStop(1, hsla(tone.h, tone.s, tone.l * 0.5, 0));
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      }
      var ra = b.a * C.rimAlpha;
      if (ra > 0.003) {
        var lw = Math.max(0.6, 0.04 * b.r);
        ctx.lineWidth = lw;
        ctx.strokeStyle = hsla(tone.h, tone.s + 20, tone.l + 15, ra);
        ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(0.3, b.r - lw * 0.5), 0, TAU); ctx.stroke();
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    var ah = C.accentHue, as = C.accentSat, al = C.accentLight;
    for (i = 0; i < Ly.kisses.length; i++) {
      n = Ly.kisses[i];
      if (!isFinite(n.x) || !isFinite(n.y)) continue;
      if (n.s > 1) {
        ctx.fillStyle = hsla(ah, as, al, n.a * 0.22);
        ctx.beginPath(); ctx.arc(n.x, n.y, n.s * 2.4, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = hsla(ah, as * 0.8, al + 10, n.a);
      ctx.beginPath(); ctx.arc(n.x, n.y, n.s, 0, TAU); ctx.fill();
    }
  }

  // Trail buffer: cheap flat stamps, faded toward the ground at a dt-based rate.
  function stampTrail(tctx, layers, n) {
    var f = C.fade;
    var fEff = 1 - Math.pow(1 - f, n);
    var sf = 1 - Math.pow(1 - clamp01(0.8 * f * C.fillAlpha), n);
    var sr = 1 - Math.pow(1 - clamp01(0.8 * f * C.rimAlpha), n);
    var sk = 1 - Math.pow(1 - clamp01(0.8 * f * C.kissAlpha), n);
    tctx.globalCompositeOperation = 'source-over';
    tctx.globalAlpha = 1;
    tctx.fillStyle = 'rgba(5,7,12,' + fEff.toFixed(4) + ')';
    tctx.fillRect(0, 0, bufW, bufH);
    if (n <= 0) return;
    for (var L = 0; L < layers.length; L++) {
      var Ly = layers[L];
      for (var i = 0; i < Ly.beads.length; i++) {
        var b = Ly.beads[i];
        if (b.t !== 0 || !(b.r >= 0.6) || !isFinite(b.r)) continue;
        var tone = beadTone(b, Ly.hueShift);
        var small = b.r < 3;
        var fill = small ? Math.max(sf, sr) : sf;
        if (fill * b.a > 0.0015) {
          tctx.fillStyle = hsla(tone.h, tone.s, tone.l * 0.85, b.a * fill);
          tctx.beginPath(); tctx.arc(b.x, b.y, b.r, 0, TAU); tctx.fill();
        }
        if (!small && C.rimAlpha > 0.2) {
          tctx.lineWidth = Math.max(0.6, 0.04 * b.r);
          tctx.strokeStyle = hsla(tone.h, tone.s + 20, tone.l + 10, b.a * sr);
          tctx.beginPath(); tctx.arc(b.x, b.y, Math.max(0.3, b.r - 0.5), 0, TAU); tctx.stroke();
        }
      }
      tctx.fillStyle = hsla(C.accentHue, C.accentSat, C.accentLight, sk);
      for (var k = 0; k < Ly.kisses.length; k++) {
        var q = Ly.kisses[k];
        tctx.globalAlpha = clamp01(q.a);
        tctx.beginPath(); tctx.arc(q.x, q.y, q.s, 0, TAU); tctx.fill();
      }
      tctx.globalAlpha = 1;
    }
  }

  // ---------- buffers ----------
  var trail = null, tctx = null, backdrop = null, vignette = null;
  var bufW = 0, bufH = 0, bufDpr = 0;

  function makeCanvas(w, h, dpr) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    var x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c: c, x: x };
  }

  function ensureBuffers(w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (trail && w === bufW && h === bufH && dpr === bufDpr) return;
    bufW = w; bufH = h; bufDpr = dpr;
    var cx = w / 2, cy = h / 2, Rs = 0.46 * Math.min(w, h);

    var t = makeCanvas(w, h, dpr);
    trail = t.c; tctx = t.x;
    tctx.fillStyle = '#05070c';
    tctx.fillRect(0, 0, w, h);

    var bd = makeCanvas(w, h, dpr);
    bd.x.fillStyle = '#05070c';
    bd.x.fillRect(0, 0, w, h);
    var bg = bd.x.createRadialGradient(cx, cy, 0, cx, cy, Rs * 1.08);
    bg.addColorStop(0, 'rgba(18,30,46,1)');
    bg.addColorStop(0.65, 'rgba(10,17,28,1)');
    bg.addColorStop(0.93, 'rgba(7,11,19,1)');
    bg.addColorStop(1, 'rgba(5,7,12,1)');
    bd.x.fillStyle = bg;
    bd.x.fillRect(0, 0, w, h);
    backdrop = bd.c;

    var vg = makeCanvas(w, h, dpr);
    var far = Math.sqrt(cx * cx + cy * cy);
    var v = vg.x.createRadialGradient(cx, cy, Rs * 0.9, cx, cy, Math.max(far, Rs * 0.95));
    v.addColorStop(0, 'rgba(2,3,6,0)');
    v.addColorStop(0.35, 'rgba(2,3,6,0.25)');
    v.addColorStop(1, 'rgba(2,3,6,0.8)');
    vg.x.fillStyle = v;
    vg.x.fillRect(0, 0, w, h);
    vignette = vg.c;
  }

  // ---------- clock, pointer, loop ----------
  // Seeded clock: the chain is lit from frame one; a single preview frame shows the full piece.
  var PREVIEW = /[?&]preview\b/.test(location.search) ||
    /\bis-(preview|thumb)\b/.test(document.documentElement.className + ' ' + (document.body ? document.body.className : ''));
  var T = PREVIEW ? 3.2 : 0.7, last = null;
  var pointer = null;
  try { pointer = G.trackWindowPointer ? G.trackWindowPointer(canvas) : null; } catch (err) { pointer = null; }
  var pInfl = 0, pVx = 1, pVy = 0, eBoost = 0;

  function draw(ctx, size) {
    if (!size) return;
    var w = size.width, h = size.height;
    if (!(w >= 2 && h >= 2)) return;
    ensureBuffers(w, h);

    var now = performance.now();
    var dtc = last === null ? 0 : Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    T += dtc;
    var t = T;

    var cx = w / 2, cy = h / 2, Rs = 0.46 * Math.min(w, h);

    var active = !!(pointer && pointer.active && isFinite(pointer.x) && isFinite(pointer.y));
    var rate = 1 - Math.exp(-dtc * 2.2);
    if (active) {
      var dx = pointer.x - cx, dy = pointer.y - cy, dl = Math.sqrt(dx * dx + dy * dy);
      if (dl > 1) { pVx += (dx / dl - pVx) * rate; pVy += (dy / dl - pVy) * rate; }
    }
    pInfl += ((active ? 1 : 0) - pInfl) * rate;
    eBoost += ((pointer && pointer.down ? 0.1 : 0) - eBoost) * rate;

    var basePsi = C.psi0 + 0.21 * t;
    var psi = basePsi + pInfl * angDiff(Math.atan2(pVy, pVx), basePsi);
    var e = clamp(C.eMid + C.eAmp * Math.sin(0.47 * t) + eBoost, 0.05, 0.93);
    var intro = smooth(clamp01(t / 0.7));
    var childFade = smooth(clamp01((t - 1.4) / 1.6));

    budget.beads = 0; budget.kisses = 0;
    var layers = [];
    for (var i = C.L - 1; i >= 0; i--) layers.push(buildLayer(i, t, e, psi, cx, cy, Rs, childFade));

    stampTrail(tctx, layers, dtc * 60);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, w, h);
    ctx.globalAlpha = 0.6 * intro;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(trail, 0, 0, w, h);
    ctx.globalAlpha = intro;
    for (var l = 0; l < layers.length; l++) renderLayer(ctx, layers[l]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(vignette, 0, 0, w, h);
    ctx.restore();
  }

  G.animate({
    canvas: canvas,
    setup: function (ctx, size) {
      if (size && size.width >= 2 && size.height >= 2) ensureBuffers(size.width, size.height);
    },
    draw: function (ctx, size) { draw(ctx, size); },
    cycle: 300
  });
})();
