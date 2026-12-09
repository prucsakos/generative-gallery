// Generative Gallery screensaver. Shows the gallery's pieces on every display, one piece at a
// time, cross-fading to the next after a hold time.
//
// Which display shows what comes from gallery/screensaver.json, one entry per piece:
//   "layout": "main"  the piece has one main element. Only the widest display shows the piece;
//                     every other display shows the piece's ambient background colour.
//   "layout": "all"   the piece has no main element. Every display plays it, each with its own seed.
// A piece that has no entry plays on all displays. The piece list itself is read from
// gallery/index.html, so pieces added later are included.
//
// Build (from this folder):
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /platform:x64
//     /out:GenerativeGallery.scr /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll
//     /r:System.Web.Extensions.dll GenerativeGallery.cs
// Install: right-click GenerativeGallery.scr, Install. Keep the three WebView2 DLLs next to it.
// Arguments (Windows screensaver convention): /s run, /c settings, /p <hwnd> preview.
// Check run: GenerativeGallery.scr /s /debug [piece-name] logs to %LOCALAPPDATA%\GenerativeGallerySaver\debug.log,
// saves what each display shows after 15 s as DISPLAYn.png there, and quits.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GenerativeGallerySaver
{
    internal static class Native
    {
        [DllImport("user32.dll")]
        public static extern bool SetProcessDpiAwarenessContext(IntPtr value);

        [StructLayout(LayoutKind.Sequential)]
        public struct LASTINPUTINFO
        {
            public uint cbSize;
            public uint dwTime;
        }

        [DllImport("user32.dll")]
        public static extern bool GetLastInputInfo(ref LASTINPUTINFO info);

        public static uint LastInputTick()
        {
            var info = new LASTINPUTINFO();
            info.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
            return GetLastInputInfo(ref info) ? info.dwTime : 0;
        }
    }

    internal sealed class PieceSettings
    {
        public string Name;
        public int Id;
        public bool MainOnly;
        public string Ambient = "#000000";
        public double HoldSeconds;
    }

    internal sealed class SaverConfig
    {
        public string GalleryDir;
        public double HoldSeconds = 300;
        public string MainDisplay = "";
        public bool Shuffle = true;
        public List<PieceSettings> Pieces = new List<PieceSettings>();
        public string ConfigPath;

        // The gallery folder: the "gallery" folder next to this screensaver's folder, as in the repository.
        public static string FindGalleryDir()
        {
            string exeDir = Path.GetDirectoryName(Application.ExecutablePath);
            string[] candidates = {
                Path.Combine(exeDir, "gallery"),
                Path.GetFullPath(Path.Combine(exeDir, "..", "gallery")),
            };
            foreach (string dir in candidates)
            {
                if (File.Exists(Path.Combine(dir, "index.html"))) return dir;
            }
            return candidates[1];
        }

        public static SaverConfig Load()
        {
            var config = new SaverConfig();
            config.GalleryDir = FindGalleryDir();
            config.ConfigPath = Path.Combine(config.GalleryDir, "screensaver.json");

            var entries = new Dictionary<string, object>();
            if (File.Exists(config.ConfigPath))
            {
                var json = new JavaScriptSerializer().DeserializeObject(File.ReadAllText(config.ConfigPath)) as Dictionary<string, object>;
                if (json != null)
                {
                    if (json.ContainsKey("holdSeconds")) config.HoldSeconds = Convert.ToDouble(json["holdSeconds"]);
                    if (json.ContainsKey("mainDisplay") && json["mainDisplay"] != null) config.MainDisplay = json["mainDisplay"].ToString();
                    if (json.ContainsKey("shuffle")) config.Shuffle = Convert.ToBoolean(json["shuffle"]);
                    if (json.ContainsKey("pieces")) entries = json["pieces"] as Dictionary<string, object> ?? entries;
                }
            }

            // The pieces, in the order of the index page's cards.
            string index = File.ReadAllText(Path.Combine(config.GalleryDir, "index.html"));
            int position = 0;
            foreach (Match match in Regex.Matches(index, "<a class=\"card\" href=\"pieces/([^\"]+)\\.html\"(?: data-id=\"(\\d+)\")?"))
            {
                position++;
                var piece = new PieceSettings();
                piece.Name = match.Groups[1].Value;
                piece.Id = match.Groups[2].Success ? int.Parse(match.Groups[2].Value) : position;
                piece.HoldSeconds = config.HoldSeconds;
                object raw;
                if (entries.TryGetValue(piece.Name, out raw))
                {
                    var entry = raw as Dictionary<string, object>;
                    if (entry != null)
                    {
                        if (entry.ContainsKey("layout")) piece.MainOnly = "main".Equals(entry["layout"]);
                        if (entry.ContainsKey("ambient")) piece.Ambient = entry["ambient"].ToString();
                        if (entry.ContainsKey("holdSeconds")) piece.HoldSeconds = Convert.ToDouble(entry["holdSeconds"]);
                        if (entry.ContainsKey("skip") && Convert.ToBoolean(entry["skip"])) continue;
                    }
                }
                config.Pieces.Add(piece);
            }
            return config;
        }
    }

    // One borderless window over one display, holding a WebView2 that shows screensaver.html.
    internal sealed class DisplayForm : Form
    {
        public readonly Screen Display;
        public readonly WebView2 View;
        public bool Ready;
        public event EventHandler BecameReady;

        public DisplayForm(Screen display)
        {
            Display = display;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.Manual;
            AutoScaleMode = AutoScaleMode.None;
            BackColor = Color.Black;
            ShowInTaskbar = false;
            TopMost = true;
            Bounds = display.Bounds;
            View = new WebView2();
            View.Dock = DockStyle.Fill;
            View.DefaultBackgroundColor = Color.Black;
            Controls.Add(View);
        }

        public async Task StartAsync(CoreWebView2Environment environment, string galleryDir)
        {
            await View.EnsureCoreWebView2Async(environment);
            var core = View.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("gallery.saver", galleryDir, CoreWebView2HostResourceAccessKind.Allow);
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
            {
                Log.Write(Display.DeviceName + " host page loaded, success=" + e.IsSuccess + " " + e.WebErrorStatus);
                Ready = true;
                if (BecameReady != null) BecameReady(this, EventArgs.Empty);
            };
            core.Navigate("https://gallery.saver/screensaver.html");
        }

        public void Show(string json)
        {
            Log.Write(Display.DeviceName + " " + Display.Bounds + " <- " + json);
            if (Ready && View.CoreWebView2 != null) View.CoreWebView2.PostWebMessageAsJson(json);
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            Bounds = Display.Bounds; // again, now that the window lives on its display at that display's scale
            Cursor.Hide();
        }
    }

    internal static class Log
    {
        public static string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenerativeGallerySaver");
        public static bool Debug;
        public static string FirstPiece = ""; // debug: the piece to show first, given after /debug

        public static void Write(string text)
        {
            if (!Debug) return;
            try
            {
                Directory.CreateDirectory(Dir);
                File.AppendAllText(Path.Combine(Dir, "debug.log"), DateTime.Now.ToString("HH:mm:ss.fff") + " " + text + Environment.NewLine);
            }
            catch (Exception)
            {
            }
        }
    }

    internal sealed class Saver
    {
        readonly SaverConfig config;
        readonly List<DisplayForm> forms = new List<DisplayForm>();
        readonly Random random = new Random();
        DisplayForm mainForm;
        List<PieceSettings> order = new List<PieceSettings>();
        int next;
        readonly Timer holdTimer = new Timer();
        readonly Timer inputTimer = new Timer();
        Point startCursor;
        Point lastCursor;
        uint startInput;
        readonly Stopwatch clock = Stopwatch.StartNew();

        public Saver(SaverConfig config)
        {
            this.config = config;
        }

        // The display that shows a main-element piece: the one named in the config, else the widest,
        // then the larger, then the primary.
        static Screen PickMain(Screen[] screens, string named)
        {
            if (!string.IsNullOrEmpty(named))
            {
                foreach (Screen s in screens)
                {
                    if (string.Equals(s.DeviceName, named, StringComparison.OrdinalIgnoreCase)) return s;
                }
            }
            return screens
                .OrderByDescending(s => s.Bounds.Width)
                .ThenByDescending(s => s.Bounds.Width * s.Bounds.Height)
                .ThenByDescending(s => s.Primary)
                .First();
        }

        public async void Start()
        {
            Screen[] screens = Screen.AllScreens;
            Screen main = PickMain(screens, config.MainDisplay);
            Log.Write("gallery " + config.GalleryDir + ", " + config.Pieces.Count + " pieces, main display " + main.DeviceName + " " + main.Bounds);
            string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GenerativeGallerySaver");
            var environment = await CoreWebView2Environment.CreateAsync(null, dataDir, new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));

            foreach (Screen screen in screens)
            {
                var form = new DisplayForm(screen);
                if (screen.DeviceName == main.DeviceName) mainForm = form;
                form.BecameReady += delegate { if (forms.TrueForAll(f => f.Ready) && order.Count == 0) ShowNext(); };
                form.KeyDown += delegate { Quit(); };
                form.MouseDown += delegate { Quit(); };
                forms.Add(form);
                form.Show();
            }
            foreach (DisplayForm form in forms)
            {
                await form.StartAsync(environment, config.GalleryDir);
            }

            startCursor = Cursor.Position;
            startInput = Native.LastInputTick();
            if (Log.Debug)
            {
                // Debug run: no input check; save what every display shows after 15 s, then quit.
                var shot = new Timer();
                shot.Interval = 15000;
                shot.Tick += async delegate
                {
                    shot.Stop();
                    foreach (DisplayForm form in forms)
                    {
                        string file = Path.Combine(Log.Dir, form.Display.DeviceName.Replace("\\", "").Replace(".", "").Replace("\\", "") + ".png");
                        using (var stream = File.Create(file))
                        {
                            await form.View.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, stream);
                        }
                        Log.Write("saved " + file);
                    }
                    Quit();
                };
                shot.Start();
                holdTimer.Tick += delegate { ShowNext(); };
                return;
            }
            inputTimer.Interval = 100;
            inputTimer.Tick += delegate { CheckInput(); };
            inputTimer.Start();
            holdTimer.Tick += delegate { ShowNext(); };
        }

        // Ends on a key, a click or a real mouse move. A move of a few pixels is ignored, as is
        // anything in the first second, while the windows open.
        void CheckInput()
        {
            if (clock.ElapsedMilliseconds < 1000)
            {
                startCursor = Cursor.Position;
                lastCursor = startCursor;
                startInput = Native.LastInputTick();
                return;
            }
            Point now = Cursor.Position;
            bool moved = Math.Abs(now.X - startCursor.X) > 8 || Math.Abs(now.Y - startCursor.Y) > 8;
            bool input = Native.LastInputTick() != startInput;
            // New input while the cursor stood still since the last check is a key or a click.
            if (moved || (input && now == lastCursor)) Quit();
            if (input) startInput = Native.LastInputTick(); // a small jitter: keep watching from here
            lastCursor = now;
        }

        void ShowNext()
        {
            if (config.Pieces.Count == 0) return;
            if (order.Count == 0 || next >= order.Count)
            {
                order = new List<PieceSettings>(config.Pieces);
                if (config.Shuffle) order = order.OrderBy(p => random.Next()).ToList();
                int first = order.FindIndex(p => p.Name == Log.FirstPiece);
                if (first > 0)
                {
                    PieceSettings chosen = order[first];
                    order.RemoveAt(first);
                    order.Insert(0, chosen);
                }
                next = 0;
            }
            PieceSettings piece = order[next++];
            var serializer = new JavaScriptSerializer();
            foreach (DisplayForm form in forms)
            {
                bool isMain = form == mainForm;
                var message = new Dictionary<string, object>();
                message["piece"] = piece.Name;
                message["id"] = piece.Id;
                message["ambient"] = piece.Ambient;
                if (piece.MainOnly && !isMain)
                {
                    message["role"] = "ambient";
                }
                else
                {
                    message["role"] = "piece";
                    // The widest display keeps the piece's own seed; the others get their own,
                    // so a piece that fills every display does not repeat the same picture.
                    if (!isMain) message["seed"] = random.Next(1, 100000);
                }
                form.Show(serializer.Serialize(message));
            }
            holdTimer.Stop();
            holdTimer.Interval = (int)Math.Max(10000, piece.HoldSeconds * 1000);
            holdTimer.Start();
        }

        public void Quit()
        {
            Application.Exit();
        }
    }

    internal static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            try
            {
                Native.SetProcessDpiAwarenessContext(new IntPtr(-4)); // per monitor v2, so bounds are real pixels
            }
            catch (Exception)
            {
            }
            Application.EnableVisualStyles();

            string mode = args.Length > 0 ? args[0].Trim().ToLowerInvariant() : "/s";
            int debugAt = Array.FindIndex(args, a => a.Trim().ToLowerInvariant() == "/debug");
            Log.Debug = debugAt >= 0;
            if (Log.Debug && debugAt + 1 < args.Length) Log.FirstPiece = args[debugAt + 1];
            Log.Write("start " + string.Join(" ", args));
            if (mode.StartsWith("/c") || mode.StartsWith("-c"))
            {
                ShowSettings();
                return;
            }
            if (mode.StartsWith("/p") || mode.StartsWith("-p"))
            {
                return; // no preview in the small settings window
            }

            SaverConfig config = SaverConfig.Load();
            var saver = new Saver(config);
            saver.Start();
            Application.Run();
        }

        static void ShowSettings()
        {
            SaverConfig config = SaverConfig.Load();
            int mainOnly = config.Pieces.Count(p => p.MainOnly);
            string text = "Generative Gallery screensaver\n\n" +
                "Gallery: " + config.GalleryDir + "\n" +
                "Settings: " + config.ConfigPath + "\n\n" +
                config.Pieces.Count + " pieces, " + mainOnly + " of them shown only on the widest display.\n" +
                "Hold time: " + config.HoldSeconds + " s (per piece: holdSeconds).\n\n" +
                "Open the settings file now?";
            if (MessageBox.Show(text, "Generative Gallery", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes
                && File.Exists(config.ConfigPath))
            {
                Process.Start("notepad.exe", "\"" + config.ConfigPath + "\"");
            }
        }
    }
}
