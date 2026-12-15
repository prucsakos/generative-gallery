// One Tree Writes Its Black Grammar as the Storm Gathers: an L system that grows over time, read as
// a storm gathering, in greys with a fine film grain. An L system is a string rewritten by rules
// and read by a turtle: F draws a stem, + and - turn, [ and ] save and restore the turtle at a
// fork. The axiom X is rewritten six times by X -> F[+X]F[-X]X, which gives a bare branching tree;
// every tip advances at one speed from the root, so the trunk lengthens and the branches follow.
// While it grows the sky darkens from a pale haze to a heavy overcast of drifting cloud, the wind
// rises and bends the whole tree, rain begins to fall, and late in the run forked lightning
// strikes: a bolt grown by the same kind of grammar, drawn in a fraction of a second. A film grain
// is laid over everything.
//
// Each frame is a pure function of `time`; the trees and bolts are fixed by the seed.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 1308;
  const GROW_SECONDS = 100; // time for the main tree to stand fully grown
  const STORM_SECONDS = 150; // time for the sky to reach its full darkness
  const CYCLE_SECONDS = 190;
  const DEPTHS = 7;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let rng = null;
  let trees = [];
  let bolts = [];
  let perm = null;
  let vals = null;
  let cell = 7;
  let gw = 0;
  let gh = 0;
  let skyCanvas = null;
  let skyCtx = null;
  let skyImage = null;
  let hills = null;
  let veil = null;
  let grain = null;
  let grainPattern = null;
  let rain = [];
  let frameNo = 0;
  let grainX = 0;
  let grainY = 0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, f) {
    return a + (b - a) * f;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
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

  // Smooth value noise in three dimensions, for the clouds.
  function lattice(x, y, z) {
    return vals[perm[(perm[(perm[x & 255] + y) & 255] + z) & 255]];
  }
  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function noise(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const t = fade(z - zi);
    const a = mix(mix(lattice(xi, yi, zi), lattice(xi + 1, yi, zi), u), mix(lattice(xi, yi + 1, zi), lattice(xi + 1, yi + 1, zi), u), v);
    const b = mix(mix(lattice(xi, yi, zi + 1), lattice(xi + 1, yi, zi + 1), u), mix(lattice(xi, yi + 1, zi + 1), lattice(xi + 1, yi + 1, zi + 1), u), v);
    return mix(a, b, t);
  }

  function rewrite(rule, iters) {
    let s = 'X';
    for (let i = 0; i < iters; i++) {
      let out = '';
      for (let k = 0; k < s.length; k++) out += s[k] === 'X' ? rule : s[k];
      s = out;
    }
    return s;
  }

  // Reads the string with a turtle into runs of stem, each with a parent, a turn relative to its
  // parent, a length and a depth in forks; scales the whole to `target` pixels along `dir`.
  function build(rule, iters, angle, jitter, shrink, startHeading, target, dir) {
    const str = rewrite(rule, iters);
    const parent = [];
    const rel = [];
    const len = [];
    const depth = [];
    const heading = [];
    let st = { h: startHeading, parent: -1, run: -1, depth: 0 };
    const stack = [];
    for (let k = 0; k < str.length; k++) {
      const ch = str[k];
      if (ch === 'F') {
        const l = Math.pow(shrink, st.depth);
        if (st.run === -1) {
          parent.push(st.parent);
          rel.push(st.h - (st.parent >= 0 ? heading[st.parent] : 0));
          len.push(l);
          depth.push(st.depth);
          heading.push(st.h);
          st.run = parent.length - 1;
        } else {
          len[st.run] += l;
        }
      } else {
        if (st.run !== -1) {
          st.parent = st.run;
          st.run = -1;
        }
        if (ch === '+') st.h += angle * (1 + rng.range(-jitter, jitter));
        else if (ch === '-') st.h -= angle * (1 + rng.range(-jitter, jitter));
        else if (ch === '[') {
          stack.push({ h: st.h, parent: st.parent, run: -1, depth: st.depth });
          st.depth += 1;
        } else if (ch === ']') {
          st = stack.pop();
        }
      }
    }
    const n = parent.length;
    const ax = new Float32Array(n);
    const ex = new Float32Array(n);
    const ey = new Float32Array(n);
    let extreme = 0;
    for (let i = 0; i < n; i++) {
      const p = parent[i];
      const a = (p >= 0 ? ax[p] : 0) + rel[i];
      ax[i] = a;
      ex[i] = (p >= 0 ? ex[p] : 0) + Math.cos(a) * len[i];
      ey[i] = (p >= 0 ? ey[p] : 0) + Math.sin(a) * len[i];
      if (dir * ey[i] > extreme) extreme = dir * ey[i];
    }
    const scale = target / extreme;
    const dist0 = new Float32Array(n);
    const leaf = new Uint8Array(n).fill(1);
    const L = new Float32Array(n);
    let maxDist = 0;
    for (let i = 0; i < n; i++) {
      L[i] = len[i] * scale;
      const p = parent[i];
      if (p >= 0) leaf[p] = 0;
      dist0[i] = p >= 0 ? dist0[p] + L[p] : 0;
      if (dist0[i] + L[i] > maxDist) maxDist = dist0[i] + L[i];
    }
    return {
      n: n,
      parent: Int32Array.from(parent),
      rel: Float32Array.from(rel),
      len: L,
      depth: Uint8Array.from(depth),
      dist0: dist0,
      leaf: leaf,
      maxDist: maxDist,
      AA: new Float32Array(n),
      SX: new Float32Array(n),
      SY: new Float32Array(n),
      EX: new Float32Array(n),
      EY: new Float32Array(n),
    };
  }

  // Places a tree at (ox, oy), bent by `sway` radians of wind at `time`.
  function pose(t, ox, oy, time, sway, gust) {
    for (let i = 0; i < t.n; i++) {
      const p = t.parent[i];
      const sx = p >= 0 ? t.EX[p] : ox;
      const sy = p >= 0 ? t.EY[p] : oy;
      const bend = sway * (0.3 + 0.2 * t.depth[i]) * (Math.sin(time * 0.35 + t.ph + t.dist0[i] * 0.005) + gust);
      const a = (p >= 0 ? t.AA[p] : 0) + t.rel[i] + bend;
      t.AA[i] = a;
      t.SX[i] = sx;
      t.SY[i] = sy;
      t.EX[i] = sx + Math.cos(a) * t.len[i];
      t.EY[i] = sy + Math.sin(a) * t.len[i];
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    rng = Gallery.createRandom(seed);
    perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = perm[i];
      perm[i] = perm[j];
      perm[j] = t;
    }
    vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) vals[i] = rng.next() * 2 - 1;

    // The trees: one large, on the right third, and two small ones on the ridge behind it.
    const RULE = 'F[+X]F[-X]X';
    const spec = [
      { x: w * 0.66, y: h * 0.93, hgt: h * 0.66, delay: 0, wk: 1, shrink: 0.84, angle: 0.5 },
      { x: w * 0.2, y: h * 0.86, hgt: h * 0.3, delay: 10, wk: 0.5, shrink: 0.82, angle: 0.5 },
      { x: w * 0.38, y: h * 0.835, hgt: h * 0.17, delay: 20, wk: 0.32, shrink: 0.82, angle: 0.5 },
    ];
    trees = spec.slice(0, thumb ? 1 : 3).map(function (s) {
      const t = build(RULE, 6, s.angle, 0.3, s.shrink, -Math.PI / 2, s.hgt, -1);
      t.ox = s.x;
      t.oy = s.y;
      t.delay = s.delay;
      t.wk = s.wk;
      t.ph = rng.range(0, TAU);
      return t;
    });

    // Lightning: bolts grown from a grammar and kept at rest, each with a time to strike.
    bolts = [];
    let when = 62;
    while (when < CYCLE_SECONDS - 12 && bolts.length < 12) {
      const b = build('F[+X]F[-X]X', 4, 0.42, 0.55, 0.8, Math.PI / 2, h * rng.range(0.5, 0.72), 1);
      pose(b, w * rng.range(0.08, 0.92), h * 0.04, 0, 0, 0);
      b.t0 = when;
      bolts.push(b);
      when += rng.range(9, 18) * (1 - 0.45 * smooth(60, 170, when));
    }

    // Clouds are drawn into a small pixel grid and stretched up.
    cell = (thumb ? 14 : 7) * unit;
    gw = Math.ceil(w / cell) + 1;
    gh = Math.ceil(h / cell) + 1;
    const pix = Gallery.createPixelBuffer(gw, gh);
    skyCanvas = pix.canvas;
    skyCtx = pix.ctx;
    skyImage = pix.image;

    hills = layer(ctx, function (c) {
      const ridge = function (base, amp, f1, f2, p) {
        return function (x) {
          return base + Math.sin(x / w * f1 + p) * amp + Math.sin(x / w * f2 + p * 2) * amp * 0.35;
        };
      };
      const far = ridge(h * 0.84, h * 0.025, 5, 17, 1);
      const near = ridge(h * 0.93, h * 0.02, 3.4, 11, 3);
      c.fillStyle = '#2b2b2b';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, far(x));
      c.lineTo(w, h);
      c.fill();
      c.fillStyle = '#080808';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, near(x));
      c.lineTo(w, h);
      c.fill();
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    // A tile of fine grain, laid over everything with a jitter.
    grain = document.createElement('canvas');
    grain.width = 256;
    grain.height = 256;
    const gc = grain.getContext('2d');
    const gi = gc.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) {
      const v = (rng.next() * 255) | 0;
      gi.data[i * 4] = v;
      gi.data[i * 4 + 1] = v;
      gi.data[i * 4 + 2] = v;
      gi.data[i * 4 + 3] = 255;
    }
    gc.putImageData(gi, 0, 0);
    grainPattern = ctx.createPattern(grain, 'repeat');

    rain = [];
    for (let i = 0; i < (thumb ? 0 : 170); i++) {
      rain.push({ x: rng.next(), y: rng.next(), v: rng.range(0.9, 1.5), l: rng.range(0.6, 1.2), a: rng.range(0.4, 1) });
    }
    frameNo = 0;
  }

  // The sky at `time`: pale haze at first, a heavy overcast by the end.
  function paintSky(time, storm) {
    const data = skyImage.data;
    const z = time * 0.018;
    const drift = time * 0.012;
    const thr = mix(0.7, 0.3, storm);
    const top = mix(0.3, 0.06, storm);
    const hor = mix(0.92, 0.62, Math.pow(storm, 1.4));
    const cloudLum = mix(0.62, 0.1, storm);
    for (let j = 0; j < gh; j++) {
      const v = j / (gh - 1);
      const base = mix(top, hor, smooth(0.05, 0.85, v));
      const clear = 1 - smooth(0.7, 0.9, v); // the horizon stays open, so the tree has a light behind it
      for (let i = 0; i < gw; i++) {
        const x = i * cell;
        const y = j * cell;
        const big = noise(x * 0.0017 + drift, y * 0.0034, z) * 0.62 + noise(x * 0.0046 + 31, y * 0.0082, z * 1.4) * 0.28 + noise(x * 0.012 + 7, y * 0.02, z * 2) * 0.1;
        const c = 0.5 + 0.5 * big;
        const amt = smooth(thr - 0.02, thr + 0.2, c) * clear;
        const lum = mix(base, cloudLum * (0.78 + 0.5 * (c - thr)), amt);
        const g = clamp(lum, 0, 1) * 255;
        const o = (j * gw + i) * 4;
        data[o] = g;
        data[o + 1] = g;
        data[o + 2] = g;
        data[o + 3] = 255;
      }
    }
    skyCtx.putImageData(skyImage, 0, 0);
  }

  function drawTree(ctx, t, time, storm) {
    const g = clamp((time - t.delay) / GROW_SECONDS, 0, 1);
    if (g <= 0) return;
    const G = t.maxDist * Math.pow(g, 0.9) * 1.02;
    // The wind rises with the storm and comes in gusts.
    const sway = 0.012 + 0.06 * storm;
    const gust = 0.5 * storm * Math.sin(time * 0.9 + t.ph) * Math.sin(time * 0.23);
    pose(t, t.ox, t.oy, time, sway, gust);
    const paths = [];
    for (let d = 0; d < DEPTHS; d++) paths.push(new Path2D());
    for (let i = 0; i < t.n; i++) {
      const f = clamp((G - t.dist0[i]) / t.len[i], 0, 1);
      if (f <= 0) continue;
      const px = t.SX[i] + (t.EX[i] - t.SX[i]) * f;
      const py = t.SY[i] + (t.EY[i] - t.SY[i]) * f;
      const d = Math.min(t.depth[i], DEPTHS - 1);
      paths[d].moveTo(t.SX[i], t.SY[i]);
      paths[d].lineTo(px, py);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#070707';
    for (let d = 0; d < DEPTHS; d++) {
      ctx.lineWidth = Math.max(0.7, 7 - d * 1.05) * t.wk * unit;
      ctx.stroke(paths[d]);
    }
  }

  function drawBolt(ctx, b, time) {
    const age = time - b.t0;
    if (age < 0 || age > 1.6) return 0;
    // The strike runs down the bolt in a tenth of a second, then it flickers and fades.
    const reach = b.maxDist * clamp(age / 0.11, 0, 1);
    const flick = age < 0.11 ? 1 : (0.55 + 0.45 * Math.sin(age * 38)) * Math.exp(-(age - 0.11) * 3.2);
    const paths = [new Path2D(), new Path2D()];
    for (let i = 0; i < b.n; i++) {
      const f = clamp((reach - b.dist0[i]) / b.len[i], 0, 1);
      if (f <= 0) continue;
      const k = b.depth[i] < 2 ? 0 : 1;
      paths[k].moveTo(b.SX[i], b.SY[i]);
      paths[k].lineTo(b.SX[i] + (b.EX[i] - b.SX[i]) * f, b.SY[i] + (b.EY[i] - b.SY[i]) * f);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255, 255, 255,' + 0.18 * flick + ')';
    ctx.lineWidth = 14 * unit;
    ctx.stroke(paths[0]);
    ctx.lineWidth = 7 * unit;
    ctx.stroke(paths[1]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255, 255, 255,' + 0.95 * flick + ')';
    ctx.lineWidth = 2.6 * unit;
    ctx.stroke(paths[0]);
    ctx.lineWidth = 1.2 * unit;
    ctx.stroke(paths[1]);
    return flick;
  }

  function draw(ctx, size, dt, time) {
    frameNo++;
    const storm = smooth(0, STORM_SECONDS, time);
    paintSky(time, storm);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(skyCanvas, 0, 0, gw * cell, gh * cell);

    // Rain, thin and slanting, begins as the storm nears.
    if (storm > 0.45 && rain.length) {
      const rainK = smooth(0.45, 1, storm);
      ctx.strokeStyle = 'rgba(210, 210, 210,' + 0.2 * rainK + ')';
      ctx.lineWidth = 0.8 * unit;
      ctx.beginPath();
      for (const r of rain) {
        if (r.a > rainK * 1.2) continue;
        const y = ((r.y + time * r.v * 0.9) % 1.1) * size.height;
        const x = (r.x * 1.1 - ((r.y + time * r.v * 0.9) % 1.1) * 0.12) * size.width;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 5 * unit * r.l, y + 18 * unit * r.l);
      }
      ctx.stroke();
    }

    ctx.drawImage(hills, 0, 0, size.width, size.height);
    for (let i = trees.length - 1; i >= 0; i--) drawTree(ctx, trees[i], time, storm);

    // Lightning, and the sheet of light it throws over the sky.
    let flash = 0;
    for (const b of bolts) flash = Math.max(flash, drawBolt(ctx, b, time));
    if (flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 255, 255,' + 0.2 * flash + ')';
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.drawImage(veil, 0, 0, size.width, size.height);

    // Film grain: a tile of noise, moved to a new place every third frame.
    if (frameNo % 3 === 0) {
      grainX = Math.floor(Math.random() * 256);
      grainY = Math.floor(Math.random() * 256);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.18;
    ctx.translate(-grainX, -grainY);
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, size.width + 256, size.height + 256);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS, // the storm has broken; the sky clears and the tree begins again
  });
})();
