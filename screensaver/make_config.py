"""Builds the screensaver's settings file, screensaver.json, in the gallery source folder.

For every card on the index page it renders the piece headless for a few simulated seconds and
takes the median colour of the canvas border as the piece's ambient colour: what the displays
beside the widest one show while a piece with one main element plays. The layout of each piece
("main" or "all") is kept from the existing file; a piece not in it yet gets "all", and so does
one in LAYOUT_MAIN below only if it is listed there. Hold times are kept too.

Run (Playwright and Pillow in the user's Python):
  C:\\Python314\\python.exe C:\\Users\\akos.prucs\\claude\\screensaver\\make_config.py [gallery_dir] [--sheets out_dir]
gallery_dir defaults to C:\\Users\\akos.prucs\\coorp-project. --sheets also writes contact sheets of
all pieces, 20 to a sheet, labelled with their IDs, to help decide each piece's layout.
"""
import functools
import http.server
import io
import json
import re
import sys
import threading
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

DEFAULT_GALLERY = Path(r"C:\Users\akos.prucs\coorp-project")
SECONDS = 12  # simulated seconds before sampling; the fade-in takes 2.5

# Fake animation clock, so a piece runs its first seconds instantly.
INIT = r"""
(() => {
  let fake = 0, nextId = 1; const queue = new Map();
  window.requestAnimationFrame = cb => { const id = nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = id => { queue.delete(id); };
  performance.now = () => fake;
  window.__step = (frames, hz) => {
    for (let i = 0; i < frames; i++) {
      fake += 1000 / hz; const cbs = Array.from(queue.values()); queue.clear();
      for (const cb of cbs) cb(fake);
    }
  };
})();
"""


def serve(root):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def cards(gallery):
    html = (gallery / "index.html").read_text(encoding="utf-8")
    found, last = [], 0
    for match in re.finditer(r'<a class="card" href="pieces/([^"]+)\.html"(?: data-id="(\d+)")?', html):
        last = int(match.group(2)) if match.group(2) else last + 1
        found.append((last, match.group(1)))
    return found


def border_colour(image):
    w, h = image.size
    pixels = []
    for x in range(0, w, 4):
        pixels += [image.getpixel((x, 1)), image.getpixel((x, h - 2))]
    for y in range(0, h, 4):
        pixels += [image.getpixel((1, y)), image.getpixel((w - 2, y))]
    channel = lambda i: sorted(p[i] for p in pixels)[len(pixels) // 2]
    return "#%02x%02x%02x" % (channel(0), channel(1), channel(2))


def main():
    args = sys.argv[1:]
    sheets = None
    if "--sheets" in args:
        i = args.index("--sheets")
        sheets = Path(args[i + 1])
        del args[i:i + 2]
    gallery = Path(args[0]) if args else DEFAULT_GALLERY
    config_path = gallery / "screensaver.json"
    old = json.loads(config_path.read_text(encoding="utf-8")) if config_path.exists() else {}
    old_pieces = old.get("pieces", {})

    httpd = serve(gallery)
    base = f"http://127.0.0.1:{httpd.server_address[1]}/pieces/"
    pieces, thumbs = {}, []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 640, "height": 360})
        context.add_init_script(INIT)
        page = context.new_page()
        for piece_id, name in cards(gallery):
            page.goto(base + name + ".html?preview")
            page.wait_for_load_state("load")
            page.evaluate("n => window.__step(n, 30)", SECONDS * 30)
            data = page.evaluate("() => document.querySelector('canvas').toDataURL('image/png')")
            image = Image.open(io.BytesIO(__import__("base64").b64decode(data.split(",")[1]))).convert("RGB")
            entry = dict(old_pieces.get(name, {}))
            entry["id"] = piece_id
            entry.setdefault("layout", "all")
            entry["ambient"] = border_colour(image)
            pieces[name] = entry
            thumbs.append((piece_id, name, image.resize((320, 180))))
            print(piece_id, name, entry["layout"], entry["ambient"], flush=True)
        browser.close()
    httpd.shutdown()

    config = {
        "holdSeconds": old.get("holdSeconds", 300),
        "mainDisplay": old.get("mainDisplay", ""),
        "shuffle": old.get("shuffle", True),
        "pieces": dict(sorted(pieces.items(), key=lambda item: item[1]["id"])),
    }
    config_path.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {config_path}: {len(pieces)} pieces")

    if sheets:
        sheets.mkdir(parents=True, exist_ok=True)
        for start in range(0, len(thumbs), 20):
            sheet = Image.new("RGB", (5 * 330, 4 * 200), (255, 0, 255))
            draw = ImageDraw.Draw(sheet)
            for k, (piece_id, name, thumb) in enumerate(thumbs[start:start + 20]):
                x, y = (k % 5) * 330, (k // 5) * 200
                sheet.paste(thumb, (x, y))
                draw.rectangle((x, y, x + 46, y + 18), fill=(255, 255, 0))
                draw.text((x + 4, y + 3), f"#{piece_id}", fill=(0, 0, 0))
            sheet.save(sheets / f"sheet{start // 20 + 1}.png")


if __name__ == "__main__":
    main()
