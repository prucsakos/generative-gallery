// Sixty Blue Threads Slip Out of Step as the Loom Carries One Amber Pick: Lissajous curves with
// drifting phases, read as a loom weaving cloth. A Lissajous curve is the path of a point that swings
// left and right at one rate while it swings up and down at another; with rates 3 and 4 the path is
// a knot of loops, and shifting the phase of either swing slides the whole knot around. Here sixty
// such curves are drawn at once, each a little further along in phase than the one before, so the
// family forms a ribbon of threads, a cloth, that folds and unfolds as the phases drift: the step
// between neighbours itself swells and shrinks, and both phases creep forward in time. The threads
// are deep blues, from midnight to cobalt to a pale steel, laid in light so that where they cross the
// cloth glows. One thread in the middle is amber, the pick, with a small warm shuttle riding along it.
// A fine warp of upright threads is laid behind, as on a loom. The cloth is woven in from the first
// thread to the last over the first forty seconds, and then it drifts on.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3377;
  const THREADS = 60;
  const POINTS = 520;
  const RATE_X = 3;
  const RATE_Y = 4;
  const WEAVE_SECONDS = 40;
  const AMBER = 30; // which thread is the pick
  const CYCLE_SECONDS = 200;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let phase0 = [0, 0];
  let backdrop = null;
  let veil = null;
  const U = new Float32Array(POINTS + 1);
  const SU = new Float32Array(POINTS + 1);
  const SV = new Float32Array(POINTS + 1);

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);
    phase0 = [rng.range(0, TAU), rng.range(0, TAU)];
    for (let i = 0; i <= POINTS; i++) U[i] = (i / POINTS) * TAU;

    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#060a1c');
      g.addColorStop(1, '#02030c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.5);
      glow.addColorStop(0, 'rgba(24, 46, 120, 0.4)');
      glow.addColorStop(1, 'rgba(24, 46, 120, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      // The warp: fine upright threads across the whole window, with a slightly heavier one now and then.
      const gap = 7 * unit;
      for (let x = gap / 2, i = 0; x < w; x += gap, i++) {
        c.fillStyle = i % 8 === 0 ? 'rgba(120, 150, 230, 0.12)' : 'rgba(90, 120, 210, 0.055)';
        c.fillRect(x, 0, i % 8 === 0 ? 1.2 * unit : 0.8 * unit, h);
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 2, 8, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function tone(f) {
    // Midnight, cobalt, then a pale steel at the far end of the cloth.
    if (f < 0.55) {
      const k = f / 0.55;
      return [24 + 24 * k, 50 + 56 * k, 128 + 70 * k];
    }
    const k = (f - 0.55) / 0.45;
    return [48 + 84 * k, 106 + 74 * k, 198 + 40 * k];
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const ax = w * 0.43;
    const ay = h * 0.4;
    const cx = w / 2;
    const cy = h / 2;
    // The step between neighbouring threads swells and shrinks; both phases creep on.
    const stepX = 0.055 + 0.022 * Math.sin(time * 0.031);
    const stepY = 0.036 + 0.016 * Math.sin(time * 0.027 + 1.4);
    const px = phase0[0] + time * 0.045;
    const py = phase0[1] + time * 0.033;

    const woven = clamp(time / WEAVE_SECONDS, 0, 1);
    const count = Math.max(1, Math.floor(THREADS * (woven * woven * (3 - 2 * woven))));
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    for (let k = 0; k < count; k++) {
      const f = k / (THREADS - 1);
      const phx = px + k * stepX;
      const phy = py + k * stepY;
      const c = tone(f);
      const isPick = k === AMBER;
      ctx.beginPath();
      for (let i = 0; i <= POINTS; i++) {
        const x = cx + ax * Math.sin(RATE_X * U[i] + phx);
        const y = cy + ay * Math.sin(RATE_Y * U[i] + phy);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (isPick) {
        ctx.lineWidth = 6 * unit;
        ctx.strokeStyle = 'rgba(255, 150, 60, 0.12)';
        ctx.stroke();
        ctx.lineWidth = 2.1 * unit;
        ctx.strokeStyle = 'rgba(255, 168, 78, 0.9)';
        ctx.stroke();
      } else {
        ctx.lineWidth = 1.05 * unit;
        ctx.strokeStyle = 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',0.42)';
        ctx.stroke();
      }
    }

    // The shuttle: a small warm bead riding along the amber thread.
    if (count > AMBER) {
      const u = time * 0.16;
      const phx = px + AMBER * stepX;
      const phy = py + AMBER * stepY;
      const sx = cx + ax * Math.sin(RATE_X * u + phx);
      const sy = cy + ay * Math.sin(RATE_Y * u + phy);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 20 * unit);
      g.addColorStop(0, 'rgba(255, 230, 190, 0.95)');
      g.addColorStop(0.3, 'rgba(255, 150, 60, 0.45)');
      g.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 22 * unit, sy - 22 * unit, 44 * unit, 44 * unit);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
