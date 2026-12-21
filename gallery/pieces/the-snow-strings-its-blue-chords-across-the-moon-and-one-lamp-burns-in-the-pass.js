// The Snow Strings Its Blue Chords Across the Moon and One Lamp Burns in the Pass: string art of straight chords around a circle
// with a slowly changing multiplier, read as snow falling on a mountain pass, in deep blues with one warm accent. String art
// is made by putting pegs round a circle and joining each peg to another with a straight thread. Here there are three hundred
// and sixty pegs, and peg number i is joined to peg number i times m, counting round the circle, so the multiplier m decides the
// whole figure: at 2 the threads wrap a single heart-shaped curve, at 3 a two-lobed one, and as m creeps slowly upward the
// envelope of the threads blooms through ever more petals, and threads sweep over each other like drifting snow. The threads are
// pale ice blue where they start and deep indigo where they end, drawn thin and translucent over a deep blue night sky, like a
// moon strung with light. The dark rock of a pass rises across the foot of the window, flakes fall in front of it, and a single
// amber lamp burns in the notch of the pass.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7878;
  const PEGS = 360;
  const M_START = 2;
  const M_RATE = 0.026; // how much the multiplier grows each second
  const FLAKES = 110;
  const BUCKETS = 6;

  // Thread colours from one end of the chord to the other: pale ice blue to deep indigo.
  const ICE = [170, 214, 255];
  const DEEP = [46, 70, 190];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let radius = 1;
  let backdrop = null;
  let rock = null;
  let ridge = null;
  let flakes = [];
  let lamp = { x: 0, y: 0 };
  let pegX = null;
  let pegY = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h * 0.47;
    radius = Math.min(h * 0.56, w * 0.5);
    pegX = new Float32Array(PEGS);
    pegY = new Float32Array(PEGS);
    const start = rng.range(0, TAU);
    for (let i = 0; i < PEGS; i++) {
      const a = start + (i / PEGS) * TAU;
      pegX[i] = cx + Math.cos(a) * radius;
      pegY[i] = cy + Math.sin(a) * radius;
    }

    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a1a44');
      g.addColorStop(0.6, '#061232');
      g.addColorStop(1, '#030a1c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The moon's pale halo behind the strings.
      const r = c.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.15);
      r.addColorStop(0, 'rgba(110, 150, 230, 0.16)');
      r.addColorStop(1, 'rgba(110, 150, 230, 0)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
    });

    // The pass: a notch between two ridges, with a jagged edge.
    const p1 = rng.range(0, TAU);
    const p2 = rng.range(0, TAU);
    ridge = new Float32Array(Math.ceil(w) + 1);
    for (let x = 0; x <= w; x++) {
      const t = x / w;
      const vee = Math.abs(t - 0.5) * 2;
      ridge[x] = h * (0.84 - 0.2 * Math.pow(vee, 1.5)) - h * 0.03 * (Math.sin(t * 19 + p1) * 0.5 + Math.sin(t * 47 + p2) * 0.25) * (0.3 + vee);
    }
    lamp.x = w * 0.5 + w * rng.range(-0.012, 0.012);
    lamp.y = ridge[Math.round(lamp.x)] - 6 * unit;
    rock = Gallery.layer(ctx, function (c) {
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) c.lineTo(x, ridge[Math.min(Math.floor(w), x)]);
      c.lineTo(w, h);
      c.closePath();
      const g = c.createLinearGradient(0, h * 0.6, 0, h);
      g.addColorStop(0, '#040a1a');
      g.addColorStop(1, '#02060f');
      c.fillStyle = g;
      c.fill();
      // A thin pale line of snow along the crest.
      c.strokeStyle = 'rgba(150, 190, 255, 0.55)';
      c.lineWidth = Math.max(1, 1.4 * unit);
      c.lineJoin = 'round';
      c.beginPath();
      for (let x = 0; x <= w; x += 2) { const y = ridge[Math.min(Math.floor(w), x)]; if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); }
      c.stroke();
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(1, 4, 14, 0)');
      v.addColorStop(1, 'rgba(1, 4, 14, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    flakes = [];
    for (let k = 0; k < FLAKES; k++) flakes.push({ x: rng.range(0, w), y: rng.range(-h * 0.2, h), v: rng.range(14, 38), s: rng.range(0.7, 2.0), ph: rng.range(0, TAU) });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    // The strings: peg i joined to peg i times m, in buckets by colour so each bucket is one stroke.
    const m = M_START + M_RATE * time;
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    for (let i = 0; i < PEGS; i++) {
      const jf = ((i * m) % PEGS + PEGS) % PEGS;
      const j0 = Math.floor(jf);
      const f = jf - j0;
      const j1 = (j0 + 1) % PEGS;
      // The far end sits between two pegs when m is not a whole number, so the figure changes smoothly.
      const x2 = pegX[j0] + (pegX[j1] - pegX[j0]) * f;
      const y2 = pegY[j0] + (pegY[j1] - pegY[j0]) * f;
      const bk = Math.min(BUCKETS - 1, Math.floor((i / PEGS) * BUCKETS));
      paths[bk].moveTo(pegX[i], pegY[i]);
      paths[bk].lineTo(x2, y2);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(0.7, 0.85 * unit);
    for (let b = 0; b < BUCKETS; b++) {
      const q = b / (BUCKETS - 1);
      const r = Math.round(ICE[0] + (DEEP[0] - ICE[0]) * q);
      const g = Math.round(ICE[1] + (DEEP[1] - ICE[1]) * q);
      const bl = Math.round(ICE[2] + (DEEP[2] - ICE[2]) * q);
      ctx.strokeStyle = 'rgba(' + r + ',' + g + ',' + bl + ',0.30)';
      ctx.stroke(paths[b]);
    }
    ctx.globalCompositeOperation = 'source-over';

    ctx.drawImage(rock, 0, 0, size.width, size.height);

    // Snow in front of the rock, gone once it reaches the ground.
    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(226, 238, 255, 0.85)';
    ctx.beginPath();
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k];
      f.y += f.v * stepT * unit;
      f.x += (Math.sin(time * 0.45 + f.ph) * 7 + 5) * stepT * unit;
      if (f.x > w + 4) f.x = -4;
      const gx = Math.max(0, Math.min(Math.floor(w), Math.floor(f.x)));
      if (f.y > ridge[gx] + 2) { f.y = -6 - rng.range(0, 60); f.x = rng.range(0, w); continue; }
      if (f.y < -4) continue;
      ctx.moveTo(f.x + f.s * unit, f.y);
      ctx.arc(f.x, f.y, f.s * unit, 0, TAU);
    }
    ctx.fill();

    // The lamp: one small amber window in the notch, with a warm glow that breathes a little.
    const flick = 0.9 + 0.1 * Math.sin(time * 1.3) + 0.04 * Math.sin(time * 3.1 + 1);
    const gr = 46 * unit;
    const lg = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, gr);
    lg.addColorStop(0, 'rgba(255, 190, 96,' + (0.55 * flick).toFixed(3) + ')');
    lg.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = lg;
    ctx.fillRect(lamp.x - gr, lamp.y - gr, gr * 2, gr * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgb(255, 214, 140)';
    ctx.fillRect(lamp.x - 3 * unit, lamp.y - 3 * unit, 6 * unit, 6 * unit);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 270,
    setup: setup,
    draw: draw,
  });
})();
