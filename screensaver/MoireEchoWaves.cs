using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MoireEchoWavesScreenSaver
{
    internal static class NativeMethods
    {
        [DllImport("user32.dll")]
        public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

        [DllImport("user32.dll", EntryPoint = "SetWindowLong")]
        private static extern int SetWindowLong32(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")]
        private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);

        [DllImport("user32.dll", EntryPoint = "GetWindowLong")]
        private static extern int GetWindowLong32(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")]
        private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);

        public static IntPtr SetWindowLongPtr(IntPtr hWnd, int nIndex, IntPtr dwNewLong)
        {
            return IntPtr.Size == 8
                ? SetWindowLongPtr64(hWnd, nIndex, dwNewLong)
                : new IntPtr(SetWindowLong32(hWnd, nIndex, dwNewLong.ToInt32()));
        }

        public static IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex)
        {
            return IntPtr.Size == 8
                ? GetWindowLongPtr64(hWnd, nIndex)
                : new IntPtr(GetWindowLong32(hWnd, nIndex));
        }

        [DllImport("user32.dll")]
        public static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        public static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        public static readonly IntPtr DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = new IntPtr(-4);
        public const int GWL_STYLE = -16;
        public const int WS_CHILD = 0x40000000;

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }
    }

    internal sealed class SaverSettings
    {
        private const string RegPath = @"Software\GenerativeGallery\MoireEchoWavesScreenSaver";

        public bool DarkTheme = true;
        public double Speed = 1.0;
        public int Seed = 5050;

        public static SaverSettings Load()
        {
            var s = new SaverSettings();
            try
            {
                using (var key = Registry.CurrentUser.OpenSubKey(RegPath))
                {
                    if (key != null)
                    {
                        var themeObj = key.GetValue("Theme") as string;
                        if (themeObj != null)
                            s.DarkTheme = !string.Equals(themeObj, "light", StringComparison.OrdinalIgnoreCase);

                        var speedObj = key.GetValue("Speed") as string;
                        double parsedSpeed;
                        if (speedObj != null && double.TryParse(speedObj, NumberStyles.Float, CultureInfo.InvariantCulture, out parsedSpeed))
                            s.Speed = Math.Max(0.1, Math.Min(3.0, parsedSpeed));

                        var seedObj = key.GetValue("Seed");
                        if (seedObj is int)
                            s.Seed = (int)seedObj;
                    }
                }
            }
            catch
            {
                // Fall back to defaults cleanly
            }
            return s;
        }

        public void Save()
        {
            try
            {
                using (var key = Registry.CurrentUser.CreateSubKey(RegPath))
                {
                    if (key != null)
                    {
                        key.SetValue("Theme", DarkTheme ? "dark" : "light", RegistryValueKind.String);
                        key.SetValue("Speed", Speed.ToString("0.00", CultureInfo.InvariantCulture), RegistryValueKind.String);
                        key.SetValue("Seed", Seed, RegistryValueKind.DWord);
                    }
                }
            }
            catch
            {
                // Ignore registry write failures in restricted environments
            }
        }
    }

    /// <summary>
    /// Faithful native renderer of Piece #185 (08 - Moire Echo Waves).
    /// Matches gallery/pieces/moire-echo-waves.js parameters, trefoil seed,
    /// 28 phase-shifted 3-iterate Clifford echoes, traveling wave crests,
    /// 5-hue angular palette, radial vignette, and luminous traveling sparks.
    /// </summary>
    internal sealed class MoireRenderer : IDisposable
    {
        private const int DEFAULT_SEED = 5050;
        private const int ECHOES = 28;
        private const int SAMPLES = 300;
        private const double EXTENT = 2.40;

        private static readonly Color DarkBgCenter = Color.FromArgb(10, 13, 20);      // #0a0d14
        private static readonly Color DarkBgEdge   = Color.FromArgb(5, 6, 11);        // #05060b
        private static readonly Color[] DarkInk = new Color[]
        {
            Color.FromArgb(0x72, 0xcc, 0xa0),
            Color.FromArgb(0xeb, 0xb6, 0x63),
            Color.FromArgb(0xeb, 0x7c, 0x70),
            Color.FromArgb(0x69, 0xc8, 0xe3),
            Color.FromArgb(0xb0, 0x91, 0xeb),
        };
        private static readonly Color[] DarkDeep = new Color[]
        {
            Color.FromArgb(0xd4, 0xfa, 0xea),
            Color.FromArgb(0xff, 0xeb, 0xc2),
            Color.FromArgb(0xff, 0xd1, 0xc9),
            Color.FromArgb(0xcc, 0xf3, 0xff),
            Color.FromArgb(0xea, 0xdc, 0xff),
        };
        private static readonly Color DarkSpark = Color.FromArgb(0xff, 0xfb, 0xe8);
        private static readonly Color DarkHalo  = Color.FromArgb(255, 208, 125);

        private static readonly Color LightBgCenter = Color.FromArgb(0xf4, 0xf2, 0xee);
        private static readonly Color LightBgEdge   = Color.FromArgb(0xea, 0xe6, 0xde);
        private static readonly Color[] LightInk = new Color[]
        {
            Color.FromArgb(0x1d, 0x47, 0x1d),
            Color.FromArgb(0x6f, 0x49, 0x0c),
            Color.FromArgb(0x66, 0x1a, 0x14),
            Color.FromArgb(0x11, 0x3a, 0x48),
            Color.FromArgb(0x31, 0x1a, 0x4f),
        };
        private static readonly Color[] LightDeep = new Color[]
        {
            Color.FromArgb(0x0a, 0x1d, 0x0b),
            Color.FromArgb(0x38, 0x20, 0x03),
            Color.FromArgb(0x30, 0x09, 0x06),
            Color.FromArgb(0x06, 0x18, 0x20),
            Color.FromArgb(0x14, 0x08, 0x24),
        };
        private static readonly Color LightSpark = Color.FromArgb(0xff, 0xf8, 0xde);
        private static readonly Color LightHalo  = Color.FromArgb(232, 200, 124);

        private readonly bool _isDark;
        private readonly double _phaseA;
        private readonly double _phaseB;
        private readonly double[] _u0 = new double[SAMPLES + 1];
        private readonly double[] _v0 = new double[SAMPLES + 1];
        private readonly float[] _sx = new float[SAMPLES + 1];
        private readonly float[] _sy = new float[SAMPLES + 1];
        private readonly byte[] _bin = new byte[SAMPLES + 1];

        private Bitmap _bgCache;
        private int _bgW;
        private int _bgH;
        private readonly GraphicsPath _workPath = new GraphicsPath();
        private readonly Pen _linePen = new Pen(Color.White, 1f) { LineJoin = LineJoin.Bevel };
        private readonly Pen _glowPen = new Pen(Color.White, 2f) { LineJoin = LineJoin.Bevel };
        private readonly List<SparkPoint> _sparks = new List<SparkPoint>(16);

        public MoireRenderer(bool isDark, int seed)
        {
            _isDark = isDark;
            if (seed == DEFAULT_SEED)
            {
                _phaseA = 0.4;
                _phaseB = 1.9;
            }
            else
            {
                // Mulberry32 matching Gallery.createRandom(seed + 808)
                uint state = unchecked((uint)(seed + 808));
                _phaseA = NextMulberry(ref state) * Math.PI * 2.0;
                _phaseB = NextMulberry(ref state) * Math.PI * 2.0;
            }

            for (int s = 0; s <= SAMPLES; s++)
            {
                double ang = (Math.PI * 2.0 * s) / SAMPLES;
                double r = 1.25 + 0.32 * Math.Cos(3.0 * ang);
                _u0[s] = Math.Cos(ang) * r;
                _v0[s] = Math.Sin(ang) * r;
            }
        }

        private static double NextMulberry(ref uint state)
        {
            unchecked
            {
                state += 0x6d2b79f5u;
                uint t = state;
                t = (t ^ (t >> 15)) * (t | 1u);
                t ^= t + ((t ^ (t >> 7)) * (t | 61u));
                return ((t ^ (t >> 14)) >> 0) / 4294967296.0;
            }
        }

        private static byte HueBin(double x, double y)
        {
            double frac = (Math.Atan2(y, x) + Math.PI) / (Math.PI * 2.0);
            int idx = (int)Math.Floor(frac * 5.0);
            if (idx < 0) idx = 0;
            return (byte)(idx % 5);
        }

        private void EnsureBackground(int w, int h)
        {
            if (_bgCache != null && _bgW == w && _bgH == h)
                return;

            if (_bgCache != null)
            {
                _bgCache.Dispose();
                _bgCache = null;
            }

            _bgW = Math.Max(1, w);
            _bgH = Math.Max(1, h);
            _bgCache = new Bitmap(_bgW, _bgH, PixelFormat.Format32bppPArgb);

            Color cCenter = _isDark ? DarkBgCenter : LightBgCenter;
            Color cEdge   = _isDark ? DarkBgEdge   : LightBgEdge;

            using (var g = Graphics.FromImage(_bgCache))
            {
                g.Clear(cEdge);
                float cx = _bgW * 0.5f;
                float cy = _bgH * 0.52f;
                float rad = Math.Max(_bgW, _bgH) * 0.78f;

                using (var path = new GraphicsPath())
                {
                    path.AddEllipse(cx - rad, cy - rad, rad * 2f, rad * 2f);
                    using (var pgb = new PathGradientBrush(path))
                    {
                        pgb.CenterPoint = new PointF(cx, cy);
                        pgb.CenterColor = cCenter;
                        pgb.SurroundColors = new Color[] { cEdge };
                        g.FillRectangle(pgb, 0, 0, _bgW, _bgH);
                    }
                }
            }
        }

        public void Render(Graphics g, int w, int h, double time)
        {
            if (w <= 2 || h <= 2) return;

            EnsureBackground(w, h);
            g.CompositingMode = CompositingMode.SourceCopy;
            g.DrawImageUnscaled(_bgCache, 0, 0);

            g.CompositingMode = CompositingMode.SourceOver;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;

            double shortSide = Math.Min(w, h);
            double scale = (shortSide * 0.5) / EXTENT;
            double cx = w * 0.5;
            double cy = h * 0.52;

            double baseA = -1.46 + 0.10 * Math.Sin(time * 0.025 + _phaseA);
            double baseB =  1.62 + 0.09 * Math.Cos(time * 0.020 + _phaseB);
            double baseC =  1.04 + 0.09 * Math.Sin(time * 0.017 + _phaseA + 1.3);
            double baseD =  0.74 + 0.09 * Math.Cos(time * 0.022 + _phaseB + 2.4);

            float maxSegSq = (float)Math.Pow(shortSide * 0.12, 2.0);
            Color[] inkPal  = _isDark ? DarkInk  : LightInk;
            Color[] deepPal = _isDark ? DarkDeep : LightDeep;

            _sparks.Clear();

            for (int e = 0; e < ECHOES; e++)
            {
                double t = (double)e / (ECHOES - 1);
                double shift = (t - 0.5) * 0.24;
                double a = baseA + shift * 0.95;
                double b = baseB - shift * 0.72;
                double c = baseC + shift * 0.45;
                double d = baseD - shift * 0.35;

                for (int s = 0; s <= SAMPLES; s++)
                {
                    double x = _u0[s];
                    double y = _v0[s];
                    for (int it = 0; it < 3; it++)
                    {
                        double nx = Math.Sin(a * y) + c * Math.Cos(a * x);
                        double ny = Math.Sin(b * x) + d * Math.Cos(b * y);
                        x = nx;
                        y = ny;
                    }
                    _sx[s] = (float)(cx + x * scale);
                    _sy[s] = (float)(cy - y * scale);
                    _bin[s] = HueBin(x, y);
                }

                double wave = 0.5 + 0.5 * Math.Sin(t * Math.PI * 2.0 - time * 0.75);
                bool isCrest = wave > 0.78;
                float lineW = (float)Math.Max(0.65, shortSide * (0.00105 + 0.00095 * wave));
                // Boost alpha slightly on dark crests to emulate luminous screen-blend glow
                double alphaF = 0.28 + 0.46 * wave;
                if (_isDark && isCrest) alphaF = Math.Min(0.95, alphaF * 1.15);
                int alphaByte = Math.Max(10, Math.Min(255, (int)Math.Round(alphaF * 255.0)));

                _linePen.Width = lineW;
                if (_isDark && isCrest) _glowPen.Width = lineW * 2.6f;

                for (int col = 0; col < 5; col++)
                {
                    Color baseCol = isCrest ? deepPal[col] : inkPal[col];

                    _workPath.Reset();
                    bool hasAny = false;
                    int segStart = -1;

                    for (int s = 1; s <= SAMPLES; s++)
                    {
                        float dx = _sx[s] - _sx[s - 1];
                        float dy = _sy[s] - _sy[s - 1];
                        bool valid = (_bin[s] == col) && (dx * dx + dy * dy <= maxSegSq);

                        if (valid)
                        {
                            if (segStart < 0) segStart = s - 1;
                        }
                        else
                        {
                            if (segStart >= 0)
                            {
                                AddPolyline(_workPath, segStart, s - 1);
                                hasAny = true;
                                segStart = -1;
                            }
                        }
                    }
                    if (segStart >= 0)
                    {
                        AddPolyline(_workPath, segStart, SAMPLES);
                        hasAny = true;
                    }

                    if (!hasAny) continue;

                    // Soft luminous under-halo on dark wave crests to recreate HTML5 'screen' glow
                    if (_isDark && isCrest)
                    {
                        int glowA = Math.Max(8, Math.Min(90, (int)Math.Round(alphaF * 65.0)));
                        _glowPen.Color = Color.FromArgb(glowA, inkPal[col]);
                        g.DrawPath(_glowPen, _workPath);
                    }

                    _linePen.Color = Color.FromArgb(alphaByte, baseCol);
                    g.DrawPath(_linePen, _workPath);
                }

                if (e % 3 == 0)
                {
                    double raw = (time * 24.0 + e * 21.0) % SAMPLES;
                    if (raw < 0) raw += SAMPLES;
                    int si = (int)Math.Floor(raw);
                    _sparks.Add(new SparkPoint(_sx[si], _sy[si], (float)(0.55 + 0.45 * wave)));
                }
            }

            // Luminous traveling sparks + soft radial halos
            float r = (float)Math.Max(1.15, shortSide * 0.0022);
            float haloR = r * (_isDark ? 4.8f : 3.4f);
            Color haloRgb = _isDark ? DarkHalo : LightHalo;
            Color sparkCol = _isDark ? DarkSpark : LightSpark;

            using (var coreBrush = new SolidBrush(sparkCol))
            {
                for (int i = 0; i < _sparks.Count; i++)
                {
                    var sp = _sparks[i];
                    using (var haloPath = new GraphicsPath())
                    {
                        haloPath.AddEllipse(sp.X - haloR, sp.Y - haloR, haloR * 2f, haloR * 2f);
                        using (var pgb = new PathGradientBrush(haloPath))
                        {
                            pgb.CenterPoint = new PointF(sp.X, sp.Y);
                            int a0 = Math.Min(255, (int)Math.Round(215.0 * sp.Intensity));
                            int a1 = Math.Min(255, (int)Math.Round(102.0 * sp.Intensity));
                            pgb.InterpolationColors = new ColorBlend
                            {
                                Positions = new float[] { 0.0f, 0.64f, 1.0f },
                                Colors = new Color[]
                                {
                                    Color.FromArgb(0, haloRgb),
                                    Color.FromArgb(a1, haloRgb),
                                    Color.FromArgb(a0, haloRgb),
                                }
                            };
                            g.FillPath(pgb, haloPath);
                        }
                    }

                    float cr = r * 0.78f;
                    g.FillEllipse(coreBrush, sp.X - cr, sp.Y - cr, cr * 2f, cr * 2f);
                }
            }
        }

        private void AddPolyline(GraphicsPath path, int startIdx, int endIdx)
        {
            int count = endIdx - startIdx + 1;
            if (count < 2) return;
            var pts = new PointF[count];
            for (int i = 0; i < count; i++)
            {
                pts[i] = new PointF(_sx[startIdx + i], _sy[startIdx + i]);
            }
            path.StartFigure();
            path.AddLines(pts);
        }

        public void Dispose()
        {
            if (_bgCache != null)
            {
                _bgCache.Dispose();
                _bgCache = null;
            }
            _workPath.Dispose();
            _linePen.Dispose();
            _glowPen.Dispose();
        }

        private struct SparkPoint
        {
            public readonly float X;
            public readonly float Y;
            public readonly float Intensity;
            public SparkPoint(float x, float y, float intensity)
            {
                X = x;
                Y = y;
                Intensity = intensity;
            }
        }
    }

    internal sealed class ScreenSaverForm : Form
    {
        private readonly MoireRenderer _renderer;
        private readonly Stopwatch _clock;
        private readonly double _speed;
        private readonly double _timeOffset;
        private readonly bool _previewMode;
        private readonly IntPtr _previewParent;
        private readonly Timer _timer;
        private Point _initialMouse;
        private bool _mouseInitialized;
        private long _startTicks;

        public ScreenSaverForm(Rectangle bounds, SaverSettings settings, Stopwatch sharedClock, double timeOffset)
        {
            _previewMode = false;
            _previewParent = IntPtr.Zero;
            _speed = settings.Speed;
            _timeOffset = timeOffset;
            _clock = sharedClock;
            _renderer = new MoireRenderer(settings.DarkTheme, settings.Seed);

            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.Manual;
            Bounds = bounds;
            TopMost = true;
            ShowInTaskbar = false;
            BackColor = settings.DarkTheme ? Color.FromArgb(5, 6, 11) : Color.FromArgb(234, 230, 222);

            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);
            UpdateStyles();

            _startTicks = Stopwatch.GetTimestamp();

            _timer = new Timer();
            _timer.Interval = 16; // ~60 FPS target
            _timer.Tick += OnTick;
            _timer.Start();
        }

        public ScreenSaverForm(IntPtr previewHandle, SaverSettings settings)
        {
            _previewMode = true;
            _previewParent = previewHandle;
            _speed = settings.Speed;
            _timeOffset = 0.0;
            _clock = Stopwatch.StartNew();
            _renderer = new MoireRenderer(settings.DarkTheme, settings.Seed);

            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            BackColor = settings.DarkTheme ? Color.FromArgb(5, 6, 11) : Color.FromArgb(234, 230, 222);

            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);
            UpdateStyles();

            NativeMethods.SetParent(Handle, previewHandle);
            IntPtr style = NativeMethods.GetWindowLongPtr(Handle, NativeMethods.GWL_STYLE);
            NativeMethods.SetWindowLongPtr(Handle, NativeMethods.GWL_STYLE, new IntPtr(style.ToInt64() | NativeMethods.WS_CHILD));

            NativeMethods.RECT rect;
            if (NativeMethods.GetClientRect(previewHandle, out rect))
            {
                Location = new Point(0, 0);
                Size = new Size(Math.Max(16, rect.Right - rect.Left), Math.Max(16, rect.Bottom - rect.Top));
            }

            _timer = new Timer();
            _timer.Interval = 33; // ~30 FPS for small preview box
            _timer.Tick += OnTick;
            _timer.Start();
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (!_previewMode)
            {
                Cursor.Hide();
                Activate();
            }
        }

        private void OnTick(object sender, EventArgs e)
        {
            if (_previewMode && _previewParent != IntPtr.Zero && !NativeMethods.IsWindow(_previewParent))
            {
                Application.Exit();
                return;
            }
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            double elapsed = _clock.Elapsed.TotalSeconds * _speed + _timeOffset;
            _renderer.Render(e.Graphics, ClientSize.Width, ClientSize.Height, elapsed);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            // Rendered completely inside OnPaint using cached double-buffered background
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            if (_previewMode) return;

            // Ignore OS cursor-warp jitter during the first 450ms after launch
            double msSinceStart = (Stopwatch.GetTimestamp() - _startTicks) * 1000.0 / Stopwatch.Frequency;
            if (msSinceStart < 450.0) return;

            Point screenPt = PointToScreen(e.Location);
            if (!_mouseInitialized)
            {
                _initialMouse = screenPt;
                _mouseInitialized = true;
                return;
            }

            int dx = Math.Abs(screenPt.X - _initialMouse.X);
            int dy = Math.Abs(screenPt.Y - _initialMouse.Y);
            if (dx > 10 || dy > 10)
            {
                ExitSaver();
            }
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            if (!_previewMode) ExitSaver();
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            base.OnKeyDown(e);
            if (!_previewMode) ExitSaver();
        }

        private void ExitSaver()
        {
            try { Cursor.Show(); } catch { }
            Application.Exit();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_timer != null)
                {
                    _timer.Stop();
                    _timer.Dispose();
                }
                if (_renderer != null)
                {
                    _renderer.Dispose();
                }
            }
            base.Dispose(disposing);
        }
    }

    internal sealed class ConfigForm : Form
    {
        private readonly SaverSettings _settings;
        private readonly RadioButton _rbDark;
        private readonly RadioButton _rbLight;
        private readonly TrackBar _tbSpeed;
        private readonly Label _lblSpeed;
        private readonly NumericUpDown _numSeed;

        public ConfigForm(SaverSettings settings)
        {
            _settings = settings;
            Text = "Moire Echo Waves — Screen Saver Settings";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(370, 235);
            Font = new Font("Segoe UI", 9.5f);

            var lblTitle = new Label
            {
                Text = "08 · Moire Echo Waves (Generative Gallery #185)",
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                Location = new Point(16, 14),
                AutoSize = true
            };
            Controls.Add(lblTitle);

            var lblTheme = new Label { Text = "Theme:", Location = new Point(16, 52), AutoSize = true };
            _rbDark = new RadioButton { Text = "Obsidian Dark", Location = new Point(110, 50), AutoSize = true, Checked = settings.DarkTheme };
            _rbLight = new RadioButton { Text = "Archival Light", Location = new Point(235, 50), AutoSize = true, Checked = !settings.DarkTheme };
            Controls.AddRange(new Control[] { lblTheme, _rbDark, _rbLight });

            var lblSpdTitle = new Label { Text = "Animation Speed:", Location = new Point(16, 92), AutoSize = true };
            _tbSpeed = new TrackBar
            {
                Location = new Point(135, 84),
                Size = new Size(165, 36),
                Minimum = 2,
                Maximum = 25,
                TickFrequency = 5,
                Value = Math.Max(2, Math.Min(25, (int)Math.Round(settings.Speed * 10.0)))
            };
            _lblSpeed = new Label
            {
                Text = (_tbSpeed.Value / 10.0).ToString("0.0x", CultureInfo.InvariantCulture),
                Location = new Point(308, 92),
                AutoSize = true
            };
            _tbSpeed.Scroll += (s, e) =>
            {
                _lblSpeed.Text = (_tbSpeed.Value / 10.0).ToString("0.0x", CultureInfo.InvariantCulture);
            };
            Controls.AddRange(new Control[] { lblSpdTitle, _tbSpeed, _lblSpeed });

            var lblSeed = new Label { Text = "Seed:", Location = new Point(16, 140), AutoSize = true };
            _numSeed = new NumericUpDown
            {
                Location = new Point(110, 137),
                Width = 100,
                Minimum = 1,
                Maximum = 999999,
                Value = Math.Max(1, Math.Min(999999, settings.Seed))
            };
            Controls.AddRange(new Control[] { lblSeed, _numSeed });

            var btnSave = new Button { Text = "Save", DialogResult = DialogResult.OK, Location = new Point(192, 186), Size = new Size(76, 30) };
            var btnCancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, Location = new Point(276, 186), Size = new Size(76, 30) };
            btnSave.Click += (s, e) =>
            {
                _settings.DarkTheme = _rbDark.Checked;
                _settings.Speed = _tbSpeed.Value / 10.0;
                _settings.Seed = (int)_numSeed.Value;
                _settings.Save();
            };
            AcceptButton = btnSave;
            CancelButton = btnCancel;
            Controls.AddRange(new Control[] { btnSave, btnCancel });
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            try
            {
                NativeMethods.SetProcessDpiAwarenessContext(NativeMethods.DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            }
            catch
            {
                try { NativeMethods.SetProcessDPIAware(); } catch { }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            var settings = SaverSettings.Load();

            // Verification helper: --render-test <output.png> [width] [height] [timeSec] [dark|light]
            if (args.Length >= 2 && string.Equals(args[0], "--render-test", StringComparison.OrdinalIgnoreCase))
            {
                RunRenderTest(args, settings);
                return;
            }

            if (args.Length == 0)
            {
                RunFullScreen(settings);
                return;
            }

            string first = args[0].Trim().ToLowerInvariant();
            string second = args.Length > 1 ? args[1].Trim() : null;

            if (first.Length > 2 && (first[2] == ':' || first[2] == ' '))
            {
                second = first.Substring(3).Trim();
                first = first.Substring(0, 2);
            }
            else if (first.Length >= 2)
            {
                first = first.Substring(0, 2);
            }

            if (first == "/c" || first == "-c")
            {
                using (var cfg = new ConfigForm(settings))
                {
                    cfg.ShowDialog();
                }
            }
            else if (first == "/p" || first == "-p")
            {
                long hwndVal;
                if (!string.IsNullOrEmpty(second) && long.TryParse(second, out hwndVal))
                {
                    Application.Run(new ScreenSaverForm(new IntPtr(hwndVal), settings));
                }
            }
            else
            {
                // /s or any default launch runs fullscreen animated screensaver
                RunFullScreen(settings);
            }
        }

        private static void RunFullScreen(SaverSettings settings)
        {
            var sharedClock = Stopwatch.StartNew();
            var screens = Screen.AllScreens;
            ScreenSaverForm primaryForm = null;

            for (int i = 0; i < screens.Length; i++)
            {
                // Gentle phase offset per extra monitor so multi-monitor setups feel alive
                var form = new ScreenSaverForm(screens[i].Bounds, settings, sharedClock, i * 1.4);
                if (i == 0)
                {
                    primaryForm = form;
                }
                else
                {
                    form.Show();
                }
            }

            if (primaryForm != null)
            {
                Application.Run(primaryForm);
            }
        }

        private static void RunRenderTest(string[] args, SaverSettings settings)
        {
            string outPath = args[1];
            int w = args.Length > 2 ? int.Parse(args[2], CultureInfo.InvariantCulture) : 1920;
            int h = args.Length > 3 ? int.Parse(args[3], CultureInfo.InvariantCulture) : 1200;
            double t = args.Length > 4 ? double.Parse(args[4], CultureInfo.InvariantCulture) : 2.5;
            bool isDark = args.Length > 5
                ? !string.Equals(args[5], "light", StringComparison.OrdinalIgnoreCase)
                : settings.DarkTheme;

            using (var renderer = new MoireRenderer(isDark, settings.Seed))
            using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppPArgb))
            using (var g = Graphics.FromImage(bmp))
            {
                // Warm up background cache
                renderer.Render(g, w, h, t);
                // Measure steady-state frame time across 10 frames
                var sw = Stopwatch.StartNew();
                for (int i = 0; i < 10; i++)
                {
                    renderer.Render(g, w, h, t + i * 0.016);
                }
                sw.Stop();
                bmp.Save(outPath, ImageFormat.Png);
                Console.WriteLine(string.Format(CultureInfo.InvariantCulture,
                    "RENDER_OK {0}x{1} avg_ms={2:0.00} fps_est={3:0.0}",
                    w, h, sw.Elapsed.TotalMilliseconds / 10.0, 10000.0 / sw.Elapsed.TotalMilliseconds));
            }
        }
    }
}
