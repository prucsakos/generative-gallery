r"""Frame-rate check for gallery pieces.

Runs each piece twice with a fake requestAnimationFrame clock, once at 60 Hz and once at
144 Hz, for the same simulated seconds, then compares the two canvases (downsampled to
64x36). A piece whose pace depends on the refresh rate shows a large difference. It also
times draw() on a 2560x1440 canvas at 144 Hz.

Usage:
  C:\Python314\python.exe tests\fps_check.py <gallery_root> <piece-name> [<piece-name> ...] [--seconds 20] [--no-timing]

Output, one line per piece:
  name  diff=<mean abs RGB diff 0-255>  lum60=<mean luminance>  lum144=<...>  ms=<avg>/<worst> at 2560x1440
pace144/60 compares how much the image changes over the next 0.5 s at each rate: about 1.0 means
the piece moves at the same pace at 60 and 144 Hz; about 2.4 means it runs 2.4 times too fast at
144 Hz. diff compares the two images at the same moment; chaotic simulations differ in detail, so
also compare lum60/lum144 (similar means the same density). ms is draw time per frame including
the canvas flush; under ~6.9 ms holds 144 Hz, under ~16 ms holds 60 Hz (headless, so indicative).
"""
import functools
import http.server
import sys
import threading

from playwright.sync_api import sync_playwright

INIT = r"""
(() => {
  const realNow = performance.now.bind(performance);
  let fake = 0;
  let nextId = 1;
  const queue = new Map();
  window.requestAnimationFrame = function (cb) { const id = nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = function (id) { queue.delete(id); };
  performance.now = function () { return fake; };
  const realDateNow = Date.now;
  const dateBase = realDateNow();
  Date.now = function () { return dateBase + fake; };
  let s = 12345 >>> 0;
  Math.random = function () {
    s = (s + 0x6d2b79f5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__step = function (frames, hz) {
    let busy = 0, worst = 0;
    for (let i = 0; i < frames; i++) {
      fake += 1000 / hz;
      const cbs = Array.from(queue.values());
      queue.clear();
      const t0 = realNow();
      for (const cb of cbs) cb(fake);
      const c = document.querySelector('canvas');
      if (c && c.width) c.getContext('2d').getImageData(0, 0, 1, 1); // flush the drawing, so its cost is counted
      const d = realNow() - t0;
      busy += d; if (d > worst) worst = d;
    }
    return { avg: busy / frames, worst: worst };
  };
  window.__sample = function () {
    const c = document.querySelector('canvas');
    const small = document.createElement('canvas');
    small.width = 64; small.height = 36;
    const sctx = small.getContext('2d');
    sctx.drawImage(c, 0, 0, 64, 36);
    return Array.from(sctx.getImageData(0, 0, 64, 36).data);
  };
})();
"""


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=root)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def run(page, url, hz, seconds):
    page.goto(url)
    page.wait_for_load_state("load")
    total = int(seconds * hz)
    stats = None
    done = 0
    while done < total:
        n = min(600, total - done)
        stats = page.evaluate("([n, hz]) => window.__step(n, hz)", [n, hz])
        done += n
    first = page.evaluate("() => window.__sample()")
    page.evaluate("([n, hz]) => window.__step(n, hz)", [int(0.5 * hz), hz])
    second = page.evaluate("() => window.__sample()")
    return first, stats, second


def mad(a, b):
    return sum(abs(a[i] - b[i]) for i in range(len(a)) if i % 4 != 3) / (len(a) * 3 / 4)


def lum(px):
    total = 0
    for i in range(0, len(px), 4):
        total += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
    return total / (len(px) / 4)


def main():
    args = sys.argv[1:]
    seconds = 20.0
    timing = True
    if "--seconds" in args:
        i = args.index("--seconds")
        seconds = float(args[i + 1])
        del args[i:i + 2]
    if "--no-timing" in args:
        args.remove("--no-timing")
        timing = False
    root, names = args[0], args[1:]
    httpd = serve(root)
    base = f"http://127.0.0.1:{httpd.server_address[1]}/pieces/"
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--ignore-gpu-blocklist", "--enable-gpu-rasterization"])
        for name in names:
            url = base + name + ".html?preview"
            try:
                results = {}
                for hz in (60, 144):
                    ctx = browser.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
                    ctx.add_init_script(INIT)
                    page = ctx.new_page()
                    errors = []
                    page.on("pageerror", lambda e: errors.append(str(e)))
                    results[hz] = run(page, url, hz, seconds)
                    ctx.close()
                    if errors:
                        print(f"{name}  ERROR {errors[0][:200]}")
                a, b = results[60][0], results[144][0]
                diff = mad(a, b)
                pace60 = mad(a, results[60][2])
                pace144 = mad(b, results[144][2])
                ratio = pace144 / pace60 if pace60 > 0.05 else float('nan')
                ms = ""
                if timing:
                    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=2)
                    ctx.add_init_script(INIT)
                    page = ctx.new_page()
                    _, st, _ = run(page, url, 144, 7)  # stats are those of the last chunk of frames
                    ms = f"  ms={st['avg']:.1f}/{st['worst']:.1f} at 2560x1440"
                    ctx.close()
                print(f"{name}  pace144/60={ratio:.2f} ({pace60:.1f} vs {pace144:.1f})  diff={diff:.1f}  lum60={lum(a):.0f}  lum144={lum(b):.0f}{ms}", flush=True)
            except Exception as error:  # keep going with the other pieces
                print(f"{name}  FAILED {error!r}"[:300], flush=True)
        browser.close()
    httpd.shutdown()


if __name__ == "__main__":
    main()
