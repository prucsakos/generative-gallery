// The Wind Combs the Silver Brush Across the Dunes: recursive fractal branching, read as
// desert dunes in the wind, in charcoal with teal and pale silver. Each shrub is one
// branch that splits into two or sometimes three, and each of those splits again, down to
// the finest twigs. A pale moon lights the sky, and three dunes of charcoal rise in front
// of it, the farthest the palest. Shrubs stand on the two farther dunes and grow slowly,
// level by level, from their roots. A wind blows from the left in gusts that slide across
// the dunes, leaning the twigs far more than the trunks, so the brush combs to the right and
// back. The trunks are deep teal and the twigs fade to pale silver.
(function () {
  'use strict';

  const DEFAULT_SEED = 4747;
  const SKY_TOP = '#0d1112';
  const SKY_LOW = '#3c4a4c';
  const MOON = [214, 226, 228];
  const DUNES = [
    { colour: '#25302f', base: 0.62, amp: 0.07, shift: 1, shrubs: 4, size: 0.085 },
    { colour: '#171e1e', base: 0.76, amp: 0.08, shift: 7, shrubs: 5, size: 0.125 },
    { colour: '#0b0e0e', base: 0.93, amp: 0.07, shift: 15, shrubs: 0, size: 0 },
  ];
  const TEAL = [30, 120, 124];
  const TEAL_DEEP = [20, 76, 82];
  const SILVER = [214, 226, 228];
  const MAX_DEPTH = 7;
  const GROW = 70; // seconds a shrub takes to grow fully
  const START_SPREAD = 22; // shrubs start growing at times spread over this many seconds
  const HOLD = 28; // seconds the grown brush stands before the piece fades and starts again
  const LEAN = 0.22; // how far the wind leans the finest twigs on average, in radians
  const GUST = 0.2; // how far the gusts swing that lean
  const GUST_SPEED = 0.45; // radians per second of the gusts

  // Add ?seed=<number> to the URL for different dunes and shrubs.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const duneNoise = Gallery.createLayeredNoise(random, 3);

  let dunes = [];
  let shrubs = [];
  let moon = { x: 0, y: 0, r: 0 };
  let endTime = 1;
  let now = 0;

  function duneY(d, x, size) {
    return size.height * (d.base - d.amp * (duneNoise(x * 0.0021 + d.shift, d.shift * 0.7) * 2 - 1) * 1.4);
  }

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    moon = { x: size.width * rng.range(0.62, 0.82), y: size.height * 0.22, r: Math.min(size.width, size.height) * 0.07 };

    dunes = DUNES.map(function (d) {
      const points = [];
      for (let x = 0; x <= size.width + 10; x += 10) points.push({ x: x, y: duneY(d, x, size) });
      return { colour: d.colour, points: points };
    });

    shrubs = [];
    endTime = 0;
    DUNES.forEach(function (d, di) {
      for (let i = 0; i < d.shrubs; i++) {
        const x = size.width * ((i + 0.5 + rng.range(-0.3, 0.3)) / d.shrubs);
        const nodes = Gallery.growBranchTree(rng, {
          maxDepth: MAX_DEPTH,
          trunkLength: 1,
          trunkWidth: 1,
          lengthMin: 0.66,
          lengthMax: 0.8,
          spreadMin: 0.45,
          spreadMax: 0.85,
          threeWayChance: 0.25,
          widthRatio: 0.68,
        });
        const start = rng.range(0, START_SPREAD);
        endTime = Math.max(endTime, start + GROW);
        shrubs.push({
          x: x,
          y: duneY(d, x, size) + size.height * 0.01,
          scale: size.height * d.size * rng.range(0.85, 1.1),
          nodes: nodes,
          start: start,
          dune: di,
          px: new Float32Array(nodes.length),
          py: new Float32Array(nodes.length),
          pa: new Float32Array(nodes.length),
        });
      }
    });
    endTime += HOLD;
  }

  function mixRgb(a, b, t) {
    const c = Gallery.mix(a, b, t);
    return 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')';
  }

  function smooth(t) {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  }

  // Draws one shrub: every node is a branch, leaned downwind by the gusts, grown from the
  // roots outward as `progress` goes from 0 to 1.
  function drawShrub(ctx, s, time, progress) {
    const nodes = s.nodes;
    const wind = LEAN + GUST * Math.sin(GUST_SPEED * time - s.x * 0.004);
    const reach = progress * (MAX_DEPTH + 1);
    for (let depth = 0; depth <= MAX_DEPTH; depth++) {
      const amount = Math.min(1, Math.max(0, reach - depth));
      if (amount <= 0) break;
      const share = depth / MAX_DEPTH;
      ctx.lineWidth = Math.max(0.8, s.scale * 0.035 * Math.pow(0.68, depth));
      ctx.strokeStyle = mixRgb(TEAL_DEEP, depth > 4 ? SILVER : TEAL, depth > 4 ? (depth - 4) / 3 : share * 1.3);
      ctx.globalAlpha = 0.95 - 0.22 * share;
      ctx.beginPath();
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.depth !== depth) continue;
        const parent = n.parent;
        const sx = parent < 0 ? s.x : s.px[parent];
        const sy = parent < 0 ? s.y : s.py[parent];
        const base = parent < 0 ? -Math.PI / 2 : s.pa[parent];
        // Twigs lean with the wind far more than trunks, and sway a little on their own.
        const lean = wind * Math.pow(share, 1.3) + 0.05 * Math.sin(time * 0.7 + n.phase) * share;
        const a = base + n.angle * 0.9 + lean;
        const len = n.length * s.scale;
        const ex = sx + Math.cos(a) * len;
        const ey = sy + Math.sin(a) * len;
        s.pa[i] = a;
        s.px[i] = ex;
        s.py[i] = ey;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (ex - sx) * amount, sy + (ey - sy) * amount);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawDune(ctx, size, dune) {
    ctx.fillStyle = dune.colour;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of dune.points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_LOW);

    // The moon, with a soft glow.
    const glow = ctx.createRadialGradient(moon.x, moon.y, moon.r * 0.9, moon.x, moon.y, moon.r * 4.5);
    glow.addColorStop(0, 'rgba(' + MOON.join(', ') + ', 0.28)');
    glow.addColorStop(1, 'rgba(' + MOON.join(', ') + ', 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(moon.x - moon.r * 4.5, moon.y - moon.r * 4.5, moon.r * 9, moon.r * 9);
    ctx.fillStyle = 'rgb(' + MOON.join(', ') + ')';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.r, 0, Gallery.TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.lineCap = 'round';
    for (let di = 0; di < dunes.length; di++) {
      drawDune(ctx, size, dunes[di]);
      for (const s of shrubs) {
        if (s.dune !== di) continue;
        const progress = smooth((time - s.start) / GROW);
        if (progress > 0) drawShrub(ctx, s, time, progress);
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= endTime;
    },
    setup: setup,
    draw: draw,
  });
})();
