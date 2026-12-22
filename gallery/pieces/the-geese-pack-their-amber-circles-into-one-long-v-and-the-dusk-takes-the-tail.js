// The Geese Pack Their Amber Circles Into One Long V and the Dusk Takes the Tail: circle packing, read as migrating birds, in amber and rose
// fading into black. Circle packing fills a space with circles that do not overlap: here each attempt picks a place and a size, the size
// shrinking as the attempts go on, and the circle is kept only if it clears every circle kept before it, so the big ones settle first and ever
// smaller ones fill the gaps. The space to fill is a long V, the shape a flock of geese makes across the sky, wider toward its tail. Each
// circle is a bird; the lead birds are amber, the colour passes through rose, and the tail fades into black. The birds appear from the apex
// backward, each swelling from nothing, and a small mark inside each shows the direction of flight. Then the V rests, fades and forms again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8686;
  const ATTEMPTS = 120000;
  const SPREAD = 0.46; // half the angle between the two arms of the V, in radians
  const FORM_SECONDS = 75; // time for the V to appear from apex to tail
  const OPEN_SECONDS = 5; // time one circle takes to swell
  const HOLD = 22;
  const BINS = 14;
  const RAMP = Gallery.createRamp([[255, 182, 64], [250, 134, 82], [232, 96, 126], [170, 60, 106], [92, 30, 62], [26, 10, 22]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let birds = [];
  let back = null;
  let front = null;
  let now = 0;
  let endTime = 1;
  let heading = 0;

  // Distance from (x, y) to the segment from (ax, ay) to (bx, by), and how far along the segment the nearest point is (0 to 1).
  function toSegment(x, y, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const px = ax + dx * t - x;
    const py = ay + dy * t - y;
    return { d: Math.sqrt(px * px + py * py), t: t };
  }

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    const short = Math.min(w, h);
    // The flock flies up and to the right; the apex is the lead bird.
    heading = -0.2;
    const apexX = w * 0.8;
    const apexY = h * 0.34;
    const len = Math.max(w, h) * 0.95;
    const arms = [];
    for (const side of [-1, 1]) {
      const a = heading + Math.PI + side * SPREAD;
      arms.push([apexX, apexY, apexX + Math.cos(a) * len, apexY + Math.sin(a) * len]);
    }
    // Greedy packing, large to small, only inside the V.
    const placed = [];
    for (let i = 0; i < ATTEMPTS; i++) {
      const f = i / ATTEMPTS;
      const r = short * (0.0028 + 0.055 * Math.pow(1 - f, 3.4)) * rng.range(0.8, 1);
      const x = rng.range(-r, w + r);
      const y = rng.range(-r, h + r);
      let best = null;
      for (const arm of arms) {
        const s = toSegment(x, y, arm[0], arm[1], arm[2], arm[3]);
        if (!best || s.d < best.d) best = s;
      }
      const band = short * (0.05 + 0.2 * best.t);
      if (best.d + r > band) continue;
      let fits = true;
      for (let k = 0; k < placed.length; k++) {
        const dx = x - placed[k].x;
        const dy = y - placed[k].y;
        const clearance = r + placed[k].r + 1.2 * unit;
        if (dx * dx + dy * dy < clearance * clearance) { fits = false; break; }
      }
      if (fits) placed.push({ x: x, y: y, r: r, along: best.t, across: Math.min(1, best.d / band) });
    }
    birds = placed.map(function (c) {
      const tone = Math.min(1, 0.78 * c.along + 0.3 * c.across * c.across);
      return {
        x: c.x, y: c.y, r: c.r,
        bin: Math.min(BINS - 1, Math.floor(tone * BINS)),
        born: c.along * FORM_SECONDS + rng.range(0, 6),
        phase: rng.range(0, TAU),
      };
    });
    endTime = FORM_SECONDS + 6 + OPEN_SECONDS + HOLD;
    now = 0;
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#050304';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(apexX, apexY, 0, apexX, apexY, short * 0.7);
      g.addColorStop(0, 'rgba(255, 150, 60, 0.12)');
      g.addColorStop(1, 'rgba(255, 150, 60, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.55)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '255, 220, 200', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function draw(ctx, size, dt, time) {
    now = time;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    const paths = [];
    for (let b = 0; b < BINS; b++) paths.push(null);
    const marks = new Path2D();
    const ch = Math.cos(heading);
    const sh = Math.sin(heading);
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const u = (time - b.born) / OPEN_SECONDS;
      if (u <= 0) continue;
      const e = u >= 1 ? 1 : u * u * (3 - 2 * u);
      // A slow breath: each bird swells and eases a little, so the packing seems to shimmer.
      const r = b.r * e * (0.97 + 0.03 * Math.sin(time * 0.6 + b.phase));
      const p = paths[b.bin] || (paths[b.bin] = new Path2D());
      p.moveTo(b.x + r, b.y);
      p.arc(b.x, b.y, r, 0, TAU);
      if (r > 7 * unit) {
        // A chevron pointing the way the flock flies, centred in the circle.
        const k = r * 0.42;
        const hx = b.x + ch * k * 0.5;
        const hy = b.y + sh * k * 0.5;
        marks.moveTo(hx + Math.cos(heading + 2.5) * k, hy + Math.sin(heading + 2.5) * k);
        marks.lineTo(hx, hy);
        marks.lineTo(hx + Math.cos(heading - 2.5) * k, hy + Math.sin(heading - 2.5) * k);
      }
    }
    for (let k = 0; k < BINS; k++) {
      if (!paths[k]) continue;
      const ci = Math.min(255, Math.round(((k + 0.5) / BINS) * 255)) * 3;
      ctx.fillStyle = 'rgba(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ',0.9)';
      ctx.fill(paths[k]);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 6, 14, 0.55)';
    ctx.lineWidth = Math.max(1, 1.4 * unit);
    ctx.stroke(marks);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    setup: setup,
    draw: draw,
    done: function () { return now >= endTime; },
  });
})();
