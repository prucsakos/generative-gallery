// The Reef Packs Its Silver Rounds Close in the Slow Grey Water: circle packing, read as a coral
// reef in monochrome with fine grain. Circle packing fills a space with circles that never
// overlap: big circles are placed first, and ever smaller ones are fitted into the gaps between
// them, until almost no bare space is left. Here every circle is a coral head. Some are tube coral
// drawn as rings, some are brain coral drawn as short meandering arcs, some are fans of fine
// radial ribs, and some are crowds of polyp dots. The heads settle in one at a time, the largest
// first, each swelling up from nothing, and then the whole reef breathes: the heads swell and
// shrink a little, the ribs turn very slowly, and a band of pale light sweeps across the water and
// lifts the heads it passes. Everything is grey, from near black to ivory, under a fine grain that
// flickers like film.
//
// The reef fills in over about 80 seconds, stands a while, then fades and settles again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 9035;
  const SETTLE_SECONDS = 80; // the last head begins to swell about here
  const SWELL_SECONDS = 7;
  const CYCLE_SECONDS = 140;
  const GRAIN_SIZE = 160;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let heads = [];
  let backdrop = null;
  let veil = null;
  let grain = null;
  let grainShift = { x: 0, y: 0, at: -1 };
  const grainRandom = Gallery.createRandom(seed + 77);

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

    const placed = Gallery.packCirclesDescending(rng, size, {
      attempts: 16000,
      biggest: 0.115,
      smallest: 0.0065,
      power: 2.4,
      gap: 3.2 * unit,
    });
    let biggest = 1;
    for (const c of placed) biggest = Math.max(biggest, c.r);
    heads = placed.map(function (c) {
      const size01 = c.r / biggest;
      // The big heads settle first, the small ones fill in after, with a little disorder.
      const birth = 2 + (SETTLE_SECONDS - 2) * Math.pow(1 - size01, 0.7) * rng.range(0.85, 1.0) + rng.range(0, 6);
      const k = rng.next();
      const type = c.r < 5 * unit ? 4 : k < 0.3 ? 0 : k < 0.52 ? 1 : k < 0.78 ? 2 : 3;
      const arcs = [];
      if (type === 3) {
        const n = 6 + Math.floor(rng.next() * 6);
        for (let i = 0; i < n; i++) arcs.push({ a: rng.range(0, TAU), s: rng.range(0.5, 2.2), q: rng.range(0.25, 0.92) });
      }
      return {
        x: c.x,
        y: c.y,
        r: c.r,
        birth: birth,
        type: type,
        tone: rng.range(0.42, 1),
        spin: rng.range(-0.05, 0.05),
        phase: rng.range(0, TAU),
        arcs: arcs,
      };
    });
    heads.sort(function (a, b) {
      return b.r - a.r; // large heads under small ones does not matter, they never overlap
    });

    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1b1c1d');
      g.addColorStop(0.5, '#0e0f10');
      g.addColorStop(1, '#050506');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A shaft of pale light from above, off to one side.
      const s = c.createRadialGradient(w * 0.7, -h * 0.1, 0, w * 0.7, -h * 0.1, h * 1.2);
      s.addColorStop(0, 'rgba(210, 212, 214, 0.2)');
      s.addColorStop(1, 'rgba(210, 212, 214, 0)');
      c.fillStyle = s;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    grain = Gallery.createGrainPattern(ctx, seed, GRAIN_SIZE);
  }

  function shade(v, alpha) {
    const g = Math.round(clamp(v, 0, 1) * 255);
    return 'rgba(' + g + ',' + g + ',' + Math.min(255, g + 3) + ',' + alpha + ')';
  }

  function drawHead(ctx, c, R, light, time, e) {
    const x = c.x;
    const y = c.y;
    const lit = c.tone * light;
    // The body: a dark disc with a faint rim, so each head stands off the water.
    ctx.fillStyle = shade(0.07 + 0.05 * lit, 0.92 * e);
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 1.1 * unit;
    ctx.strokeStyle = shade(0.55 * lit, 0.7 * e);
    ctx.stroke();
    if (R < 5 * unit) {
      ctx.fillStyle = shade(0.8 * lit, 0.9 * e);
      ctx.beginPath();
      ctx.arc(x, y, R * 0.45, 0, TAU);
      ctx.fill();
      return;
    }
    if (c.type === 0) {
      // Tube coral: rings, thinning toward the centre.
      const step = 3.4 * unit;
      const n = Math.max(1, Math.floor((R - 2 * unit) / step));
      ctx.lineWidth = 1 * unit;
      for (let k = 1; k <= n; k++) {
        const rr = R - k * step;
        if (rr <= 0.6) break;
        ctx.strokeStyle = shade((0.9 - 0.4 * (k / n)) * lit, (0.85 - 0.3 * (k / n)) * e);
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, TAU);
        ctx.stroke();
      }
    } else if (c.type === 1) {
      // Fan coral: fine ribs from a small hub to near the rim, turning very slowly.
      const count = Math.max(10, Math.floor((TAU * R) / (4.2 * unit)));
      const a0 = c.phase + time * c.spin;
      ctx.lineWidth = 0.9 * unit;
      ctx.strokeStyle = shade(0.85 * lit, 0.8 * e);
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const a = a0 + (i / count) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const r0 = R * (i % 2 ? 0.34 : 0.22);
        ctx.moveTo(x + ca * r0, y + sa * r0);
        ctx.lineTo(x + ca * R * 0.9, y + sa * R * 0.9);
      }
      ctx.stroke();
      ctx.fillStyle = shade(0.95 * lit, 0.9 * e);
      ctx.beginPath();
      ctx.arc(x, y, R * 0.12, 0, TAU);
      ctx.fill();
    } else if (c.type === 2) {
      // Polyps: rings of small bright dots.
      ctx.fillStyle = shade(0.95 * lit, 0.9 * e);
      ctx.beginPath();
      const a0 = c.phase + time * c.spin * 0.6;
      const rings = [0.8, 0.55, 0.3];
      for (let q = 0; q < rings.length; q++) {
        const rr = R * rings[q];
        const dot = Math.max(0.9, R * 0.045) * (1 - 0.15 * q);
        const count = Math.max(5, Math.floor((TAU * rr) / (dot * 3.4)));
        for (let i = 0; i < count; i++) {
          const a = a0 * (q % 2 ? -1 : 1) + (i / count) * TAU;
          const px = x + Math.cos(a) * rr;
          const py = y + Math.sin(a) * rr;
          ctx.moveTo(px + dot, py);
          ctx.arc(px, py, dot, 0, TAU);
        }
      }
      ctx.moveTo(x + R * 0.1, y);
      ctx.arc(x, y, R * 0.1, 0, TAU);
      ctx.fill();
    } else {
      // Brain coral: short meandering arcs at different radii.
      ctx.lineWidth = Math.max(1, R * 0.045);
      ctx.strokeStyle = shade(0.9 * lit, 0.85 * e);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const a0 = time * c.spin * 0.5;
      for (let i = 0; i < c.arcs.length; i++) {
        const arc = c.arcs[i];
        const rr = R * arc.q;
        ctx.moveTo(x + Math.cos(arc.a + a0) * rr, y + Math.sin(arc.a + a0) * rr);
        ctx.arc(x, y, rr, arc.a + a0, arc.a + a0 + arc.s);
      }
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    // The sweeping band of light: where a head stands along it, it is lifted.
    const ang = -0.5;
    const dirx = Math.cos(ang);
    const diry = Math.sin(ang);
    const span = Math.abs(w * dirx) + Math.abs(h * diry);
    const pos = (((time * 0.025) % 1.3) - 0.15) * span;
    const sigma = span * 0.12;

    for (let i = 0; i < heads.length; i++) {
      const c = heads[i];
      const t = clamp((time - c.birth) / SWELL_SECONDS, 0, 1);
      if (t <= 0) continue;
      const e = t * t * (3 - 2 * t);
      const along = c.x * dirx + c.y * diry - Math.min(0, w * dirx) - Math.min(0, h * diry);
      const d = (along - pos) / sigma;
      const light = 0.72 + 0.5 * Math.exp(-d * d * 0.5);
      const R = c.r * e * (1 + 0.012 * Math.sin(time * 0.55 + c.phase));
      drawHead(ctx, c, R, light, time, e);
    }

    // Fine film grain, flickering a few times a second.
    const slot = Math.floor(time * 10);
    if (slot !== grainShift.at) {
      grainShift = { x: grainRandom.next() * GRAIN_SIZE, y: grainRandom.next() * GRAIN_SIZE, at: slot };
    }
    ctx.save();
    ctx.globalAlpha = 0.085;
    ctx.globalCompositeOperation = 'overlay';
    ctx.translate(-grainShift.x, -grainShift.y);
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, size.width + GRAIN_SIZE, size.height + GRAIN_SIZE);
    ctx.restore();

    ctx.globalAlpha = 1;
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
