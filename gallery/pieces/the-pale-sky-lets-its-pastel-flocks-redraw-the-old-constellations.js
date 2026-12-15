// The Pale Sky Lets Its Pastel Flocks Redraw the Old Constellations: a boids flocking simulation,
// read as an old star chart. Boids are birds that follow three small rules: steer toward the
// average heading of the neighbours, drift toward their centre, and keep clear of any that come
// too close. Here five flocks, each in its own pastel, wheel slowly across a printed chart of the
// sky, and each boid is a star that leaves a thin fading thread behind it. Every sixth boid is a
// brighter, four-pointed star, and each bright star is joined by a fine ink line to its nearest
// bright neighbours in the flock, so the flocks draw and redraw constellations as they drift.
// The chart is printed in faded ink on pale parchment: a graticule, a ring of degrees, a dashed
// ecliptic and a scatter of small named stars.
//
// The flocks run from their seeds; the piece fades and restarts every four minutes.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3961;
  const FLOCKS = 5;
  const PER_FLOCK = 150;
  const TAIL = 30; // points of path remembered for each boid
  const KEEP_EVERY = 3; // a point is kept every this many frames
  const STAR_EVERY = 6; // every sixth boid is a bright star
  const LINK = 128; // how far apart two bright stars may be and still be joined, in pixels
  const INK = [112, 96, 84];
  // Pastels, a little deeper than the paper so they read: rose, sage, powder blue, lavender, apricot.
  const PASTELS = [
    [224, 140, 156],
    [132, 184, 150],
    [126, 168, 218],
    [168, 146, 204],
    [232, 172, 118],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let rng = null;
  let X, Y, VX, VY, species;
  let hx, hy, head, kept;
  let cellHead, cellNext, cols, rows;
  let chart = null;
  let veil = null;
  let frameNo = 0;
  let clock = 0;
  let stars = [];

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
    rng = Gallery.createRandom(seed);
    const per = thumb ? 50 : PER_FLOCK;
    n = FLOCKS * per;
    X = new Float32Array(n);
    Y = new Float32Array(n);
    VX = new Float32Array(n);
    VY = new Float32Array(n);
    species = new Uint8Array(n);
    hx = new Float32Array(n * TAIL);
    hy = new Float32Array(n * TAIL);
    head = new Uint8Array(n);
    kept = new Uint8Array(n);

    // Each flock starts as a loose cloud somewhere on the chart, all heading one way.
    const vmax = 36 * unit;
    for (let f = 0; f < FLOCKS; f++) {
      const fx = w * rng.range(0.1, 0.9);
      const fy = h * rng.range(0.15, 0.85);
      const ang = rng.range(0, TAU);
      for (let k = 0; k < per; k++) {
        const i = f * per + k;
        species[i] = f;
        const r = Math.min(w, h) * 0.18 * Math.sqrt(rng.next());
        const a = rng.range(0, TAU);
        X[i] = (fx + Math.cos(a) * r + w) % w;
        Y[i] = (fy + Math.sin(a) * r + h) % h;
        VX[i] = Math.cos(ang + rng.range(-0.4, 0.4)) * vmax * 0.8;
        VY[i] = Math.sin(ang + rng.range(-0.4, 0.4)) * vmax * 0.8;
        hx[i * TAIL] = X[i];
        hy[i * TAIL] = Y[i];
        kept[i] = 1;
      }
    }
    const cell = 56 * unit;
    cols = Math.ceil(w / cell);
    rows = Math.ceil(h / cell);
    cellHead = new Int32Array(cols * rows);
    cellNext = new Int32Array(n);
    frameNo = 0;

    buildChart(ctx);
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(120, 90, 60, 0)');
      v.addColorStop(1, 'rgba(120, 90, 60, 0.26)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    // Let the flocks form before the first frame.
    for (let t = 0; t < 10; t += 1 / 30) step(1 / 30, t);
    clock = 10;
  }

  // The printed chart: parchment, graticule, degree ring, ecliptic, named stars.
  function buildChart(ctx) {
    const S = Math.min(w, h);
    const cx = w / 2;
    const cy = h / 2;
    const ink = function (a) { return 'rgba(' + INK[0] + ',' + INK[1] + ',' + INK[2] + ',' + a + ')'; };
    chart = layer(ctx, function (c) {
      const g = c.createRadialGradient(cx, cy * 0.9, 0, cx, cy, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#f8f3e6');
      g.addColorStop(1, '#ebe1ca');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);

      // Concentric circles and radial lines about the pole of the chart.
      c.lineWidth = 1;
      c.strokeStyle = ink(0.16);
      for (let r = 0.08 * S; r < Math.hypot(w, h) / 2 + 40; r += 0.085 * S) {
        c.beginPath();
        c.arc(cx, cy, r, 0, TAU);
        c.stroke();
      }
      c.setLineDash([2 * unit, 6 * unit]);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * 0.04 * S, cy + Math.sin(a) * 0.04 * S);
        c.lineTo(cx + Math.cos(a) * Math.hypot(w, h), cy + Math.sin(a) * Math.hypot(w, h));
        c.stroke();
      }
      c.setLineDash([]);

      // The ring of degrees.
      const rr = 0.455 * S;
      c.strokeStyle = ink(0.5);
      c.lineWidth = 1.4 * unit;
      c.beginPath();
      c.arc(cx, cy, rr, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, rr + 0.03 * S, 0, TAU);
      c.stroke();
      for (let d = 0; d < 360; d += 2) {
        const a = (d / 360) * TAU;
        const len = d % 30 === 0 ? 0.03 * S : d % 10 === 0 ? 0.02 * S : 0.01 * S;
        c.lineWidth = (d % 10 === 0 ? 1.3 : 0.8) * unit;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        c.lineTo(cx + Math.cos(a) * (rr + len), cy + Math.sin(a) * (rr + len));
        c.stroke();
      }
      c.fillStyle = ink(0.6);
      c.font = 'italic ' + Math.round(13 * unit) + 'px "Cormorant Garamond", Georgia, serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let d = 0; d < 360; d += 30) {
        const a = (d / 360) * TAU - Math.PI / 2;
        c.fillText(String(d), cx + Math.cos(a) * (rr + 0.058 * S), cy + Math.sin(a) * (rr + 0.058 * S));
      }

      // The ecliptic: a dashed ellipse tilted across the chart.
      c.save();
      c.translate(cx, cy);
      c.rotate(-0.38);
      c.strokeStyle = ink(0.42);
      c.lineWidth = 1.3 * unit;
      c.setLineDash([10 * unit, 7 * unit]);
      c.beginPath();
      c.ellipse(0, 0, 0.74 * Math.max(w, h) * 0.6, 0.22 * S, 0, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.restore();

      // Small named stars: a cross, a glyph and a Greek letter.
      const letters = 'αβγδεζηθικλμνξοπρστυφχψω';
      const lr = Gallery.createRandom(seed + 1);
      c.font = 'italic ' + Math.round(14 * unit) + 'px "Cormorant Garamond", Georgia, serif';
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      for (let i = 0; i < 70; i++) {
        const x = lr.next() * w;
        const y = lr.next() * h;
        const s = (1.5 + lr.next() * 2.2) * unit;
        c.strokeStyle = ink(0.5);
        c.lineWidth = 1 * unit;
        c.beginPath();
        c.moveTo(x - s, y);
        c.lineTo(x + s, y);
        c.moveTo(x, y - s);
        c.lineTo(x, y + s);
        c.stroke();
        if (i < letters.length) {
          c.fillStyle = ink(0.5);
          c.fillText(letters[i], x + s + 3 * unit, y - s);
        }
      }
      // Fine field stars.
      c.fillStyle = ink(0.28);
      for (let i = 0; i < 360; i++) {
        c.fillRect(lr.next() * w, lr.next() * h, 1.1 * unit, 1.1 * unit);
      }
    });
  }

  // Advance every boid by `dt` seconds.
  function step(dt, time) {
    frameNo++;
    const R = 56 * unit; // how far a boid looks
    const R2 = R * R;
    const SEP = 22 * unit;
    const vmax = 38 * unit;
    const vmin = 20 * unit;

    cellHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const cx = clamp((X[i] / R) | 0, 0, cols - 1);
      const cy = clamp((Y[i] / R) | 0, 0, rows - 1);
      const c = cy * cols + cx;
      cellNext[i] = cellHead[c];
      cellHead[c] = i;
    }
    const keep = frameNo % KEEP_EVERY === 0;
    for (let i = 0; i < n; i++) {
      const x = X[i];
      const y = Y[i];
      const sp = species[i];
      let ax = 0;
      let ay = 0;
      let mx = 0;
      let my = 0;
      let cnt = 0;
      let sx = 0;
      let sy = 0;
      const gx = clamp((x / R) | 0, 0, cols - 1);
      const gy = clamp((y / R) | 0, 0, rows - 1);
      for (let oy = -1; oy <= 1; oy++) {
        const yy = (gy + oy + rows) % rows;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = (gx + ox + cols) % cols;
          for (let j = cellHead[yy * cols + xx]; j !== -1; j = cellNext[j]) {
            if (j === i) continue;
            let dx = X[j] - x;
            let dy = Y[j] - y;
            if (dx > w / 2) dx -= w;
            else if (dx < -w / 2) dx += w;
            if (dy > h / 2) dy -= h;
            else if (dy < -h / 2) dy += h;
            const d2 = dx * dx + dy * dy;
            if (d2 >= R2 || d2 < 0.0001) continue;
            const d = Math.sqrt(d2);
            if (d < SEP) {
              // Keep clear of anyone, in any flock.
              const k = (1 - d / SEP) / d;
              sx -= dx * k;
              sy -= dy * k;
            }
            if (species[j] === sp) {
              ax += VX[j];
              ay += VY[j];
              mx += dx;
              my += dy;
              cnt++;
            }
          }
        }
      }
      let fx = sx * 70 * unit;
      let fy = sy * 70 * unit;
      if (cnt > 0) {
        fx += (ax / cnt - VX[i]) * 1.5 + (mx / cnt) * 0.22;
        fy += (ay / cnt - VY[i]) * 1.5 + (my / cnt) * 0.22;
      }
      // A slow wandering current so the flocks keep wheeling instead of settling.
      const wind = Math.sin(x * 0.0045 + time * 0.05) + Math.cos(y * 0.0052 - time * 0.04);
      fx += Math.cos(wind * 1.7) * 9 * unit;
      fy += Math.sin(wind * 1.7) * 9 * unit;
      VX[i] += fx * dt;
      VY[i] += fy * dt;
      const v = Math.sqrt(VX[i] * VX[i] + VY[i] * VY[i]) + 0.0001;
      const target = clamp(v, vmin, vmax);
      VX[i] *= target / v;
      VY[i] *= target / v;
      X[i] = (x + VX[i] * dt + w) % w;
      Y[i] = (y + VY[i] * dt + h) % h;
      if (keep) {
        const hd = (head[i] + 1) % TAIL;
        head[i] = hd;
        hx[i * TAIL + hd] = X[i];
        hy[i * TAIL + hd] = Y[i];
        if (kept[i] < TAIL) kept[i]++;
      }
    }
  }

  function star(ctx, x, y, r) {
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
  }

  function draw(ctx, size, dt, time) {
    const d = clamp(time - clock, 0, 0.1);
    clock = time;
    step(d, time);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(chart, 0, 0, size.width, size.height);

    // Threads: each boid's recent path, strongest at the head. One path per flock per strength.
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.15 * unit;
    const STR = 3;
    const threads = [];
    for (let f = 0; f < FLOCKS * STR; f++) threads.push(new Path2D());
    for (let i = 0; i < n; i++) {
      const cnt = kept[i];
      let hd = head[i];
      let x1 = hx[i * TAIL + hd];
      let y1 = hy[i * TAIL + hd];
      for (let s = 1; s < cnt; s++) {
        hd = (hd + TAIL - 1) % TAIL;
        const x0 = hx[i * TAIL + hd];
        const y0 = hy[i * TAIL + hd];
        const jump = Math.abs(x1 - x0) > size.width * 0.5 || Math.abs(y1 - y0) > size.height * 0.5;
        if (!jump) {
          const b = clamp(((1 - s / TAIL) * STR) | 0, 0, STR - 1);
          const p = threads[species[i] * STR + b];
          p.moveTo(x0, y0);
          p.lineTo(x1, y1);
        }
        x1 = x0;
        y1 = y0;
      }
    }
    for (let f = 0; f < FLOCKS; f++) {
      const c = PASTELS[f];
      for (let b = 0; b < STR; b++) {
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.16 + 0.2 * b) + ')';
        ctx.stroke(threads[f * STR + b]);
      }
    }

    // Constellations: bright stars joined to their near bright neighbours in the same flock.
    const bright = [];
    for (let i = 0; i < n; i += STAR_EVERY) bright.push(i);
    const lines = [new Path2D(), new Path2D(), new Path2D()];
    for (let a = 0; a < bright.length; a++) {
      const i = bright[a];
      let links = 0;
      for (let b = a + 1; b < bright.length && links < 3; b++) {
        const j = bright[b];
        if (species[j] !== species[i]) continue;
        const dx = X[j] - X[i];
        const dy = Y[j] - Y[i];
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > LINK * unit) continue;
        const k = clamp(((1 - dist / (LINK * unit)) * 3) | 0, 0, 2);
        lines[k].moveTo(X[i], Y[i]);
        lines[k].lineTo(X[j], Y[j]);
        links++;
      }
    }
    ctx.lineWidth = 0.9 * unit;
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = 'rgba(' + INK[0] + ',' + INK[1] + ',' + INK[2] + ',' + (0.14 + 0.16 * k) + ')';
      ctx.stroke(lines[k]);
    }

    // The stars: small dots for every boid, four-pointed stars for the bright ones.
    for (let f = 0; f < FLOCKS; f++) {
      const c = PASTELS[f];
      const dots = new Path2D();
      const stars4 = new Path2D();
      for (let i = f; i < n; i++) {
        if (species[i] !== f) continue;
        if (i % STAR_EVERY === 0) star(stars4, X[i], Y[i], 5.4 * unit);
        else {
          dots.moveTo(X[i] + 1.5 * unit, Y[i]);
          dots.arc(X[i], Y[i], 1.5 * unit, 0, TAU);
        }
      }
      ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.95)';
      ctx.fill(dots);
      ctx.fill(stars4);
      ctx.strokeStyle = 'rgba(' + (c[0] * 0.62) + ',' + (c[1] * 0.62) + ',' + (c[2] * 0.62) + ',0.7)';
      ctx.lineWidth = 0.7 * unit;
      ctx.stroke(stars4);
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 240,
  });
})();
