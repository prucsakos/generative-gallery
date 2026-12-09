r"""Real frame intervals on the GPU: python realfps.py <root> <name>... -> median/p95/worst ms and fps."""
import functools, http.server, sys, threading
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
root, names = sys.argv[1], sys.argv[2:]
h = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Q, directory=root))
threading.Thread(target=h.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=2)
    pg = ctx.new_page()
    for n in names:
        pg.goto(f"http://127.0.0.1:{h.server_address[1]}/pieces/{n}.html?preview")
        pg.wait_for_timeout(4000)
        r = pg.evaluate("""() => new Promise(done => { const t = []; let last = 0;
          function f(s) { if (last) t.push(s - last); last = s; if (t.length < 300 && performance.now() - start < 5000) requestAnimationFrame(f); else done(t); }
          const start = performance.now(); requestAnimationFrame(f); })""")
        r.sort(); med = r[len(r)//2]; p95 = r[int(len(r)*0.95)]
        cw = pg.evaluate("() => document.querySelector('canvas').width")
        print(f"{n}  median={med:.1f}ms ({1000/med:.0f} fps)  p95={p95:.1f}  worst={r[-1]:.1f}  frames={len(r)}  canvas={cw}", flush=True)
    b.close()
h.shutdown()
