// Deep Haze and Pen Tracts: high-contrast variation of #24 (A Plume of Colour in Still Water).
// Closest atmospheric descendant of #24's dense dark accumulated ink cloud: retains a rich
// stippled dark-ink brain fog in five separated hues on warm paper, cut cleanly by crisp
// dark fountain-pen highways along which six tiny, subtle pale-light synapses quietly glide.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f4f2ee';
  const WASH_PALETTE = ['#467242', '#946d24', '#8b3a30', '#2e5b6a', '#533875'];
  const INK_PALETTE = ['#224e22', '#764f11', '#6b1f18', '#153f4d', '#361e55'];
  const DEEP_PALETTE = ['#102711', '#452b06', '#3c0f0b', '#0a212b', '#1c0e30'];

  const EXTENT = 2.48;
  const DRIFT_SPEED = 0.02;
  const ITERATIONS = 3;
  const FOG_POINTS_PER_FRAME = 820;
  const HIGHWAY_RINGS = 24;
  const HIGHWAY_SAMPLES = 340;
  const SPIRAL_COUNT = 6;
  const SPIRAL_SAMPLES = 300;
  const SYNAPSE_COUNT = 6;
  const INK_REFRESH_EVERY = 3;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const phaseA = seed === DEFAULT_SEED ? 0.03 : random.range(0, Math.PI * 2);
  const phaseB = seed === DEFAULT_SEED ? 1.03 : random.range(0, Math.PI * 2);
  const phaseC = seed === DEFAULT_SEED ? 1.97 : random.range(0, Math.PI * 2);
  const phaseD = seed === DEFAULT_SEED ? 3.02 : random.range(0, Math.PI * 2);

  function constantsAt(time) {
    return {
      a: -1.4 + 0.08 * Math.sin(DRIFT_SPEED * time + phaseA),
      b: 1.6 + 0.068 * Math.sin(DRIFT_SPEED * 0.7 * time + phaseB),
      c: 1.0 + 0.08 * Math.sin(DRIFT_SPEED * 0.5 * time + phaseC),
      d: 0.7 + 0.08 * Math.sin(DRIFT_SPEED * 0.9 * time + phaseD),
    };
  }

  function colourIndexFor(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return Math.floor(turn * INK_PALETTE.length) % INK_PALETTE.length;
  }

  const curves = [];

  for (let ri = 0; ri < HIGHWAY_RINGS; ri++) {
    const radius = 0.24 + (1.84 * ri) / (HIGHWAY_RINGS - 1);
    const count = HIGHWAY_SAMPLES + 1;
    const u0 = new Float32Array(count);
    const v0 = new Float32Array(count);
    for (let s = 0; s < count; s++) {
      const ang = (Math.PI * 2 * s) / HIGHWAY_SAMPLES;
      u0[s] = Math.cos(ang) * radius;
      v0[s] = Math.sin(ang) * radius;
    }
    curves.push({
      closed: true,
      count: count,
      u0: u0,
      v0: v0,
      sx: new Float32Array(count),
      sy: new Float32Array(count),
      col: new Uint8Array(count),
    });
  }

  for (let si = 0; si < SPIRAL_COUNT; si++) {
    const startAng = (Math.PI * 2 * si) / SPIRAL_COUNT;
    const count = SPIRAL_SAMPLES + 1;
    const u0 = new Float32Array(count);
    const v0 = new Float32Array(count);
    for (let s = 0; s < count; s++) {
      const t = s / SPIRAL_SAMPLES;
      const r = 0.14 + t * 1.98;
      const ang = startAng + t * Math.PI * 2.5;
      u0[s] = Math.cos(ang) * r;
      v0[s] = Math.sin(ang) * r;
    }
    curves.push({
      closed: false,
      count: count,
      u0: u0,
      v0: v0,
      sx: new Float32Array(count),
      sy: new Float32Array(count),
      col: new Uint8Array(count),
    });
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
    const curveIdx = Math.floor(((i + 0.45) / SYNAPSE_COUNT) * curves.length) % curves.length;
    synapses.push({
      curveIdx: curveIdx,
      pos: random.range(0, curves[curveIdx].count - 2),
      dir: i % 2 === 0 ? 1 : -1,
      speedRel: random.range(0.06, 0.115),
      radiusRel: random.range(0.0019, 0.0025),
      tailSteps: 11,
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

    grain = Gallery.createGrainPattern(ctx, seed + 53, 160);
    frameIndex = 0;

    const k0 = constantsAt(0);
    const shortSide = Math.min(size.width, size.height);
    const scale = (shortSide / 2) / EXTENT;
    for (let warm = 0; warm < 22; warm++) {
      depositFog(k0, size.width / 2, size.height / 2, scale);
    }
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function depositFog(k, cx, cy, scale) {
    if (!fogCtx) return;
    fogCtx.globalCompositeOperation = 'destination-out';
    fogCtx.fillStyle = 'rgba(0, 0, 0, 0.026)';
    fogCtx.fillRect(0, 0, fogCanvas.width, fogCanvas.height);

    fogLengths.fill(0);
    for (let i = 0; i < FOG_POINTS_PER_FRAME; i++) {
      const nx = Math.sin(k.a * fogY) + k.c * Math.cos(k.a * fogX);
      const ny = Math.sin(k.b * fogX) + k.d * Math.cos(k.b * fogY);
      fogX = nx;
      fogY = ny;

      const cIdx = colourIndexFor(fogX, fogY);
      const list = fogBatches[cIdx];
      list[fogLengths[cIdx]++] = cx + fogX * scale;
      list[fogLengths[cIdx]++] = cy - fogY * scale;
    }

    fogCtx.globalCompositeOperation = 'source-over';
    fogCtx.globalAlpha = 0.36;
    for (let cIdx = 0; cIdx < INK_PALETTE.length; cIdx++) {
      const list = fogBatches[cIdx];
      const len = fogLengths[cIdx];
      if (len === 0) continue;
      fogCtx.fillStyle = INK_PALETTE[cIdx];
      for (let n = 0; n < len; n += 2) {
        fogCtx.fillRect(list[n] - 0.8, list[n + 1] - 0.8, 1.6, 1.6);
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
    const poolSegSq = Math.pow(shortSide * 0.008, 2);

    inkCtx.save();
    inkCtx.globalCompositeOperation = 'source-over';
    inkCtx.lineCap = 'butt';
    inkCtx.lineJoin = 'bevel';

    strokeColourPass(inkCtx, WASH_PALETTE, Math.max(1.6, shortSide * 0.003), 0.19, maxSegSq, 0);
    strokeColourPass(inkCtx, INK_PALETTE, Math.max(0.76, shortSide * 0.00128), 0.54, maxSegSq, 0);
    strokeColourPass(inkCtx, DEEP_PALETTE, Math.max(1.1, shortSide * 0.00175), 0.62, maxSegSq, poolSegSq);

    inkCtx.restore();
  }

  function stepAndDrawSynapses(ctx, dt, time, shortSide) {
    const maxSeg = shortSide * 0.095;
    const minSeg = Math.max(0.6, shortSide * 0.0017);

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

        if (syn.pos >= maxIndex) {
          if (curve.closed) {
            syn.pos -= maxIndex;
          } else {
            syn.curveIdx = Math.floor(random.next() * curves.length);
            curve = curves[syn.curveIdx];
            maxIndex = curve.count - 1;
            syn.dir = random.next() < 0.5 ? 1 : -1;
            syn.pos = syn.dir > 0 ? 0 : maxIndex - 0.01;
          }
        } else if (syn.pos < 0) {
          if (curve.closed) {
            syn.pos += maxIndex;
          } else {
            syn.curveIdx = Math.floor(random.next() * curves.length);
            curve = curves[syn.curveIdx];
            maxIndex = curve.count - 1;
            syn.dir = random.next() < 0.5 ? 1 : -1;
            syn.pos = syn.dir > 0 ? 0 : maxIndex - 0.01;
          }
        }
      }

      const idx = Math.max(0, Math.min(maxIndex - 1, Math.floor(syn.pos)));
      const frac = syn.pos - idx;
      const hx = curve.sx[idx] + (curve.sx[idx + 1] - curve.sx[idx]) * frac;
      const hy = curve.sy[idx] + (curve.sy[idx + 1] - curve.sy[idx]) * frac;
      const breathe = 0.84 + 0.16 * Math.sin(time * 2.4 + syn.phase);

      let tx = hx;
      let ty = hy;
      for (let t = 1; t <= syn.tailSteps; t++) {
        let pIdx = idx - syn.dir * t;
        if (curve.closed) {
          pIdx = ((pIdx % maxIndex) + maxIndex) % maxIndex;
        } else if (pIdx < 0 || pIdx > maxIndex) {
          break;
        }
        const nx = curve.sx[pIdx];
        const ny = curve.sy[pIdx];
        if (Math.hypot(nx - tx, ny - ty) > maxSeg) break;

        const fade = 1 - t / syn.tailSteps;
        ctx.strokeStyle = 'rgba(232, 202, 130, ' + (fade * fade * 0.64 * breathe) + ')';
        ctx.lineWidth = Math.max(0.7, radius * (0.42 + 0.65 * fade));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        tx = nx;
        ty = ny;
      }

      const haloR = radius * 3.2;
      const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, haloR);
      halo.addColorStop(0, 'rgba(255, 251, 232, ' + (0.95 * breathe) + ')');
      halo.addColorStop(0.38, 'rgba(232, 202, 130, ' + (0.5 * breathe) + ')');
      halo.addColorStop(1, 'rgba(232, 202, 130, 0)');

      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(hx, hy, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 240, ' + (0.96 * breathe) + ')';
      ctx.beginPath();
      ctx.arc(hx, hy, radius * 0.8, 0, Math.PI * 2);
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

    depositFog(k, cx, cy, scale);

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
