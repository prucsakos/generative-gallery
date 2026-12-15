// Ink Folds Through Quiet Fog: high-contrast variation of #24 (A Plume of Colour in Still Water).
// Dense orthogonal grid lines mapped by F^3 of the Clifford attractor form a dark,
// logical woven ink mesh in five separated category hues, paired with a restrained,
// drifting layer of stippled dark-ink brain fog and seven tiny subtle light motes
// gliding quietly along the grid strands.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f4f2ee';
  const WASH_PALETTE = ['#467242', '#946d24', '#8b3a30', '#2e5b6a', '#533875'];
  const INK_PALETTE = ['#224e22', '#764f11', '#6b1f18', '#153f4d', '#361e55'];
  const DEEP_PALETTE = ['#102711', '#452b06', '#3c0f0b', '#0a212b', '#1c0e30'];

  const EXTENT = 2.48;
  const DRIFT_SPEED = 0.018;
  const ITERATIONS = 3;
  const GRID_LINES = 26; // 26 horizontal + 26 vertical = 52 logical pen strands
  const GRID_SAMPLES = 240;
  const FOG_POINTS_PER_FRAME = 520;
  const SYNAPSE_COUNT = 7;
  const INK_REFRESH_EVERY = 3;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const phaseA = seed === DEFAULT_SEED ? 0.1 : random.range(0, Math.PI * 2);
  const phaseB = seed === DEFAULT_SEED ? 1.12 : random.range(0, Math.PI * 2);
  const phaseC = seed === DEFAULT_SEED ? 2.06 : random.range(0, Math.PI * 2);
  const phaseD = seed === DEFAULT_SEED ? 3.04 : random.range(0, Math.PI * 2);

  function constantsAt(time) {
    return {
      a: -1.4 + 0.078 * Math.sin(DRIFT_SPEED * time + phaseA),
      b: 1.6 + 0.065 * Math.sin(DRIFT_SPEED * 0.7 * time + phaseB),
      c: 1.0 + 0.078 * Math.sin(DRIFT_SPEED * 0.5 * time + phaseC),
      d: 0.7 + 0.078 * Math.sin(DRIFT_SPEED * 0.9 * time + phaseD),
    };
  }

  function colourIndexFor(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return Math.floor(turn * INK_PALETTE.length) % INK_PALETTE.length;
  }

  const curves = [];
  for (let dir = 0; dir < 2; dir++) {
    for (let li = 0; li < GRID_LINES; li++) {
      const u = -2.08 + (4.16 * li) / (GRID_LINES - 1);
      const count = GRID_SAMPLES + 1;
      const u0 = new Float32Array(count);
      const v0 = new Float32Array(count);
      for (let s = 0; s < count; s++) {
        const v = -2.1 + (4.2 * s) / GRID_SAMPLES;
        u0[s] = dir === 0 ? u : v;
        v0[s] = dir === 0 ? v : u;
      }
      curves.push({
        count: count,
        u0: u0,
        v0: v0,
        sx: new Float32Array(count),
        sy: new Float32Array(count),
        col: new Uint8Array(count),
      });
    }
  }

  let fogCanvas = null;
  let fogCtx = null;
  let inkCanvas = null;
  let inkCtx = null;
  let grain = null;
  let frameIndex = 0;
  let fogX = random.range(-0.5, 0.5);
  let fogY = random.range(-0.5, 0.5);

  const fogBatches = INK_PALETTE.map(function () {
    return new Float32Array(FOG_POINTS_PER_FRAME * 2);
  });
  const fogLengths = new Int32Array(INK_PALETTE.length);

  const synapses = [];
  for (let i = 0; i < SYNAPSE_COUNT; i++) {
    const curveIdx = Math.floor(((i + 0.35) / SYNAPSE_COUNT) * curves.length) % curves.length;
    synapses.push({
      curveIdx: curveIdx,
      pos: random.range(0, curves[curveIdx].count - 2),
      dir: i % 2 === 0 ? 1 : -1,
      speedRel: random.range(0.07, 0.125),
      radiusRel: random.range(0.0019, 0.0025),
      tailSteps: 10,
      phase: random.range(0, Math.PI * 2),
    });
  }

  function setup(ctx, size) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    inkCanvas = document.createElement('canvas');
    inkCanvas.width = Math.max(1, Math.round(size.width * dpr));
    inkCanvas.height = Math.max(1, Math.round(size.height * dpr));
    inkCtx = inkCanvas.getContext('2d');
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fogCanvas = document.createElement('canvas');
    fogCanvas.width = Math.max(1, Math.round(size.width));
    fogCanvas.height = Math.max(1, Math.round(size.height));
    fogCtx = fogCanvas.getContext('2d');
    fogCtx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);

    grain = Gallery.createGrainPattern(ctx, seed + 29, 160);
    frameIndex = 0;

    const k0 = constantsAt(0);
    const shortSide = Math.min(size.width, size.height);
    const scale = (shortSide / 2) / EXTENT;
    for (let warm = 0; warm < 18; warm++) {
      depositFog(k0, size.width / 2, size.height / 2, scale, 0);
    }
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function depositFog(k, cx, cy, scale, time) {
    if (!fogCtx) return;
    fogCtx.globalCompositeOperation = 'destination-out';
    fogCtx.fillStyle = 'rgba(0, 0, 0, 0.03)';
    fogCtx.fillRect(0, 0, fogCanvas.width, fogCanvas.height);

    const fogAngle = time * 0.12;
    const fx = Math.cos(fogAngle);
    const fy = Math.sin(fogAngle);

    fogLengths.fill(0);
    for (let i = 0; i < FOG_POINTS_PER_FRAME; i++) {
      const nx = Math.sin(k.a * fogY) + k.c * Math.cos(k.a * fogX);
      const ny = Math.sin(k.b * fogX) + k.d * Math.cos(k.b * fogY);
      fogX = nx;
      fogY = ny;

      const proj = (fogX * fx + fogY * fy) / EXTENT;
      const keepProb = 0.22 + 0.72 * (0.5 + 0.5 * proj);
      if (random.next() > keepProb) continue;

      const cIdx = colourIndexFor(fogX, fogY);
      const list = fogBatches[cIdx];
      list[fogLengths[cIdx]++] = cx + fogX * scale;
      list[fogLengths[cIdx]++] = cy - fogY * scale;
    }

    fogCtx.globalCompositeOperation = 'source-over';
    fogCtx.globalAlpha = 0.3;
    for (let cIdx = 0; cIdx < INK_PALETTE.length; cIdx++) {
      const list = fogBatches[cIdx];
      const len = fogLengths[cIdx];
      if (len === 0) continue;
      fogCtx.fillStyle = INK_PALETTE[cIdx];
      for (let n = 0; n < len; n += 2) {
        fogCtx.fillRect(list[n] - 0.75, list[n + 1] - 0.75, 1.5, 1.5);
      }
    }
    fogCtx.globalAlpha = 1;
  }

  function updateCurves(k, cx, cy, scale) {
    const a = k.a;
    const b = k.b;
    const c = k.c;
    const d = k.d;

    for (let ci = 0; ci < curves.length; ci++) {
      const curve = curves[ci];
      const u0 = curve.u0;
      const v0 = curve.v0;
      const sx = curve.sx;
      const sy = curve.sy;
      const col = curve.col;
      const n = curve.count;
      for (let s = 0; s < n; s++) {
        let x = u0[s];
        let y = v0[s];
        for (let it = 0; it < ITERATIONS; it++) {
          const nx = Math.sin(a * y) + c * Math.cos(a * x);
          const ny = Math.sin(b * x) + d * Math.cos(b * y);
          x = nx;
          y = ny;
        }
        sx[s] = cx + x * scale;
        sy[s] = cy - y * scale;
        col[s] = colourIndexFor(x, y);
      }
    }
  }

  function strokeColourPass(targetCtx, palette, lineWidth, alpha, maxSegSq, maxPoolSq) {
    targetCtx.lineWidth = lineWidth;
    targetCtx.globalAlpha = alpha;
    for (let colIdx = 0; colIdx < palette.length; colIdx++) {
      targetCtx.strokeStyle = palette[colIdx];
      targetCtx.beginPath();
      for (let ci = 0; ci < curves.length; ci++) {
        const curve = curves[ci];
        const sx = curve.sx;
        const sy = curve.sy;
        const col = curve.col;
        const n = curve.count;
        let inRun = false;
        for (let s = 1; s < n; s++) {
          if (col[s] === colIdx) {
            const dx = sx[s] - sx[s - 1];
            const dy = sy[s] - sy[s - 1];
            const d2 = dx * dx + dy * dy;
            if (d2 <= maxSegSq && (maxPoolSq === 0 || d2 <= maxPoolSq)) {
              if (!inRun) {
                targetCtx.moveTo(sx[s - 1], sy[s - 1]);
                inRun = true;
              }
              targetCtx.lineTo(sx[s], sy[s]);
              continue;
            }
          }
          inRun = false;
        }
      }
      targetCtx.stroke();
    }
  }

  function renderInkBuffer(size, shortSide) {
    if (!inkCtx) return;
    inkCtx.clearRect(0, 0, size.width, size.height);

    const maxSegSq = Math.pow(shortSide * 0.095, 2);
    const poolSegSq = Math.pow(shortSide * 0.0085, 2);

    inkCtx.save();
    inkCtx.globalCompositeOperation = 'source-over';
    inkCtx.lineCap = 'butt';
    inkCtx.lineJoin = 'bevel';

    strokeColourPass(inkCtx, WASH_PALETTE, Math.max(1.5, shortSide * 0.0028), 0.19, maxSegSq, 0);
    strokeColourPass(inkCtx, INK_PALETTE, Math.max(0.66, shortSide * 0.0011), 0.48, maxSegSq, 0);
    strokeColourPass(inkCtx, DEEP_PALETTE, Math.max(1.0, shortSide * 0.00165), 0.6, maxSegSq, poolSegSq);

    inkCtx.restore();
  }

  function stepAndDrawSynapses(ctx, dt, time, shortSide) {
    const maxSeg = shortSide * 0.095;
    const minSeg = Math.max(0.6, shortSide * 0.0018);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';

    for (let i = 0; i < synapses.length; i++) {
      const syn = synapses[i];
      let curve = curves[syn.curveIdx];
      let maxIndex = curve.count - 1;
      const radius = Math.max(1.1, shortSide * syn.radiusRel);

      let budget = syn.speedRel * shortSide * dt;
      let guard = 0;
      while (budget > 0 && guard < 18) {
        guard++;
        const i0 = Math.max(0, Math.min(maxIndex - 1, Math.floor(syn.pos)));
        const segLen = Math.hypot(
          curve.sx[i0 + 1] - curve.sx[i0],
          curve.sy[i0 + 1] - curve.sy[i0]
        );
        const effLen = Math.max(minSeg, Math.min(maxSeg, segLen));
        const stepFrac = Math.min(1, budget / effLen);
        syn.pos += syn.dir * stepFrac;
        budget -= stepFrac * effLen;

        if (syn.pos >= maxIndex || syn.pos < 0) {
          syn.curveIdx = Math.floor(random.next() * curves.length);
          curve = curves[syn.curveIdx];
          maxIndex = curve.count - 1;
          syn.dir = random.next() < 0.5 ? 1 : -1;
          syn.pos = syn.dir > 0 ? 0 : maxIndex - 0.01;
        }
      }

      const idx = Math.max(0, Math.min(maxIndex - 1, Math.floor(syn.pos)));
      const frac = syn.pos - idx;
      const hx = curve.sx[idx] + (curve.sx[idx + 1] - curve.sx[idx]) * frac;
      const hy = curve.sy[idx] + (curve.sy[idx + 1] - curve.sy[idx]) * frac;
      const breathe = 0.84 + 0.16 * Math.sin(time * 2.5 + syn.phase);

      if (fogCtx) {
        const clearR = radius * 8.5;
        fogCtx.save();
        fogCtx.globalCompositeOperation = 'destination-out';
        const clearGrad = fogCtx.createRadialGradient(hx, hy, 0, hx, hy, clearR);
        clearGrad.addColorStop(0, 'rgba(0, 0, 0, 0.2)');
        clearGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        fogCtx.fillStyle = clearGrad;
        fogCtx.beginPath();
        fogCtx.arc(hx, hy, clearR, 0, Math.PI * 2);
        fogCtx.fill();
        fogCtx.restore();
      }

      let tx = hx;
      let ty = hy;
      for (let t = 1; t <= syn.tailSteps; t++) {
        const pIdx = idx - syn.dir * t;
        if (pIdx < 0 || pIdx > maxIndex) break;
        const nx = curve.sx[pIdx];
        const ny = curve.sy[pIdx];
        if (Math.hypot(nx - tx, ny - ty) > maxSeg) break;

        const fade = 1 - t / syn.tailSteps;
        ctx.strokeStyle = 'rgba(232, 202, 130, ' + (fade * fade * 0.62 * breathe) + ')';
        ctx.lineWidth = Math.max(0.7, radius * (0.42 + 0.65 * fade));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        tx = nx;
        ty = ny;
      }

      const haloR = radius * 3.1;
      const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, haloR);
      halo.addColorStop(0, 'rgba(255, 251, 232, ' + (0.94 * breathe) + ')');
      halo.addColorStop(0.38, 'rgba(232, 202, 130, ' + (0.48 * breathe) + ')');
      halo.addColorStop(1, 'rgba(232, 202, 130, 0)');

      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(hx, hy, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 240, ' + (0.96 * breathe) + ')';
      ctx.beginPath();
      ctx.arc(hx, hy, radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    const shortSide = Math.min(size.width, size.height);
    const scale = (shortSide / 2) / EXTENT;
    const cx = size.width / 2;
    const cy = size.height / 2;
    const k = constantsAt(time);

    if (frameIndex % INK_REFRESH_EVERY === 0) {
      updateCurves(k, cx, cy, scale);
      renderInkBuffer(size, shortSide);
    }
    frameIndex++;

    depositFog(k, cx, cy, scale, time);

    Gallery.fillBackground(ctx, size, BACKGROUND);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    if (fogCanvas) ctx.drawImage(fogCanvas, 0, 0, size.width, size.height);
    if (inkCanvas) ctx.drawImage(inkCanvas, 0, 0, size.width, size.height);
    ctx.restore();

    stepAndDrawSynapses(ctx, dt, time, shortSide);

    if (grain) {
      ctx.save();
      ctx.globalAlpha = 0.015;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.restore();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
