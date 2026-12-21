// The Frost Writes Its Ivory Ferns Across the Indigo Pane: an L system that grows over time,
// read as frost on a window, in ivory lines on deep indigo. An L system is a string that is
// rewritten again and again by simple rules, then read as drawing orders. Here the axiom is X and the
// rule is X -> F[+X]F[-X]+X: F means draw forward, + and - turn, and [ ] start and end a
// side branch. After six rewrites the string holds some seven hundred branch tips, and a turtle reads it into
// a fern-like crystal. Each of nine crystals starts at an edge of the pane and its own turns are slightly
// jittered, so no two ferns are alike. They do not appear at once: a growth front travels out along every
// branch of every crystal at the same pace, so the frost creeps in from the edges and the ferns
// unfold tip by tip, and when the pane is full it rests, then the frost clears and grows again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const CRYSTALS = 10;
  const ITERATIONS = 6;
  const GROW = 90; // seconds for a crystal to grow to its full reach
  const ANGLE = 0.44; // base turning angle, in radians (about 25 degrees)

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let crystals = [];

  // The L system: rewrite the axiom, then read it off.
  function expand() {
    let s = 'X';
    for (let i = 0; i < ITERATIONS; i++) {
      let next = '';
      for (let k = 0; k < s.length; k++) {
        const c = s[k];
        if (c === 'X') next += 'F[+X]F[-X]+X';
        else next += c; // F stays F, so every stem is one short step and the branching runs all the way down
      }
      s = next;
    }
    return s;
  }
  const WORD = expand();

  // A turtle reads the word into segments. Each segment keeps how far along its branch path
  // it begins (s0), so one growth front can run out along every branch together.
  function build(rootX, rootY, heading, reach, swing) {
    const segs = [];
    const stack = [];
    let x = 0;
    let y = 0;
    let dir = heading;
    let s = 0;
    let depth = 0;
    let far = 0;
    const jitter = function () {
      return (rng.next() - 0.5) * 0.28;
    };
    for (let k = 0; k < WORD.length; k++) {
      const c = WORD[k];
      if (c === 'F') {
        const nx = x + Math.cos(dir);
        const ny = y + Math.sin(dir);
        segs.push({ x0: x, y0: y, x1: nx, y1: ny, s0: s, depth: depth, drawn: 0 });
        x = nx;
        y = ny;
        s += 1;
        const d = Math.hypot(x, y);
        if (d > far) far = d;
      } else if (c === '+') dir += ANGLE * swing + jitter();
      else if (c === '-') dir -= ANGLE * swing + jitter();
      else if (c === '[') {
        stack.push([x, y, dir, s, depth]);
        depth++;
      } else if (c === ']') {
        const st = stack.pop();
        x = st[0];
        y = st[1];
        dir = st[2];
        s = st[3];
        depth = st[4];
      }
    }
    // Scale the crystal so that it reaches the chosen distance from its root.
    const k = reach / Math.max(1, far);
    let maxS = 0;
    for (const g of segs) {
      g.x0 = rootX + g.x0 * k;
      g.y0 = rootY + g.y0 * k;
      g.x1 = rootX + g.x1 * k;
      g.y1 = rootY + g.y1 * k;
      g.len = k;
      g.s0 *= k;
      if (g.s0 + g.len > maxS) maxS = g.s0 + g.len;
    }
    return { segs: segs, maxS: maxS, delay: 0 };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    // The pane: deep indigo, a little lighter toward the middle, darker at the corners.
    const g = ctx.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, '#141a4a');
    g.addColorStop(0.55, '#0b0f33');
    g.addColorStop(1, '#04051a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    crystals = [];
    const short = Math.min(w, h);
    for (let i = 0; i < CRYSTALS; i++) {
      // Roots lie along the four edges, and each crystal heads for the middle of the pane.
      const edge = i % 4;
      const t = rng.range(0.08, 0.92);
      let rx;
      let ry;
      if (edge === 0) { rx = t * w; ry = h + 6; }
      else if (edge === 1) { rx = -6; ry = t * h; }
      else if (edge === 2) { rx = w + 6; ry = t * h; }
      else { rx = t * w; ry = -6; }
      const toCentre = Math.atan2(h / 2 - ry, w / 2 - rx);
      const heading = toCentre + rng.range(-0.5, 0.5);
      const reach = short * rng.range(0.42, 0.7);
      const swing = rng.range(0.85, 1.2);
      const c = build(rx, ry, heading, reach, swing);
      c.delay = rng.range(0, 24);
      crystals.push(c);
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.lineCap = 'round';
    for (const c of crystals) {
      const t = Math.max(0, time - c.delay) / GROW;
      const front = c.maxS * (1 - Math.pow(1 - Math.min(1, t), 1.6));
      for (const g of c.segs) {
        if (g.drawn >= g.len) continue;
        const vis = Math.min(g.len, Math.max(0, front - g.s0));
        if (vis <= g.drawn) continue;
        const ux = (g.x1 - g.x0) / g.len;
        const uy = (g.y1 - g.y0) / g.len;
        const ax = g.x0 + ux * g.drawn;
        const ay = g.y0 + uy * g.drawn;
        const bx = g.x0 + ux * vis;
        const by = g.y0 + uy * vis;
        // Thick near the root, finer toward the tips.
        const wid = Math.max(0.5, 1.35 - g.depth * 0.22) * unit;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = 'rgb(' + (236 - g.depth * 6) + ',' + (232 - g.depth * 6) + ',' + (218 - g.depth * 3) + ')';
        ctx.lineWidth = wid;
        ctx.stroke();
        g.drawn = vis;
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
