#!/usr/bin/env python3
"""Behavioral and performance regression suite for Generative Gallery.

Run directly:
    python tests/test_gallery_perf.py

Or with pytest / unittest:
    python -m unittest tests/test_gallery_perf.py
"""

from __future__ import annotations

import functools
import http.server
import re
import threading
import unittest
from collections import Counter
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Browser, BrowserContext, Page, sync_playwright

REPO_DIR = Path(__file__).resolve().parent.parent
GALLERY_DIR = REPO_DIR / "gallery"
INDEX_HTML = GALLERY_DIR / "index.html"
CLAUDE_MD = GALLERY_DIR / "CLAUDE.md"

# Must stay verbatim with sync.py's CARD_PATTERN.
CARD_PATTERN = re.compile(
    r'<li data-patterns="([^"]*)">\s*<a class="card" href="pieces/([^"]+)\.html"'
)

EXPECTED_CARD_COUNT = 181
MAX_BOUNDED_IFRAMES = 20


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        pass

    def do_GET(self) -> None:
        try:
            super().do_GET()
        except OSError:
            pass


class LocalGalleryServer:
    def __init__(self, directory: Path) -> None:
        self.directory = str(directory)
        self._server: http.server.ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self.base_url: str = ""

    def start(self) -> str:
        class CustomHTTPServer(http.server.ThreadingHTTPServer):
            request_queue_size = 256

        handler_cls = functools.partial(QuietHandler, directory=self.directory)
        self._server = CustomHTTPServer(("127.0.0.1", 0), handler_cls)
        self._server.daemon_threads = True
        port = self._server.server_address[1]
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        self.base_url = f"http://127.0.0.1:{port}"
        return self.base_url

    def stop(self) -> None:
        if self._server:
            self._server.shutdown()
            self._server.server_close()


def piece_html_requests(urls: list[str]) -> list[str]:
    result = []
    for u in urls:
        parsed = urlparse(u)
        if "/pieces/" in parsed.path and parsed.path.endswith(".html"):
            result.append(parsed.path + (f"?{parsed.query}" if parsed.query else ""))
    return result


