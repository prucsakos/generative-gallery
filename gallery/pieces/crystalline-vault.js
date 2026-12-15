// Crystalline Vault: divergent variation of #24 (A Plume of Colour in Still Water).
// High-symmetry orthogonal lattice pushed three times through a Clifford strange attractor,
// creating luminous architectural ribs around a hollow dark vault in five separated hues.
// Press D (or open with ?theme=light) to toggle dark/light mode.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const GRID_LINES = 22;
  const SAMPLES = 200;
  const EXTENT = 2.46;
  const INK_REFRESH_EVERY = 2;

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
  let forceInk = true;

  function syncPageTheme() {
    if (!document.body) return;
    document.body.classList.toggle('piece-page--pale', !isDark);
  }
  syncPageTheme();

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key && e.key.toLowerCase() === 'd') {
      isDark = !isDark;
      forceInk = true;
      syncPageTheme();
    }
  });

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed + 606);
  const phaseA = seed === DEFAULT_SEED ? 0.2 : random.range(0, Math.PI * 2);

  const curves = [];
  for (let dir = 0; dir < 2; dir++) {
    for (let li = 0; li < GRID_LINES; li++) {
      const u = -1.88 + (3.76 * li) / (GRID_LINES - 1);
      const n = SAMPLES + 1;
      const u0 = new Float32Array(n);
      const v0 = new Float32Array(n);
      for (let s = 0; s < n; s++) {
        const v = -1.88 + (3.76 * s) / SAMPLES;
        u0[s] = dir === 0 ? u : v;
        v0[s] = dir === 0 ? v : u;
      }
      curves.push({
        n: n,
        u0: u0,
        v0: v0,
        sx: new Float32Array(n),
        sy: new Float32Array(n),
        bin: new Uint8Array(n),
      });
    }
  }

  const sparks = [];
  for (let i = 0; i < 16; i++) {
    sparks.push({
      ci: (i * 2) % curves.length,
      pos: random.range(0, SAMPLES - 2),
      dir: i % 2 === 0 ? 1 : -1,
      spd: random.range(0.022, 0.048),
      ph: random.range(0, Math.PI * 2),
    });
  }

  let inkCanvas = null;
  let inkCtx = null;
  let grain = null;
  let frameIndex = 0;

  function hueBin(x, y) {
    return Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 5) % 5;
  }

  function setup(ctx, size) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    inkCanvas = document.createElement('canvas');
    inkCanvas.width = Math.max(1, Math.round(size.width * dpr));
    inkCanvas.height = Math.max(1, Math.round(size.height * dpr));
    inkCtx = inkCanvas.getContext('2d');
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    grain = Gallery.createGrainPattern(ctx, seed + 67, 140);
    frameIndex = 0;
    forceInk = true;
    Gallery.fillBackground(ctx, size, (isDark ? THEMES.dark : THEMES.light).bg);
  }

  function updateAndRenderInk(size, time) {
    if (!inkCtx) return;
    const pal = isDark ? THEMES.dark : THEMES.light;
    const w = size.width;
    const h = size.height;
    const short = Math.min(w, h);
    const scale = (short * 0.5) / EXTENT;
    const cx = w * 0.5;
    const cy = h * 0.52;

    const a = -1.72 + 0.08 * Math.sin(time * 0.018 + phaseA);
    const b = 1.72 + 0.08 * Math.sin(time * 0.015 + phaseA + 0.7);
    const c = 0.62 + 0.09 * Math.cos(time * 0.014 + phaseA + 1.4);
    const d = 1.18 + 0.09 * Math.sin(time * 0.016 + phaseA + 2.1);

    for (let ci = 0; ci < curves.length; ci++) {
      const cv = curves[ci];
      for (let s = 0; s < cv.n; s++) {
        let x = cv.u0[s];
        let y = cv.v0[s];
        for (let it = 0; it < 3; it++) {
          const nx = Math.sin(a * y) + c * Math.cos(a * x);
          const ny = Math.sin(b * x) + d * Math.cos(b * y);
          x = nx;
          y = ny;
        }
        cv.sx[s] = cx + x * scale;
        cv.sy[s] = cy - y * scale;
        cv.bin[s] = hueBin(x, y);
      }
    }

    inkCtx.clearRect(0, 0, w, h);
    const maxSegSq = Math.pow(short * 0.11, 2);
    const foldSq = Math.pow(short * 0.0085, 2);

    inkCtx.save();
    inkCtx.lineCap = 'butt';
    inkCtx.lineJoin = 'bevel';
    for (let col = 0; col < 5; col++) {
      inkCtx.strokeStyle = pal.ink[col];
      inkCtx.lineWidth = Math.max(0.55, short * 0.00125);
      inkCtx.globalAlpha = isDark ? 0.56 : 0.62;
      inkCtx.beginPath();
      for (let ci = 0; ci < curves.length; ci++) {
        const cv = curves[ci];
        let run = false;
        for (let s = 1; s < cv.n; s++) {
          const dx = cv.sx[s] - cv.sx[s - 1];
          const dy = cv.sy[s] - cv.sy[s - 1];
          if (cv.bin[s] === col && dx * dx + dy * dy <= maxSegSq) {
            if (!run) { inkCtx.moveTo(cv.sx[s - 1], cv.sy[s - 1]); run = true; }
            inkCtx.lineTo(cv.sx[s], cv.sy[s]);
          } else {
            run = false;
          }
        }
      }
      inkCtx.stroke();

      inkCtx.strokeStyle = pal.deep[col];
      inkCtx.lineWidth = Math.max(0.85, short * 0.0020);
      inkCtx.globalAlpha = 0.78;
      inkCtx.beginPath();
      for (let ci = 0; ci < curves.length; ci++) {
        const cv = curves[ci];
        let run = false;
        for (let s = 1; s < cv.n; s++) {
          const dx = cv.sx[s] - cv.sx[s - 1];
          const dy = cv.sy[s] - cv.sy[s - 1];
          if (cv.bin[s] === col && dx * dx + dy * dy <= foldSq) {
            if (!run) { inkCtx.moveTo(cv.sx[s - 1], cv.sy[s - 1]); run = true; }
            inkCtx.lineTo(cv.sx[s], cv.sy[s]);
          } else {
            run = false;
          }
        }
      }
      inkCtx.stroke();
    }
    inkCtx.restore();
  }

  function draw(ctx, size, dt, time) {
    const pal = isDark ? THEMES.dark : THEMES.light;
    const w = size.width;
    const h = size.height;
    const short = Math.min(w, h);

    if (forceInk || frameIndex % INK_REFRESH_EVERY === 0) {
      updateAndRenderInk(size, time);
      forceInk = false;
    }
    frameIndex++;

    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.52, short * 0.08, w * 0.5, h * 0.52, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, pal.bg);
    bgGrad.addColorStop(1, pal.bgEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (inkCanvas) {
      ctx.save();
      ctx.globalCompositeOperation = isDark ? 'screen' : 'multiply';
      ctx.drawImage(inkCanvas, 0, 0, w, h);
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    const r = Math.max(1.2, short * 0.0022);
    const haloR = r * (isDark ? 4.4 : 3.2);
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const cv = curves[sp.ci];
      sp.pos += sp.dir * sp.spd * 180 * dt;
      if (sp.pos >= cv.n - 1) { sp.pos = cv.n - 2; sp.dir = -1; }
      if (sp.pos < 0) { sp.pos = 0; sp.dir = 1; }
      const i0 = Math.max(0, Math.min(cv.n - 2, Math.floor(sp.pos)));
      const f = sp.pos - i0;
      const sx = cv.sx[i0] + (cv.sx[i0 + 1] - cv.sx[i0]) * f;
      const sy = cv.sy[i0] + (cv.sy[i0 + 1] - cv.sy[i0]) * f;
      const breathe = 0.78 + 0.22 * Math.sin(time * 2.1 + sp.ph);

      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
      halo.addColorStop(0, pal.halo + (0.84 * breathe).toFixed(3) + ')');
      halo.addColorStop(0.36, pal.halo + (0.40 * breathe).toFixed(3) + ')');
      halo.addColorStop(1, pal.halo + '0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.spark;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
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
