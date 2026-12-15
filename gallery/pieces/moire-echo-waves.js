// Moiré Echo Waves: divergent variation of #24 (A Plume of Colour in Still Water).
// Twenty-eight delicately phase-shifted echoes of a trefoil curve folded three times
// through a Clifford strange attractor, creating op-art moiré interference ribbons and
// traveling luminous crests across five hues. Press D (or ?theme=light) to toggle theme.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const ECHOES = 28;
  const SAMPLES = 300;
  const EXTENT = 2.40;

  const THEMES = {
    dark: {
      bg: '#0a0d14',
      bgEdge: '#05060b',
      ink: ['#72cca0', '#ebb663', '#eb7c70', '#69c8e3', '#b091eb'],
      deep: ['#d4faea', '#ffebc2', '#ffd1c9', '#ccf3ff', '#eadcff'],
      spark: '#fffbe8',
      halo: 'rgba(255, 208, 125, ',
    },
    light: {
      bg: '#f4f2ee',
      bgEdge: '#eae6de',
      ink: ['#1d471d', '#6f490c', '#661a14', '#113a48', '#311a4f'],
      deep: ['#0a1d0b', '#382003', '#300906', '#061820', '#140824'],
      spark: '#fff8de',
      halo: 'rgba(232, 200, 124, ',
    },
  };

  const urlParams = new URLSearchParams(window.location.search);
  let isDark = urlParams.get('theme') !== 'light';

  function syncPageTheme() {
    if (!document.body) return;
    document.body.classList.toggle('piece-page--pale', !isDark);
  }
  syncPageTheme();

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key && e.key.toLowerCase() === 'd') {
      isDark = !isDark;
      syncPageTheme();
    }
  });

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed + 808);
  const phaseA = seed === DEFAULT_SEED ? 0.4 : random.range(0, Math.PI * 2);
  const phaseB = seed === DEFAULT_SEED ? 1.9 : random.range(0, Math.PI * 2);

  const u0 = new Float32Array(SAMPLES + 1);
  const v0 = new Float32Array(SAMPLES + 1);
  for (let s = 0; s <= SAMPLES; s++) {
    const ang = (Math.PI * 2 * s) / SAMPLES;
    const r = 1.25 + 0.32 * Math.cos(3 * ang);
    u0[s] = Math.cos(ang) * r;
    v0[s] = Math.sin(ang) * r;
  }

  const sx = new Float32Array(SAMPLES + 1);
  const sy = new Float32Array(SAMPLES + 1);
  const bin = new Uint8Array(SAMPLES + 1);
  let grain = null;

  function hueBin(x, y) {
    return Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 5) % 5;
  }

  function setup(ctx, size) {
    grain = Gallery.createGrainPattern(ctx, seed + 89, 140);
    Gallery.fillBackground(ctx, size, (isDark ? THEMES.dark : THEMES.light).bg);
  }

  function draw(ctx, size, dt, time) {
    const pal = isDark ? THEMES.dark : THEMES.light;
    const w = size.width;
    const h = size.height;
    const short = Math.min(w, h);
    const scale = (short * 0.5) / EXTENT;
    const cx = w * 0.5;
    const cy = h * 0.52;

    const bgGrad = ctx.createRadialGradient(cx, cy, short * 0.08, cx, cy, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, pal.bg);
    bgGrad.addColorStop(1, pal.bgEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const baseA = -1.46 + 0.10 * Math.sin(time * 0.025 + phaseA);
    const baseB = 1.62 + 0.09 * Math.cos(time * 0.020 + phaseB);
    const baseC = 1.04 + 0.09 * Math.sin(time * 0.017 + phaseA + 1.3);
    const baseD = 0.74 + 0.09 * Math.cos(time * 0.022 + phaseB + 2.4);

    const maxSegSq = Math.pow(short * 0.12, 2);
    const sparks = [];

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'screen' : 'multiply';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'bevel';

    for (let e = 0; e < ECHOES; e++) {
      const t = e / (ECHOES - 1);
      const shift = (t - 0.5) * 0.24;
      const a = baseA + shift * 0.95;
      const b = baseB - shift * 0.72;
      const c = baseC + shift * 0.45;
      const d = baseD - shift * 0.35;

      for (let s = 0; s <= SAMPLES; s++) {
        let x = u0[s];
        let y = v0[s];
        for (let it = 0; it < 3; it++) {
          const nx = Math.sin(a * y) + c * Math.cos(a * x);
          const ny = Math.sin(b * x) + d * Math.cos(b * y);
          x = nx;
          y = ny;
        }
        sx[s] = cx + x * scale;
        sy[s] = cy - y * scale;
        bin[s] = hueBin(x, y);
      }

      const wave = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 - time * 0.75);
      const isCrest = wave > 0.78;
      ctx.lineWidth = Math.max(0.50, short * (0.00105 + 0.00095 * wave));
      ctx.globalAlpha = 0.28 + 0.46 * wave;

      for (let col = 0; col < 5; col++) {
        ctx.strokeStyle = isCrest ? pal.deep[col] : pal.ink[col];
        ctx.beginPath();
        let run = false;
        for (let s = 1; s <= SAMPLES; s++) {
          const dx = sx[s] - sx[s - 1];
          const dy = sy[s] - sy[s - 1];
          if (bin[s] === col && dx * dx + dy * dy <= maxSegSq) {
            if (!run) { ctx.moveTo(sx[s - 1], sy[s - 1]); run = true; }
            ctx.lineTo(sx[s], sy[s]);
          } else {
            run = false;
          }
        }
        ctx.stroke();
      }

      if (e % 3 === 0) {
        const si = Math.floor(((time * 24 + e * 21) % SAMPLES + SAMPLES) % SAMPLES);
        sparks.push([sx[si], sy[si], 0.55 + 0.45 * wave]);
      }
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    const r = Math.max(1.15, short * 0.0022);
    const haloR = r * (isDark ? 4.4 : 3.2);
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const halo = ctx.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], haloR);
      halo.addColorStop(0, pal.halo + (0.84 * sp[2]).toFixed(3) + ')');
      halo.addColorStop(0.36, pal.halo + (0.40 * sp[2]).toFixed(3) + ')');
      halo.addColorStop(1, pal.halo + '0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.spark;
      ctx.beginPath();
      ctx.arc(sp[0], sp[1], r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (grain) {
      ctx.save();
      ctx.globalAlpha = isDark ? 0.018 : 0.014;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, w, h);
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