class GalleryPerformanceTests(unittest.TestCase):
    server: LocalGalleryServer
    base_url: str
    pw: Any
    browser: Browser

    @classmethod
    def setUpClass(cls) -> None:
        cls.server = LocalGalleryServer(GALLERY_DIR)
        cls.base_url = cls.server.start()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.browser.close()
        cls.pw.stop()
        cls.server.stop()

    def open_page(
        self, dpr: int = 2, viewport: dict[str, int] | None = None
    ) -> tuple[BrowserContext, Page, list[str], list[str]]:
        context = self.browser.new_context(
            viewport=viewport or {"width": 1280, "height": 800},
            device_scale_factor=dpr,
        )
        context.route(
            lambda url: "fonts.googleapis.com" in url or "fonts.gstatic.com" in url,
            lambda route: route.fulfill(status=200, content_type="text/css", body=""),
        )
        page = context.new_page()
        page.set_default_timeout(10000)
        requests: list[str] = []
        errors: list[str] = []
        page.on("request", lambda req: requests.append(req.url))
        page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
        page.on(
            "console",
            lambda msg: errors.append(f"console.error: {msg.text}")
            if msg.type == "error"
            else None,
        )
        return context, page, requests, errors

    def wait_for_loaded_card_frames(self, page: Page, min_count: int = 1) -> None:
        page.wait_for_function(
            """(minCount) => {
              const frames = Array.from(document.querySelectorAll('iframe.card-preview.is-loaded'));
              if (frames.length < minCount) return false;
              return frames.every(f => {
                try {
                  const c = f.contentDocument && f.contentDocument.querySelector('canvas.piece-canvas');
                  return !!(c && c.width > 0 && c.height > 0);
                } catch (_) {
                  return false;
                }
              });
            }""",
            arg=min_count,
            timeout=10000,
        )

    def test_01_static_markup_and_sync_card_pattern(self) -> None:
        html_text = INDEX_HTML.read_text(encoding="utf-8")
        markup_without_scripts = re.sub(
            r"<script\b[^>]*>.*?</script>", "", html_text, flags=re.DOTALL | re.IGNORECASE
        )
        self.assertNotIn(
            "<iframe",
            markup_without_scripts.lower(),
            "gallery/index.html markup must not contain static <iframe> elements",
        )
        matches = CARD_PATTERN.findall(html_text)
        self.assertEqual(
            len(matches),
            EXPECTED_CARD_COUNT,
            f"sync.py CARD_PATTERN must match all {EXPECTED_CARD_COUNT} cards",
        )

    def test_02_initial_load_bounded_iframes_and_show_ids(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            html_reqs = piece_html_requests(requests)
            counts = Counter(html_reqs)
            duplicates = {k: v for k, v in counts.items() if v > 1}
            self.assertEqual(duplicates, {}, f"Unexpected duplicate HTML loads: {duplicates}")
            self.assertLessEqual(
                len(html_reqs),
                MAX_BOUNDED_IFRAMES,
                f"Initial load fetched too many piece HTMLs: {len(html_reqs)}",
            )

            info = page.evaluate(
                """() => {
                  const frames = Array.from(document.querySelectorAll('iframe.card-preview'));
                  const thumbs = frames.map(f => {
                    const doc = f.contentDocument;
                    const c = doc && doc.querySelector('canvas.piece-canvas');
                    const rect = c ? c.getBoundingClientRect() : { width: 0, height: 0 };
                    return {
                      src: f.getAttribute('src') || '',
                      hasPreviewClass: doc ? doc.documentElement.classList.contains('is-preview') : false,
                      hasThumbClass: doc ? doc.documentElement.classList.contains('is-thumb') : false,
                      canvasW: c ? c.width : 0,
                      canvasH: c ? c.height : 0,
                      cssW: Math.round(rect.width),
                      cssH: Math.round(rect.height),
                    };
                  });
                  const totalCards = document.querySelectorAll('.grid > li').length;
                  return { totalCards, mountedCount: frames.length, thumbs };
                }"""
            )
            self.assertEqual(info["totalCards"], EXPECTED_CARD_COUNT)
            self.assertGreaterEqual(info["mountedCount"], 1)
            self.assertLessEqual(info["mountedCount"], MAX_BOUNDED_IFRAMES)
            for t in info["thumbs"]:
                self.assertIn("preview", t["src"])
                self.assertIn("thumb", t["src"])
                self.assertTrue(t["hasPreviewClass"])
                self.assertTrue(t["hasThumbClass"])
                # Card thumbnails cap DPR at 1 even when viewport device_scale_factor=2.
                self.assertAlmostEqual(t["canvasW"], t["cssW"], delta=1)
                self.assertAlmostEqual(t["canvasH"], t["cssH"], delta=1)

            # Toggle Show IDs and verify #1..#181 exist and become visible.
            page.locator(".show-ids-switch").click()
            ids = page.evaluate(
                """() => {
                  const main = document.querySelector('main');
                  const badges = Array.from(document.querySelectorAll('.card-id')).map(el => el.textContent);
                  const firstDisplay = getComputedStyle(document.querySelector('.card-id')).display;
                  return { hasClass: main.classList.contains('show-ids'), badges, firstDisplay };
                }"""
            )
            self.assertTrue(ids["hasClass"])
            self.assertEqual(ids["firstDisplay"], "inline")
            self.assertEqual(len(ids["badges"]), EXPECTED_CARD_COUNT)
            self.assertIn("#1", ids["badges"])
            self.assertIn(f"#{EXPECTED_CARD_COUNT}", ids["badges"])
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_03_scroll_evicts_offscreen_and_mounts_visible_canvases(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            initial_hrefs = page.evaluate(
                """() => Array.from(document.querySelectorAll('iframe.card-preview')).map(
                  f => f.closest('.card').getAttribute('href')
                )"""
            )
            self.assertGreaterEqual(len(initial_hrefs), 1)

            page.evaluate("() => window.scrollTo(0, 3000)")
            page.wait_for_function("() => window.scrollY >= 2500", timeout=5000)
            # Wait until top cards have been evicted and new cards around y=3000 have loaded.
            page.wait_for_function(
                """(topHrefs) => {
                  const frames = Array.from(document.querySelectorAll('iframe.card-preview.is-loaded'));
                  if (frames.length === 0) return false;
                  const currentHrefs = frames.map(f => f.closest('.card').getAttribute('href'));
                  const topEvicted = topHrefs.every(h => !currentHrefs.includes(h));
                  const canvasesReady = frames.every(f => {
                    try {
                      const c = f.contentDocument && f.contentDocument.querySelector('canvas.piece-canvas');
                      return !!(c && c.width > 0 && c.height > 0);
                    } catch (_) {
                      return false;
                    }
                  });
                  return topEvicted && canvasesReady;
                }""",
                arg=initial_hrefs,
                timeout=10000,
            )

            after_scroll = page.evaluate(
                """() => {
                  const frames = Array.from(document.querySelectorAll('iframe.card-preview'));
                  return {
                    scrollY: Math.round(window.scrollY),
                    mountedCount: frames.length,
                  };
                }"""
            )
            self.assertGreaterEqual(after_scroll["scrollY"], 2500)
            self.assertGreaterEqual(after_scroll["mountedCount"], 1)
            self.assertLessEqual(after_scroll["mountedCount"], MAX_BOUNDED_IFRAMES)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_04_show_all_toggle_and_toggle_back_no_reload_storm(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            before_toggle = len(requests)
            page.locator(".show-all-switch").click()
            self.wait_for_loaded_card_frames(page, min_count=4)

            delta_on = piece_html_requests(requests[before_toggle:])
            self.assertLessEqual(
                len(delta_on),
                MAX_BOUNDED_IFRAMES,
                f"Show all ON triggered reload storm: {len(delta_on)} piece HTMLs",
            )
            self.assertEqual(len(delta_on), len(set(delta_on)), "Duplicate reloads on Show all ON")

            state_on = page.evaluate(
                """() => {
                  const firstId = document.querySelector('.all-pieces .grid > li .card-id');
                  const navHidden = document.querySelector('.category-nav').hidden;
                  const mounted = document.querySelectorAll('iframe.card-preview').length;
                  return {
                    firstId: firstId ? firstId.textContent : '',
                    navHidden,
                    mounted,
                  };
                }"""
            )
            self.assertEqual(state_on["firstId"], f"#{EXPECTED_CARD_COUNT}")
            self.assertTrue(state_on["navHidden"])
            self.assertGreaterEqual(state_on["mounted"], 1)
            self.assertLessEqual(state_on["mounted"], MAX_BOUNDED_IFRAMES)

            # Toggle Show all back OFF.
            before_off = len(requests)
            page.locator(".show-all-switch").click()
            self.wait_for_loaded_card_frames(page, min_count=4)

            delta_off = piece_html_requests(requests[before_off:])
            self.assertLessEqual(
                len(delta_off),
                MAX_BOUNDED_IFRAMES,
                f"Show all OFF triggered reload storm: {len(delta_off)} piece HTMLs",
            )
            state_off = page.evaluate(
                """() => ({
                  navHidden: document.querySelector('.category-nav').hidden,
                  allHidden: document.querySelector('.all-pieces').hidden,
                  mounted: document.querySelectorAll('iframe.card-preview').length,
                })"""
            )
            self.assertFalse(state_off["navHidden"])
            self.assertTrue(state_off["allHidden"])
            self.assertGreaterEqual(state_off["mounted"], 1)
            self.assertLessEqual(state_off["mounted"], MAX_BOUNDED_IFRAMES)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_05_search_filter_text_id_chip_empty_and_clear(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            def assert_no_hidden_iframes() -> dict[str, Any]:
                data = page.evaluate(
                    """() => {
                      let hiddenWithFrame = 0;
                      let shownCards = 0;
                      for (const li of document.querySelectorAll('.grid > li')) {
                        const hasFrame = li.querySelector('iframe.card-preview') !== null;
                        if (li.hidden) {
                          if (hasFrame) hiddenWithFrame++;
                        } else {
                          shownCards++;
                        }
                      }
                      return {
                        hiddenWithFrame,
                        shownCards,
                        mounted: document.querySelectorAll('iframe.card-preview').length,
                        status: document.querySelector('.search-count').textContent,
                      };
                    }"""
                )
                self.assertEqual(
                    data["hiddenWithFrame"],
                    0,
                    f"Hidden cards still had mounted iframes: {data}",
                )
                self.assertLessEqual(data["mounted"], MAX_BOUNDED_IFRAMES)
                return data

            # 1) Text search: "ink"
            search_input = page.locator(".search-input")
            search_input.fill("ink")
            self.wait_for_loaded_card_frames(page, min_count=1)
            ink_data = assert_no_hidden_iframes()
            self.assertGreater(ink_data["shownCards"], 0)
            self.assertLess(ink_data["shownCards"], EXPECTED_CARD_COUNT)
            self.assertIn(f"of {EXPECTED_CARD_COUNT} pieces", ink_data["status"])

            # 2) Piece ID search: "#24" (matches #24 itself + its 4 variations mentioning #24)
            search_input.fill("#24")
            self.wait_for_loaded_card_frames(page, min_count=1)
            id_data = assert_no_hidden_iframes()
            self.assertGreaterEqual(id_data["shownCards"], 1)
            self.assertEqual(id_data["shownCards"], 5)
            self.assertGreaterEqual(id_data["mounted"], 1)
            shown_titles = page.evaluate(
                """() => Array.from(document.querySelectorAll('.grid > li'))
                  .filter(el => !el.hidden)
                  .map(el => el.querySelector('.card-title').textContent)"""
            )
            self.assertTrue(
                any("A Plume of Colour in Still Water" in t for t in shown_titles),
                f"Expected #24 among shown titles: {shown_titles}",
            )

            # 3) Negative / empty state search: "zzzz-no-match"
            search_input.fill("zzzz-no-match")
            page.wait_for_function(
                "() => document.querySelectorAll('iframe.card-preview').length === 0",
                timeout=5000,
            )
            empty_data = assert_no_hidden_iframes()
            self.assertEqual(empty_data["shownCards"], 0)
            self.assertEqual(empty_data["mounted"], 0)
            self.assertEqual(empty_data["status"], f"0 of {EXPECTED_CARD_COUNT} pieces")

            # 4) Clear search and test pattern chip + grain-overlay omission on a card with grain
            page.locator(".search-clear").click()
            self.wait_for_loaded_card_frames(page, min_count=4)
            cleared_data = assert_no_hidden_iframes()
            self.assertEqual(cleared_data["shownCards"], EXPECTED_CARD_COUNT)
            self.assertEqual(cleared_data["status"], f"{EXPECTED_CARD_COUNT} pieces")

            # Pattern chip filter (hilbert curve — includes candle piece with .grain-overlay)
            page.locator(".search-toggle").click()
            page.locator(".pattern-chip", has_text="hilbert curve").click()
            self.wait_for_loaded_card_frames(page, min_count=1)
            chip_data = assert_no_hidden_iframes()
            self.assertGreater(chip_data["shownCards"], 0)
            self.assertLess(chip_data["shownCards"], EXPECTED_CARD_COUNT)

            # Verify .grain-overlay is hidden inside card thumbnail iframe.
            grain_hidden = page.evaluate(
                """() => {
                  for (const f of document.querySelectorAll('iframe.card-preview.is-loaded')) {
                    const doc = f.contentDocument;
                    const g = doc && doc.querySelector('.grain-overlay');
                    if (g) {
                      return {
                        found: true,
                        display: doc.defaultView.getComputedStyle(g).display,
                        isThumb: doc.documentElement.classList.contains('is-thumb'),
                      };
                    }
                  }
                  return { found: false };
                }"""
            )
            self.assertTrue(grain_hidden["found"], "Expected a hilbert-curve card with .grain-overlay")
            self.assertTrue(grain_hidden["isThumb"])
            self.assertEqual(grain_hidden["display"], "none")

            # Clear chip filter and confirm full gallery restores cleanly.
            page.locator(".search-clear").click()
            self.wait_for_loaded_card_frames(page, min_count=4)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_06_category_anchor_navigation(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            page.locator('.category-link[href="#waves-and-fields"]').click()
            page.wait_for_function(
                """() => {
                  const sec = document.querySelector('#waves-and-fields');
                  if (!sec) return false;
                  const top = sec.getBoundingClientRect().top;
                  const frames = sec.querySelectorAll('iframe.card-preview.is-loaded');
                  return top < window.innerHeight && frames.length >= 1;
                }""",
                timeout=10000,
            )
            mounted = page.evaluate("() => document.querySelectorAll('iframe.card-preview').length")
            self.assertLessEqual(mounted, MAX_BOUNDED_IFRAMES)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_07_exhibition_mode_zero_card_leaks_and_full_quality(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            page.goto(f"{self.base_url}/index.html?exhibition", wait_until="domcontentloaded")
            page.wait_for_function(
                """() => {
                  const f = document.querySelector('iframe.exhibition-frame.is-visible');
                  if (!f || !f.contentDocument) return false;
                  const c = f.contentDocument.querySelector('canvas.piece-canvas');
                  return !!(c && c.width > 0 && c.height > 0);
                }""",
                timeout=10000,
            )

            html_reqs = piece_html_requests(requests)
            self.assertLessEqual(
                len(html_reqs),
                2,
                f"Exhibition mode leaked card requests: {html_reqs}",
            )
            self.assertEqual(len(html_reqs), 1)

            exh = page.evaluate(
                """() => {
                  const frames = document.querySelectorAll('iframe');
                  const f = document.querySelector('iframe.exhibition-frame');
                  const doc = f.contentDocument;
                  const c = doc.querySelector('canvas.piece-canvas');
                  const rect = c.getBoundingClientRect();
                  return {
                    totalIframes: frames.length,
                    hasPreview: doc.documentElement.classList.contains('is-preview'),
                    hasThumb: doc.documentElement.classList.contains('is-thumb'),
                    canvasW: c.width,
                    canvasH: c.height,
                    cssW: Math.round(rect.width),
                    cssH: Math.round(rect.height),
                    hasChrome: doc.querySelector('.piece-chrome') !== null,
                  };
                }"""
            )
            self.assertEqual(exh["totalIframes"], 1)
            self.assertTrue(exh["hasPreview"])
            self.assertFalse(exh["hasThumb"], "Exhibition frame must NOT have is-thumb")
            self.assertFalse(exh["hasChrome"])
            # Full DPR=2 preserved on exhibition canvas.
            self.assertAlmostEqual(exh["canvasW"], exh["cssW"] * 2, delta=2)
            self.assertAlmostEqual(exh["canvasH"], exh["cssH"] * 2, delta=2)

            # Also verify an exhibition-style ?preview piece with .grain-overlay keeps it intact.
            page.goto(
                f"{self.base_url}/pieces/a-candle-walks-the-hilbert-aisles-of-the-nave.html?preview",
                wait_until="domcontentloaded",
            )
            page.wait_for_function(
                """() => {
                  const c = document.querySelector('canvas.piece-canvas');
                  return !!(c && c.width > 0 && c.height > 0);
                }""",
                timeout=10000,
            )
            grain_exh = page.evaluate(
                """() => {
                  const g = document.querySelector('.grain-overlay');
                  const c = document.querySelector('canvas.piece-canvas');
                  return {
                    hasPreview: document.documentElement.classList.contains('is-preview'),
                    hasThumb: document.documentElement.classList.contains('is-thumb'),
                    grainDisplay: g ? getComputedStyle(g).display : 'missing',
                    canvasW: c.width,
                    cssW: Math.round(c.getBoundingClientRect().width),
                  };
                }"""
            )
            self.assertTrue(grain_exh["hasPreview"])
            self.assertFalse(grain_exh["hasThumb"])
            self.assertNotEqual(grain_exh["grainDisplay"], "none")
            self.assertAlmostEqual(grain_exh["canvasW"], grain_exh["cssW"] * 2, delta=2)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_08_standalone_piece_pages_full_dpr_and_chrome(self) -> None:
        pieces = [
            ("pieces/dark-ink-synapses.html", False),
            ("pieces/a-plume-of-colour-in-still-water.html", False),
            ("pieces/a-candle-walks-the-hilbert-aisles-of-the-nave.html", True),
        ]
        for rel_path, expect_grain in pieces:
            with self.subTest(piece=rel_path):
                context, page, _, errors = self.open_page(dpr=2)
                try:
                    page.goto(f"{self.base_url}/{rel_path}", wait_until="load")
                    page.wait_for_function(
                        """() => {
                          const c = document.querySelector('canvas.piece-canvas');
                          const chrome = document.querySelector('.piece-chrome');
                          return !!(c && c.width > 0 && c.height > 0 && chrome);
                        }""",
                        timeout=10000,
                    )
                    info = page.evaluate(
                        """() => {
                          const c = document.querySelector('canvas.piece-canvas');
                          const rect = c.getBoundingClientRect();
                          const g = document.querySelector('.grain-overlay');
                          return {
                            hasPreview: document.documentElement.classList.contains('is-preview'),
                            hasThumb: document.documentElement.classList.contains('is-thumb'),
                            chromeText: document.querySelector('.piece-chrome').textContent,
                            canvasW: c.width,
                            canvasH: c.height,
                            cssW: Math.round(rect.width),
                            cssH: Math.round(rect.height),
                            grainDisplay: g ? getComputedStyle(g).display : null,
                          };
                        }"""
                    )
                    self.assertFalse(info["hasPreview"])
                    self.assertFalse(info["hasThumb"])
                    self.assertIn("seed ", info["chromeText"])
                    self.assertAlmostEqual(info["canvasW"], info["cssW"] * 2, delta=2)
                    self.assertAlmostEqual(info["canvasH"], info["cssH"] * 2, delta=2)
                    if expect_grain:
                        self.assertIsNotNone(info["grainDisplay"])
                        self.assertNotEqual(info["grainDisplay"], "none")
                    self.assertEqual(errors, [])
                finally:
                    context.close()

    def test_09_legacy_static_iframe_fallback_adopted_cleanly(self) -> None:
        context, page, requests, errors = self.open_page(dpr=2)
        try:
            # Simulate a card appended per gallery/CLAUDE.md with a static <iframe class="card-preview">.
            legacy_html = INDEX_HTML.read_text(encoding="utf-8").replace(
                '<div class="card-art art-flow-field"></div>',
                '<div class="card-art art-flow-field">'
                '<iframe class="card-preview" src="pieces/flow-field.html?preview" '
                'title="" tabindex="-1" aria-hidden="true" loading="lazy"></iframe>'
                "</div>",
                1,
            )
            self.assertIn('<iframe class="card-preview"', legacy_html)

            context.route(
                f"{self.base_url}/index.html",
                lambda route: route.fulfill(
                    status=200, content_type="text/html; charset=utf-8", body=legacy_html
                ),
            )
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            # Verify Flow Field has at most 1 iframe, normalized to ?preview&thumb.
            # Filter directly to Flow Field so it is guaranteed in the viewport.
            page.locator(".search-input").fill("Flow Field")
            self.wait_for_loaded_card_frames(page, min_count=1)
            adopted = page.evaluate(
                """() => {
                  const card = document.querySelector('a.card[href="pieces/flow-field.html"]');
                  const frames = card ? card.querySelectorAll('iframe.card-preview') : [];
                  const f = frames[0];
                  return {
                    count: frames.length,
                    src: f ? f.getAttribute('src') : '',
                    isThumb: f && f.contentDocument
                      ? f.contentDocument.documentElement.classList.contains('is-thumb')
                      : false,
                  };
                }"""
            )
            self.assertEqual(adopted["count"], 1, "Legacy iframe must not duplicate")
            self.assertIn("preview", adopted["src"])
            self.assertIn("thumb", adopted["src"])
            self.assertTrue(adopted["isThumb"])

            # Filtering out Flow Field must unmount its adopted iframe cleanly.
            page.locator(".search-input").fill("zzzz-no-match")
            page.wait_for_function(
                "() => document.querySelectorAll('iframe.card-preview').length === 0",
                timeout=5000,
            )
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_10_tall_viewport_filter_mounts_previously_cap_excluded_card(self) -> None:
        context, page, _, errors = self.open_page(
            dpr=2, viewport={"width": 1280, "height": 3000}
        )
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            # Wait until the bounded active-preview cap (20) is saturated and loaded.
            page.wait_for_function(
                """(cap) => {
                  const frames = Array.from(document.querySelectorAll('iframe.card-preview.is-loaded'));
                  return frames.length === cap;
                }""",
                arg=MAX_BOUNDED_IFRAMES,
                timeout=15000,
            )

            cap_state = page.evaluate(
                """() => {
                  const mounted = document.querySelectorAll('iframe.card-preview').length;
                  const intersectingUnmounted = [];
                  for (const li of document.querySelectorAll('.grid > li')) {
                    if (li.hidden) continue;
                    const rect = li.getBoundingClientRect();
                    if (rect.height === 0) continue;
                    if (rect.bottom > 0 && rect.top < window.innerHeight) {
                      if (!li.querySelector('iframe.card-preview')) {
                        const link = li.querySelector('a.card');
                        const titleEl = li.querySelector('.card-title').cloneNode(true);
                        titleEl.querySelectorAll('.card-id').forEach(el => el.remove());
                        intersectingUnmounted.push({
                          href: link.getAttribute('href'),
                          title: titleEl.textContent.trim(),
                        });
                      }
                    }
                  }
                  return { mounted, intersectingUnmounted };
                }"""
            )
            self.assertEqual(cap_state["mounted"], MAX_BOUNDED_IFRAMES)
            self.assertGreaterEqual(
                len(cap_state["intersectingUnmounted"]),
                1,
                "Expected at least one intersecting cap-excluded card on 1280x3000 viewport",
            )

            # Filter directly to a previously cap-excluded intersecting card;
            # freeing pool slots in apply() must immediately reconcile and mount it.
            target = cap_state["intersectingUnmounted"][0]
            page.locator(".search-input").fill(target["title"])
            page.wait_for_function(
                """(href) => {
                  const card = document.querySelector('a.card[href="' + href + '"]');
                  if (!card) return false;
                  const f = card.querySelector('iframe.card-preview.is-loaded');
                  if (!f || !f.contentDocument) return false;
                  const c = f.contentDocument.querySelector('canvas.piece-canvas');
                  return !!(c && c.width > 0 && c.height > 0);
                }""",
                arg=target["href"],
                timeout=10000,
            )

            after_filter = page.evaluate(
                """(href) => {
                  const card = document.querySelector('a.card[href="' + href + '"]');
                  const f = card && card.querySelector('iframe.card-preview.is-loaded');
                  const c = f && f.contentDocument && f.contentDocument.querySelector('canvas.piece-canvas');
                  return {
                    mountedTotal: document.querySelectorAll('iframe.card-preview').length,
                    canvasW: c ? c.width : 0,
                    canvasH: c ? c.height : 0,
                  };
                }""",
                target["href"],
            )
            self.assertGreaterEqual(after_filter["mountedTotal"], 1)
            self.assertGreater(after_filter["canvasW"], 0)
            self.assertGreater(after_filter["canvasH"], 0)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_11_shared_zero_size_fade_out_recovery_single_setup(self) -> None:
        context, page, _, errors = self.open_page(
            dpr=2, viewport={"width": 800, "height": 600}
        )
        try:
            page.add_init_script(
                """(() => {
                  window.__ha1 = { rafTick: 0, currentTick: 0, setupCalls: [] };
                  const origRAF = window.requestAnimationFrame.bind(window);
                  window.requestAnimationFrame = function(cb) {
                    return origRAF(function(stamp) {
                      window.__ha1.rafTick += 1;
                      window.__ha1.currentTick = window.__ha1.rafTick;
                      try {
                        return cb(stamp);
                      } finally {
                        window.__ha1.currentTick = 0;
                      }
                    });
                  };
                  let realGallery;
                  Object.defineProperty(window, 'Gallery', {
                    configurable: true,
                    enumerable: true,
                    get() { return realGallery; },
                    set(val) {
                      realGallery = val;
                      if (val && typeof val.animate === 'function') {
                        const origAnimate = val.animate;
                        val.animate = function(options) {
                          const origSetup = options.setup;
                          const wrapped = Object.assign({}, options, {
                            setup: function(ctx, size) {
                              window.__ha1.setupCalls.push({
                                tick: window.__ha1.currentTick,
                                width: size.width,
                                height: size.height,
                              });
                              return origSetup.apply(this, arguments);
                            },
                          });
                          return origAnimate.call(this, wrapped);
                        };
                      }
                    },
                  });
                })();"""
            )

            page.goto(
                f"{self.base_url}/pieces/flow-field.html?run=0.1",
                wait_until="domcontentloaded",
            )
            # Wait until fade-in finishes and fade-out starts.
            page.wait_for_function(
                """() => {
                  const c = document.querySelector('.piece-canvas');
                  if (!c) return false;
                  const op = parseFloat(c.style.opacity);
                  if (!window.__seenFull && op >= 0.99) window.__seenFull = true;
                  return window.__seenFull && op < 0.95;
                }""",
                timeout=10000,
            )

            # Collapse canvas to 0x0 during phase === 'out'.
            page.evaluate(
                """() => {
                  const c = document.querySelector('.piece-canvas');
                  c.style.width = '0px';
                  c.style.height = '0px';
                }"""
            )
            # Wait until fade-out finishes (opacity hits 0 while canvas is 0x0).
            page.wait_for_function(
                "() => parseFloat(document.querySelector('.piece-canvas').style.opacity) === 0",
                timeout=10000,
            )
            setup_before_restore = page.evaluate("() => window.__ha1.setupCalls.length")

            # Restore canvas to 300x300 and wait for recovery setup().
            page.evaluate(
                """() => {
                  const c = document.querySelector('.piece-canvas');
                  c.style.width = '300px';
                  c.style.height = '300px';
                }"""
            )
            page.wait_for_function(
                "(prev) => window.__ha1.setupCalls.length > prev",
                arg=setup_before_restore,
                timeout=5000,
            )
            # Advance a couple of rAF ticks to ensure no second setup() fires.
            after = page.evaluate(
                """(prev) => new Promise(resolve => {
                  requestAnimationFrame(() => requestAnimationFrame(() => {
                    const c = document.querySelector('.piece-canvas');
                    const calls = window.__ha1.setupCalls.slice(prev);
                    const byTick = {};
                    for (const call of calls) {
                      byTick[call.tick] = (byTick[call.tick] || 0) + 1;
                    }
                    const maxPerTick = Object.values(byTick).reduce((a, b) => Math.max(a, b), 0);
                    resolve({
                      recoveryCount: calls.length,
                      maxPerTick,
                      opacity: parseFloat(c.style.opacity),
                      width: c.width,
                      height: c.height,
                    });
                  }));
                })""",
                setup_before_restore,
            )
            self.assertEqual(after["recoveryCount"], 1, f"Expected single recovery setup: {after}")
            self.assertEqual(after["maxPerTick"], 1)
            self.assertLess(after["opacity"], 0.5, "Recovery must fade in cleanly from 0")
            self.assertGreater(after["width"], 0)
            self.assertGreater(after["height"], 0)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_12_shared_thumb_zero_size_throttled_layout_probe(self) -> None:
        context, page, _, errors = self.open_page(
            dpr=2, viewport={"width": 400, "height": 300}
        )
        try:
            # Sub-case A: 0x0 from initial load on ?preview&thumb.
            page.add_init_script(
                """(() => {
                  const obs = new MutationObserver(() => {
                    if (document.head) {
                      const style = document.createElement('style');
                      style.textContent = '.piece-canvas { width: 0px !important; height: 0px !important; }';
                      document.head.appendChild(style);
                      obs.disconnect();
                    }
                  });
                  obs.observe(document, { childList: true, subtree: true });
                })();"""
            )
            page.goto(
                f"{self.base_url}/pieces/flow-field.html?preview&thumb",
                wait_until="domcontentloaded",
            )
            page.wait_for_selector(".piece-canvas", state="attached")

            probe_js = """() => new Promise(resolve => {
              const canvas = document.querySelector('.piece-canvas');
              const orig = canvas.getBoundingClientRect.bind(canvas);
              let calls = 0;
              canvas.getBoundingClientRect = function() {
                calls += 1;
                return orig();
              };
              setTimeout(() => {
                canvas.getBoundingClientRect = orig;
                resolve({
                  isThumb: document.documentElement.classList.contains('is-thumb'),
                  calls,
                });
              }, 500);
            })"""

            res_a = page.evaluate(probe_js)
            self.assertTrue(res_a["isThumb"])
            self.assertLessEqual(
                res_a["calls"],
                16,
                f"Expected throttled getBoundingClientRect calls on 0x0 thumb, got {res_a['calls']}",
            )

            # Sub-case B: non-zero load, then resized to 0x0.
            page2 = context.new_page()
            page2.goto(
                f"{self.base_url}/pieces/flow-field.html?preview&thumb",
                wait_until="domcontentloaded",
            )
            page2.wait_for_function(
                "() => { const c = document.querySelector('.piece-canvas'); return !!(c && c.width > 0); }",
                timeout=5000,
            )
            page2.evaluate(
                """() => {
                  const c = document.querySelector('.piece-canvas');
                  c.style.setProperty('width', '0px', 'important');
                  c.style.setProperty('height', '0px', 'important');
                  window.dispatchEvent(new Event('resize'));
                }"""
            )
            res_b = page2.evaluate(probe_js)
            self.assertTrue(res_b["isThumb"])
            self.assertLessEqual(
                res_b["calls"],
                16,
                f"Expected throttled getBoundingClientRect calls after 0x0 resize, got {res_b['calls']}",
            )
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_13_tall_viewport_scroll_reprioritizes_visible_over_margin(self) -> None:
        context, page, _, errors = self.open_page(
            dpr=2, viewport={"width": 1280, "height": 2000}
        )
        try:
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            page.locator(".show-all-switch").click()
            page.evaluate("() => window.scrollTo(0, 670)")
            page.wait_for_function(
                "() => document.querySelectorAll('iframe.card-preview').length === 20",
                timeout=10000,
            )

            # Scroll down 260px (670 -> 930) where top mounted row enters offscreen top margin
            # while bottom cards move visibly onscreen even without an IO flip.
            page.evaluate("() => window.scrollBy(0, 260)")
            page.wait_for_function(
                """() => {
                  const vh = window.innerHeight;
                  const centerY = vh / 2;
                  const cards = Array.from(document.querySelectorAll('.all-pieces .grid > li'))
                    .filter(li => !li.hidden)
                    .map(li => {
                      const r = li.getBoundingClientRect();
                      const mid = (r.top + r.bottom) / 2;
                      return {
                        hasFrame: !!li.querySelector('iframe.card-preview'),
                        outsideTop: r.bottom <= 0,
                        onscreen: r.bottom > 0 && r.top < vh,
                        dist: Math.abs(mid - centerY),
                      };
                    });
                  const mounted = cards.filter(c => c.hasFrame);
                  if (mounted.length !== 20) return false;
                  const mountedOutsideTop = mounted.filter(c => c.outsideTop).length;
                  const maxMountedDist = Math.max(...mounted.map(c => c.dist));
                  const closerUnmounted = cards.filter(c => c.onscreen && !c.hasFrame && c.dist < maxMountedDist).length;
                  return mountedOutsideTop === 0 && closerUnmounted === 0;
                }""",
                timeout=10000,
            )
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_14_no_intersection_observer_fallback_mounts_bounded_previews(self) -> None:
        context, page, _, errors = self.open_page(dpr=2)
        try:
            page.add_init_script("delete window.IntersectionObserver;")
            page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded")
            self.wait_for_loaded_card_frames(page, min_count=4)

            initial = page.evaluate(
                """() => ({
                  typeofIO: typeof window.IntersectionObserver,
                  mounted: document.querySelectorAll('iframe.card-preview').length,
                  hrefs: Array.from(document.querySelectorAll('iframe.card-preview')).map(
                    f => f.closest('.card').getAttribute('href')
                  ),
                })"""
            )
            self.assertEqual(initial["typeofIO"], "undefined")
            self.assertGreaterEqual(initial["mounted"], 1)
            self.assertLessEqual(initial["mounted"], MAX_BOUNDED_IFRAMES)

            # Scrolling without IntersectionObserver must still evict top cards and mount visible ones.
            page.evaluate("() => window.scrollTo(0, 3000)")
            page.wait_for_function(
                """(topHrefs) => {
                  const frames = Array.from(document.querySelectorAll('iframe.card-preview.is-loaded'));
                  if (frames.length === 0) return false;
                  const current = frames.map(f => f.closest('.card').getAttribute('href'));
                  return topHrefs.every(h => !current.includes(h));
                }""",
                arg=initial["hrefs"],
                timeout=10000,
            )
            mounted_after = page.evaluate(
                "() => document.querySelectorAll('iframe.card-preview').length"
            )
            self.assertGreaterEqual(mounted_after, 1)
            self.assertLessEqual(mounted_after, MAX_BOUNDED_IFRAMES)
            self.assertEqual(errors, [])
        finally:
            context.close()

    def test_15_claude_md_card_template_matches_static_markup_invariant(self) -> None:
        claude_text = CLAUDE_MD.read_text(encoding="utf-8")
        match = re.search(r"```html\s*\n(.*?)\n```", claude_text, flags=re.DOTALL)
        self.assertIsNotNone(match, "Expected ```html card template block in gallery/CLAUDE.md")
        snippet = match.group(1)
        self.assertNotIn(
            "<iframe",
            snippet.lower(),
            "gallery/CLAUDE.md card template must not include a static <iframe>",
        )
        self.assertEqual(
            len(CARD_PATTERN.findall(snippet)),
            1,
            "gallery/CLAUDE.md card template must match sync.py's CARD_PATTERN",
        )

    def test_16_plume_piece_is_vivid_not_grey_haze(self) -> None:
        # A faint veil painted over an 8-bit canvas stops fading short of the ground, so this piece
        # once turned into a grey haze with barely visible pastel points. Of the pixels that differ
        # from the ground, most were grey (low chroma); the fixed piece is mostly coloured ink.
        context, page, _, errors = self.open_page(dpr=1, viewport={"width": 800, "height": 600})
        try:
            page.goto(f"{self.base_url}/pieces/a-plume-of-colour-in-still-water.html", wait_until="load")
            page.wait_for_timeout(8000)
            stats = page.evaluate(
                """() => {
                  const c = document.querySelector('canvas.piece-canvas');
                  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                  let inked = 0, vivid = 0;
                  for (let i = 0; i < d.length; i += 4) {
                    const r = d[i], g = d[i + 1], b = d[i + 2];
                    const diff = Math.max(Math.abs(r - 245), Math.abs(g - 242), Math.abs(b - 236));
                    if (diff > 12) {
                      inked++;
                      if (Math.max(r, g, b) - Math.min(r, g, b) > 40) vivid++;
                    }
                  }
                  return { inked, vivid, total: d.length / 4, corner: [d[0], d[1], d[2]] };
                }"""
            )
            self.assertEqual(stats["corner"], [245, 242, 236], "the ground must stay exactly #f5f2ec")
            self.assertGreater(stats["inked"], stats["total"] * 0.05, "the figure must cover the canvas")
            self.assertGreater(
                stats["vivid"] / stats["inked"],
                0.35,
                f"most of the figure must be coloured ink, not grey haze: {stats}",
            )
            self.assertEqual(errors, [])
        finally:
            context.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
