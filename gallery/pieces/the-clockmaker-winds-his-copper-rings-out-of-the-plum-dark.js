// The Clockmaker Winds His Copper Rings Out of the Plum Dark: a cellular automaton, read as a
// clockmaker at work. A one-dimensional cellular automaton is a row of cells, each alive or dead,
// and a rule that decides every cell's next state from itself and its two neighbours. Here the
// row is bent into a ring, and each new generation is a new ring laid outside the last, so the
// automaton grows outward from the centre of a watch dial one ring at a time. The rules are
// elementary rules 90, 150 and 18, which are mirror-symmetric, and the first ring is seeded
// six-fold, so the rings knit into gear-like mandalas: nested triangles, toothed wheels, lace.
// Live cells are brushed copper, lit as spun metal is lit, with a bright band that turns with the
// angle; dead cells are recessed plum and burgundy. Over it all sits a dial: a minute track, twelve
// hour marks, a slow hour and minute hand and a second hand that steps once a second.
//
// Rings are laid down in order as time passes; when the dial is full it holds, then fades.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 4417;
  const RING_SECONDS = 0.8; // time for each new generation to appear
  const HOLD_SECONDS = 26; // time the finished dial is held before the fade
  const RULES = [90];
  const RULE_BAND = 17; // generations per rule
  const SEED_BITS = 0b1011001101000110; // the first ring's pattern, repeated six times

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let S = 1;
  let cx = 0;
  let cy = 0;
  let r0 = 0;
  let t = 7; // ring thickness
  let R = 0; // rings
  let counts = [];
  let states = [];
  let dial = null;
  let dialCtx = null;
  let face = null;
  let veil = null;
  let drawnTo = 0;
  let rng = null;
  let lastTime = 0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, f) {
    return a + (b - a) * f;
  }
  function smooth(a, b, v) {
    const u = clamp((v - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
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

  // Runs the automaton: ring k from ring k-1, matching cells by angle where the counts differ.
  function grow() {
    counts = [];
    states = [];
    const rMax = Math.hypot(w, h) / 2 + 12 * unit;
    R = Math.ceil((rMax - r0) / t);
    let prev = 48;
    for (let k = 0; k < R; k++) {
      const r = r0 + (k + 0.5) * t;
      const n = Math.max(prev, Math.round((TAU * r) / (1.3 * t) / 12) * 12);
      counts.push(n);
      prev = n;
    }
    for (let k = 0; k < R; k++) {
      const n = counts[k];
      const row = new Uint8Array(n);
      // A six-fold seed: one uneven 16-step pattern repeated six times round the ring.
      const seedRing = function () {
        for (let j = 0; j < n; j++) row[j] = (SEED_BITS >> Math.floor(((((j + 0.5) / n) * 6) % 1) * 16)) & 1;
      };
      if (k === 0) {
        seedRing();
      } else {
        const rule = RULES[Math.floor(k / RULE_BAND) % RULES.length];
        const pn = counts[k - 1];
        const before = states[k - 1];
        const at = function (angle) {
          return before[(((Math.floor(angle * pn) % pn) + pn) % pn)];
        };
        for (let j = 0; j < n; j++) {
          const a = (j + 0.5) / n;
          const idx = at(a - 1 / n) * 4 + at(a) * 2 + at(a + 1 / n);
          row[j] = (rule >> idx) & 1;
        }
        // Rules 90, 150 and 18 cannot bring a dead ring back, so a ring that dies is re-seeded.
        let alive = 0;
        for (let j = 0; j < n; j++) alive += row[j];
        if (alive < n * 0.03) seedRing();
      }
      states.push(row);
    }
  }

  // Spun-metal light: a bright band, mirrored across the dial, that follows the angle.
  function metal(a) {
    const c = Math.cos(a - 0.85);
    return 0.32 + 0.68 * Math.pow(c * c, 1.6);
  }

  function drawRing(k) {
    const n = counts[k];
    const row = states[k];
    const inner = r0 + k * t + t * 0.09;
    const outer = r0 + (k + 1) * t - t * 0.09;
    const dark = 1 - 0.22 * (k / R); // the metal darkens slowly toward the rim
    const dA = TAU / n;
    for (let j = 0; j < n; j++) {
      const a0 = j * dA + dA * 0.07;
      const a1 = (j + 1) * dA - dA * 0.07;
      const L = metal((a0 + a1) * 0.5) * dark * (0.93 + 0.14 * rng.next());
      let r;
      let g;
      let b;
      if (row[j]) {
        // Brushed copper from dark to bright by the light on it.
        r = mix(96, 252, L);
        g = mix(48, 176, L * L);
        b = mix(30, 112, L * L);
      } else {
        // Recessed plum, with burgundy in alternate rings.
        const wine = k % 3 === 0 ? 1 : 0;
        r = mix(34, 64, L) + wine * 22;
        g = mix(12, 22, L);
        b = mix(34, 54, L) - wine * 8;
      }
      dialCtx.fillStyle = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
      dialCtx.beginPath();
      dialCtx.arc(cx, cy, outer, a0, a1);
      dialCtx.arc(cx, cy, inner, a1, a0, true);
      dialCtx.closePath();
      dialCtx.fill();
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    S = Math.min(w, h);
    cx = w / 2;
    cy = h / 2;
    r0 = 0.05 * S;
    t = (thumb ? 12 : 7.2) * unit;
    rng = Gallery.createRandom(seed);
    grow();
    drawnTo = 0;
    lastTime = 0;

    // The dial plate: dark plum with faint concentric rules at every ring.
    dial = layer(ctx, function (c) {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) / 2);
      g.addColorStop(0, '#2a0e26');
      g.addColorStop(1, '#0d0510');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(120, 36, 70, 0.1)';
      c.lineWidth = 1;
      for (let k = 0; k <= R; k += 1) {
        c.beginPath();
        c.arc(cx, cy, r0 + k * t, 0, TAU);
        c.stroke();
      }
    });
    dialCtx = dial.getContext('2d');
    dialCtx.setTransform(ctx.getTransform());

    // The face: a dark band with the minute track, twelve hour marks and two copper rails.
    face = layer(ctx, function (c) {
      const rIn = 0.4 * S;
      const rOut = 0.475 * S;
      c.fillStyle = 'rgba(16, 4, 18, 0.72)';
      c.beginPath();
      c.arc(cx, cy, rOut, 0, TAU);
      c.arc(cx, cy, rIn, 0, TAU, true);
      c.fill();
      c.lineCap = 'round';
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU - Math.PI / 2;
        const hour = i % 5 === 0;
        const r1 = hour ? rIn + (rOut - rIn) * 0.18 : rIn + (rOut - rIn) * 0.58;
        const r2 = rOut - (rOut - rIn) * 0.08;
        c.strokeStyle = hour ? 'rgb(246, 178, 118)' : 'rgba(214, 138, 86, 0.85)';
        c.lineWidth = (hour ? 3.2 : 1.3) * unit;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        c.stroke();
      }
      for (const rr of [rIn, rOut]) {
        c.strokeStyle = 'rgb(204, 124, 74)';
        c.lineWidth = 2.2 * unit;
        c.beginPath();
        c.arc(cx, cy, rr, 0, TAU);
        c.stroke();
        c.strokeStyle = 'rgba(255, 214, 170, 0.35)';
        c.lineWidth = 0.8 * unit;
        c.beginPath();
        c.arc(cx, cy, rr + 1.6 * unit, 0, TAU);
        c.stroke();
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(cx, cy, S * 0.45, cx, cy, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 1, 8, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // A tapered hand pointing at angle `a`, with a short tail behind the pivot.
  function hand(ctx, a, length, tail, width, fill, edge, shadow) {
    ctx.save();
    ctx.translate(cx + (shadow ? 3 * unit : 0), cy + (shadow ? 4 * unit : 0));
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-tail, -width * 0.6);
    ctx.lineTo(length * 0.18, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(length * 0.18, width);
    ctx.lineTo(-tail, width * 0.6);
    ctx.closePath();
    ctx.fillStyle = shadow ? 'rgba(0, 0, 0, 0.4)' : fill;
    ctx.fill();
    if (!shadow) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1 * unit;
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    lastTime = time;
    while (drawnTo < R && time >= drawnTo * RING_SECONDS) {
      drawRing(drawnTo);
      drawnTo++;
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(dial, 0, 0, size.width, size.height);

    // The front: a thin line of light where the newest ring is being laid.
    if (drawnTo < R) {
      const front = r0 + Math.min(R, time / RING_SECONDS) * t;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255, 186, 130, 0.22)';
      ctx.lineWidth = 3 * unit;
      ctx.beginPath();
      ctx.arc(cx, cy, front, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.drawImage(face, 0, 0, size.width, size.height);

    // Hands. The minute hand takes 150 s a turn, the hour hand twelve times that, and the second
    // hand steps once a second with a small overshoot, like an escapement.
    const minute = -Math.PI / 2 + (time * TAU) / 150;
    const hour = -Math.PI / 2 + 0.9 + (time * TAU) / 1800;
    const frac = time % 1;
    const step = Math.floor(time) + (1 - Math.exp(-frac * 16) * Math.cos(frac * 26));
    const second = -Math.PI / 2 + (step * TAU) / 60;
    hand(ctx, hour, 0.27 * S, 0.05 * S, 0.014 * S, '#8a2447', '#f2a874', true);
    hand(ctx, minute, 0.39 * S, 0.06 * S, 0.01 * S, '#8a2447', '#f2a874', true);
    hand(ctx, hour, 0.27 * S, 0.05 * S, 0.014 * S, '#7a1c40', '#f2a874', false);
    hand(ctx, minute, 0.39 * S, 0.06 * S, 0.01 * S, '#9a2a50', '#f6b886', false);
    // Second hand: a thin copper needle with a counterweight.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(second);
    ctx.strokeStyle = 'rgb(246, 178, 118)';
    ctx.lineWidth = 1.6 * unit;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.08 * S, 0);
    ctx.lineTo(0.43 * S, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgb(246, 178, 118)';
    ctx.beginPath();
    ctx.arc(-0.08 * S, 0, 4.5 * unit, 0, TAU);
    ctx.fill();
    ctx.restore();
    // The centre cap.
    const cap = ctx.createRadialGradient(cx - 3 * unit, cy - 3 * unit, 0, cx, cy, 0.024 * S);
    cap.addColorStop(0, '#ffd8a8');
    cap.addColorStop(0.5, '#c8783f');
    cap.addColorStop(1, '#5a2418');
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.arc(cx, cy, 0.022 * S, 0, TAU);
    ctx.fill();

    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () {
      return drawnTo >= R && lastTime > R * RING_SECONDS + HOLD_SECONDS;
    },
    cycle: 220, // seconds, in case the window is so large the dial never completes
  });
})();
