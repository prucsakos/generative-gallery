"""Three-pass generative art launcher driven via pyautogui and Claude Code.

Leaves claude.py untouched and uses the same interactive console + noisy typing
concept, running Claude Fable 5.2 at high effort (--model fable --effort high)
across three dedicated passes for every gallery piece:

  Pass 1 (Idea):
      One Fable 5.2 high call designs an original gallery concept and 8 close
      variations in threepass/idea.json.
  Pass 2 (8 Close Variations):
      One Fable 5.2 high call implements all 8 variations as
      threepass/var1.html .. threepass/var8.html and writes threepass/manifest.json.
  Visual Render (Headless Playwright):
      Renders all 8 variations in Chromium, records console/page errors and
      canvas motion/non-blank checks, and saves early/late screenshots plus an
      8-up labeled contact sheet (threepass/renders/sheet.png).
  Pass 3 (Select & Promote):
      One Fable 5.2 high call inspects the rendered screenshots, diagnostics,
      and code, selects the single most immersive variation of the 8, promotes
      only that winner into pieces/, index.html, and styles.css, deletes the 7
      non-winning variations, and writes threepass/selection.json.

After verifying the promoted piece with Playwright, the staging folder is
deleted completely and sync.py mirrors ~/coorp-project into gallery/, refreshes
metadata.json, commits, and pushes.

Run:
    C:\\Python314\\python.exe C:\\Users\\akos.prucs\\claude\\claude_three_pass.py
    C:\\Python314\\python.exe C:\\Users\\akos.prucs\\claude\\claude_three_pass.py --cycles 1

Stop it with Ctrl+C in the launching terminal, or move the mouse to a screen
corner (pyautogui fail-safe).
"""

from __future__ import annotations

import argparse
import ctypes
import functools
import html
import http.server
import json
import os
import random
import re
import shutil
import subprocess
import threading
import time
import uuid
from ctypes import wintypes
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import pyautogui
from playwright.sync_api import sync_playwright

from sync import (
    CARD_PATTERN,
    PROJECT_DIR,
    PROVENANCE_FILE,
    TRANSCRIPT_DIR,
    record_provenance,
    stamp_piece_metadata_html,
    sync,
)

# All 3 passes run Claude Fable 5.2 at high effort.
MODEL = "fable"
CANONICAL_MODEL_FALLBACK = "claude-fable-5-2"
EFFORT = "high"
WORKFLOW_NAME = "three-pass-visual-select"

STAGING_DIR_NAME = "threepass"
VARIATION_COUNT = 8
VARIATION_IDS = tuple(f"var{i}" for i in range(1, VARIATION_COUNT + 1))

STATE_FILE = Path(__file__).with_name("three_pass_state.json")

# All typed prompts use only letters, digits, spaces, commas, and periods so
# pyautogui never mistypes AltGr / layout-dependent characters on non-US keyboards.
SAFE_PROMPT_PATTERN = re.compile(r"[A-Za-z0-9 ,.]+")
SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
PATTERN_NAME_PATTERN = re.compile(r"^[a-z0-9]+(?: [a-z0-9]+)*$")
CARD_TITLE_PATTERN = re.compile(r'<h2 class="card-title">(.*?)</h2>', re.DOTALL)
HTML_SCRIPT_SRC_PATTERN = re.compile(r'<script[^>]+src="([^"]+)"', re.IGNORECASE)

INDEX_LOCK_REMINDER = (
    " Do not change the design, layout, search or scripts of index.html, "
    "as CLAUDE.md in this folder says."
)

WINDOW_OPEN_WAIT_SECONDS = 1.5
CLAUDE_START_WAIT_SECONDS = 15.0
FOCUS_SETTLE_SECONDS = 0.3
POLL_INTERVAL_SECONDS = 1.0
ARTIFACT_FLUSH_GRACE_SECONDS = 2.5

KEY_DELAY_MEAN_SECONDS = 0.09
KEY_DELAY_NOISE_SECONDS = 0.04
KEY_DELAY_MIN_SECONDS = 0.02

CYCLE_PAUSE_MEAN_SECONDS = 60.0
CYCLE_PAUSE_NOISE_SECONDS = 15.0
CYCLE_PAUSE_MIN_SECONDS = 30.0

PASS_TIMEOUT_SECONDS = {
    "pass1": 900,
    "pass2": 2400,
    "pass3": 1200,
}

RENDER_VIEWPORT = {"width": 1280, "height": 800}
EARLY_CAPTURE_SECONDS = 1.5
LATE_CAPTURE_SECONDS = 5.0
MIN_CANVAS_VARIANCE = 1.0
MIN_MOTION_DELTA = 0.25

SW_RESTORE = 9
WM_CLOSE = 0x0010

# pyautogui's default fixed 0.1 s pause after each call would mask the noise.
pyautogui.PAUSE = 0

if os.name == "nt":
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    user32.GetForegroundWindow.restype = wintypes.HWND
    user32.SetForegroundWindow.argtypes = [wintypes.HWND]
    user32.IsWindow.argtypes = [wintypes.HWND]
    user32.IsIconic.argtypes = [wintypes.HWND]
    user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.PostMessageW.argtypes = [
        wintypes.HWND,
        wintypes.UINT,
        wintypes.WPARAM,
        wintypes.LPARAM,
    ]
    user32.GetWindowThreadProcessId.argtypes = [
        wintypes.HWND,
        ctypes.POINTER(wintypes.DWORD),
    ]
    user32.GetWindowThreadProcessId.restype = wintypes.DWORD
    user32.AttachThreadInput.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
    kernel32.GetCurrentThreadId.restype = wintypes.DWORD
else:
    user32 = None
    kernel32 = None


class ThreePassError(RuntimeError):
    """Base error for a failed three-pass generation cycle."""


class WindowClosedError(ThreePassError):
    """Raised when the interactive Claude console window is closed mid-pass."""


class PassValidationError(ThreePassError):
    """Raised when a pass finishes without producing a valid contract artifact."""


class PassTimeoutError(ThreePassError):
    """Raised when a pass exceeds its configured wall-clock timeout."""


def noisy_delay(mean: float, noise: float, minimum: float) -> float:
    """Gaussian-distributed delay around `mean`, never below `minimum`."""
    return max(minimum, random.gauss(mean, noise))


def type_line(text: str) -> None:
    """Type `text` character by character with human-like Gaussian timing, then Enter."""
    for character in text:
        pyautogui.write(character)
        time.sleep(
            noisy_delay(
                KEY_DELAY_MEAN_SECONDS,
                KEY_DELAY_NOISE_SECONDS,
                KEY_DELAY_MIN_SECONDS,
            )
        )
    pyautogui.press("enter")


def sanitize_prompt_phrase(text: str, max_chars: int = 120) -> str:
    """Convert arbitrary text into a keyboard-layout-safe phrase in [A-Za-z0-9 ,.]."""
    cleaned = re.sub(r"[^A-Za-z0-9 ,]+", " ", str(text or ""))
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,.")
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rsplit(" ", 1)[0].strip(" ,.")
    return cleaned or "generative study"


def assert_safe_prompt(prompt: str) -> str:
    """Ensure a prompt only contains characters pyautogui types safely on any layout."""
    if not prompt or SAFE_PROMPT_PATTERN.fullmatch(prompt) is None:
        bad = sorted({ch for ch in prompt if not SAFE_PROMPT_PATTERN.fullmatch(ch)})
        raise ValueError(f"Unsafe characters in pyautogui prompt: {bad!r}")
    return prompt


def claude_command(session_id: str) -> str:
    """Interactive Claude Code launch command for Fable 5.2 high with a fixed session ID."""
    return (
        f"claude --dangerously-skip-permissions "
        f"--model {MODEL} --effort {EFFORT} --session-id {session_id}"
    )


def wait_for_new_console_window(
    before_hwnd: int, timeout_seconds: float = 5.0
) -> int:
    """Wait until the newly spawned console window becomes foreground (or timeout)."""
    if user32 is None:
        return 0
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        hwnd = user32.GetForegroundWindow()
        if hwnd and hwnd != before_hwnd:
            return hwnd
        time.sleep(0.1)
    return user32.GetForegroundWindow()


def focus_window(window: int) -> bool:
    """Bring `window` to the foreground. Returns whether it now has focus."""
    if user32 is None or kernel32 is None:
        return False
    if user32.GetForegroundWindow() == window:
        return True
    if user32.IsIconic(window):
        user32.ShowWindow(window, SW_RESTORE)
    foreground_thread = user32.GetWindowThreadProcessId(
        user32.GetForegroundWindow(), None
    )
    this_thread = kernel32.GetCurrentThreadId()
    user32.AttachThreadInput(this_thread, foreground_thread, True)
    user32.SetForegroundWindow(window)
    user32.AttachThreadInput(this_thread, foreground_thread, False)
    time.sleep(FOCUS_SETTLE_SECONDS)
    return user32.GetForegroundWindow() == window


def close_console(window: int, proc: subprocess.Popen[Any]) -> None:
    """Close a pass console window cleanly and ensure its process tree exits."""
    try:
        if user32 is not None and window and user32.IsWindow(window):
            user32.PostMessageW(window, WM_CLOSE, 0, 0)
    except OSError:
        pass
    try:
        proc.wait(timeout=5)
        return
    except subprocess.TimeoutExpired:
        pass
    try:
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            capture_output=True,
            timeout=10,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            check=False,
        )
    except OSError:
        proc.kill()


def _is_real_user_prompt(entry: dict[str, Any]) -> bool:
    if entry.get("type") != "user" or entry.get("isMeta"):
        return False
    content = (entry.get("message") or {}).get("content")
    if isinstance(content, list):
        if any(
            not isinstance(block, dict) or block.get("type") != "text"
            for block in content
        ):
            return False
        content = " ".join(block.get("text", "") for block in content)
    return isinstance(content, str) and bool(content.strip()) and not content.startswith("<")


def transcript_turn_status(transcript_path: Path) -> tuple[int, bool]:
    """Return `(user_prompt_count, latest_turn_completed)` for a Claude JSONL transcript.

    A turn is complete once a `system` `turn_duration` marker or an `assistant`
    message with `stop_reason == "end_turn"` (and no `tool_use` blocks) appears
    after the most recent real user prompt.
    """
    if not transcript_path.exists():
        return 0, False
    user_prompts = 0
    latest_turn_done = False
    try:
        with transcript_path.open(encoding="utf-8", errors="replace") as handle:
            for line in handle:
                if not line.strip():
                    continue
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    continue  # trailing partial line while Claude writes
                if _is_real_user_prompt(entry):
                    user_prompts += 1
                    latest_turn_done = False
                    continue
                if user_prompts == 0:
                    continue
                entry_type = entry.get("type")
                if entry_type == "system" and entry.get("subtype") == "turn_duration":
                    latest_turn_done = True
                elif entry_type == "assistant":
                    msg = entry.get("message") or {}
                    blocks = msg.get("content") or []
                    has_tool_use = any(
                        isinstance(b, dict) and b.get("type") == "tool_use"
                        for b in blocks
                    )
                    if msg.get("stop_reason") == "end_turn" and not has_tool_use:
                        latest_turn_done = True
                    elif has_tool_use or msg.get("stop_reason") == "tool_use":
                        latest_turn_done = False
    except OSError:
        return 0, False
    return user_prompts, latest_turn_done


def summarize_existing_gallery(project_dir: Path) -> dict[str, Any]:
    """Read existing titles and pattern counts from `index.html` for Pass 1 freshness."""
    index_path = project_dir / "index.html"
    if not index_path.exists():
        return {"piece_count": 0, "patterns": {}, "recent_titles": []}
    text = index_path.read_text(encoding="utf-8", errors="replace")
    pattern_counts: dict[str, int] = {}
    for raw_patterns, _slug in CARD_PATTERN.findall(text):
        for pat in raw_patterns.split(","):
            name = pat.strip().lower()
            if name:
                pattern_counts[name] = pattern_counts.get(name, 0) + 1
    titles = [
        html.unescape(re.sub(r"\s+", " ", raw).strip())
        for raw in CARD_TITLE_PATTERN.findall(text)
    ]
    return {
        "piece_count": len(titles),
        "patterns": dict(sorted(pattern_counts.items(), key=lambda kv: (-kv[1], kv[0]))),
        "recent_titles": titles[-30:],
    }


def validate_idea(path: Path, project_dir: Path | None = None) -> dict[str, Any]:
    """Validate `threepass/idea.json` written by Pass 1."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("idea.json must be a JSON object")
    for field in ("title", "slug", "technique", "mood", "palette", "concept_summary"):
        val = data.get(field)
        if not isinstance(val, str) or not val.strip():
            raise ValueError(f"idea.json missing non-empty string field '{field}'")
    if not SLUG_PATTERN.fullmatch(data["slug"]):
        raise ValueError(f"idea.json slug must be lowercase hyphenated: {data['slug']!r}")
    if project_dir is not None and (project_dir / "pieces" / f"{data['slug']}.html").exists():
        raise ValueError(f"idea.json slug collides with existing piece: {data['slug']!r}")
    patterns = data.get("patterns")
    if not isinstance(patterns, list) or not patterns:
        raise ValueError("idea.json must include at least one pattern in 'patterns'")
    for pat in patterns:
        if not isinstance(pat, str) or not PATTERN_NAME_PATTERN.fullmatch(pat):
            raise ValueError(f"Invalid pattern name in idea.json: {pat!r}")
    variations = data.get("variations")
    if not isinstance(variations, list) or len(variations) != VARIATION_COUNT:
        raise ValueError(
            f"idea.json must contain exactly {VARIATION_COUNT} variations "
            f"(got {len(variations) if isinstance(variations, list) else type(variations).__name__})"
        )
    seen_ids = set()
    for expected_id, item in zip(VARIATION_IDS, variations):
        if not isinstance(item, dict):
            raise ValueError(f"Variation {expected_id} must be an object")
        vid = item.get("id")
        if vid != expected_id:
            raise ValueError(f"Expected variation id '{expected_id}', got {vid!r}")
        if not isinstance(item.get("subtitle"), str) or not item["subtitle"].strip():
            raise ValueError(f"Variation {expected_id} missing subtitle")
        if not isinstance(item.get("focus"), str) or not item["focus"].strip():
            raise ValueError(f"Variation {expected_id} missing focus")
        seen_ids.add(vid)
    if len(seen_ids) != VARIATION_COUNT:
        raise ValueError("Duplicate variation IDs in idea.json")
    return data


def validate_manifest(path: Path, staging_dir: Path) -> dict[str, Any]:
    """Validate `threepass/manifest.json` and verify all 8 variation HTML files exist."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("manifest.json must be a JSON object")
    variations = data.get("variations")
    if not isinstance(variations, list) or len(variations) != VARIATION_COUNT:
        raise ValueError(f"manifest.json must list exactly {VARIATION_COUNT} variations")
    for expected_id, entry in zip(VARIATION_IDS, variations):
        if not isinstance(entry, dict):
            raise ValueError(f"Manifest entry {expected_id} must be an object")
        if entry.get("id") != expected_id:
            raise ValueError(f"Expected manifest id '{expected_id}', got {entry.get('id')!r}")
        html_name = entry.get("html")
        if not isinstance(html_name, str) or html_name != f"{expected_id}.html":
            raise ValueError(
                f"Variation {expected_id} must point to '{expected_id}.html', got {html_name!r}"
            )
        html_file = staging_dir / html_name
        if not html_file.exists() or html_file.stat().st_size < 100:
            raise ValueError(f"Missing or empty candidate HTML: {html_file.name}")
        js_name = entry.get("js")
        if js_name:
            if not isinstance(js_name, str) or "/" in js_name or "\\" in js_name:
                raise ValueError(f"Invalid js filename for {expected_id}: {js_name!r}")
            js_file = staging_dir / js_name
            if not js_file.exists() or js_file.stat().st_size < 50:
                raise ValueError(f"Missing or empty candidate JS: {js_file.name}")
    return data


def validate_selection(
    path: Path, project_dir: Path, existing_slugs: set[str] | None = None
) -> dict[str, Any]:
    """Validate `threepass/selection.json` and confirm winner promotion in gallery."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("selection.json must be a JSON object")
    winner_id = data.get("winner_id")
    if winner_id not in VARIATION_IDS:
        raise ValueError(f"Invalid winner_id in selection.json: {winner_id!r}")
    slug = data.get("slug")
    if not isinstance(slug, str) or not SLUG_PATTERN.fullmatch(slug):
        raise ValueError(f"Invalid slug in selection.json: {slug!r}")
    if existing_slugs is not None and slug in existing_slugs:
        raise ValueError(f"selection.json slug collides with pre-existing piece: {slug!r}")
    if not isinstance(data.get("title"), str) or not data["title"].strip():
        raise ValueError("selection.json missing non-empty 'title'")
    if not isinstance(data.get("rationale"), str) or not data["rationale"].strip():
        raise ValueError("selection.json missing non-empty 'rationale'")

    piece_html = project_dir / "pieces" / f"{slug}.html"
    if not piece_html.exists() or piece_html.stat().st_size < 100:
        raise ValueError(f"Promoted piece page missing or empty: pieces/{slug}.html")
    html_text = piece_html.read_text(encoding="utf-8", errors="replace")
    if STAGING_DIR_NAME in html_text:
        raise ValueError(f"pieces/{slug}.html must not reference '{STAGING_DIR_NAME}'")
    for src in HTML_SCRIPT_SRC_PATTERN.findall(html_text):
        if re.fullmatch(r"var[1-8]\.js", src.strip()):
            raise ValueError(
                f"pieces/{slug}.html still references temporary candidate script {src!r}"
            )
        if not src.startswith(("http://", "https://", "../")):
            script_path = piece_html.parent / src
            if not script_path.exists():
                raise ValueError(f"Referenced local script missing: pieces/{src}")

    index_text = (project_dir / "index.html").read_text(encoding="utf-8", errors="replace")
    card_slugs = {card_slug for _patterns, card_slug in CARD_PATTERN.findall(index_text)}
    if slug not in card_slugs:
        raise ValueError(f"Card for pieces/{slug}.html was not added to index.html")
    if existing_slugs is not None:
        missing = existing_slugs - card_slugs
        if missing:
            raise ValueError(
                f"index.html lost pre-existing cards during Pass 3: {sorted(missing)[:5]}"
            )
    card_block_match = re.search(
        rf'<a class="card" href="pieces/{re.escape(slug)}\.html">.*?</a>',
        index_text,
        re.DOTALL,
    )
    if card_block_match and "<iframe" in card_block_match.group(0).lower():
        raise ValueError(
            f"Card for pieces/{slug}.html must not include a static iframe inside .card-art"
        )
    styles_path = project_dir / "styles.css"
    if styles_path.exists():
        styles_text = styles_path.read_text(encoding="utf-8", errors="replace")
        if f".art-{slug}" not in styles_text:
            raise ValueError(f"Preview style .art-{slug} was not added to styles.css")
    return data


def write_pass1_brief(staging_dir: Path, project_dir: Path) -> Path:
    """Write detailed Pass 1 instructions + existing gallery summary to `threepass/brief1.md`."""
    summary = summarize_existing_gallery(project_dir)
    pattern_lines = "\n".join(
        f"- {name}: {count}" for name, count in list(summary["patterns"].items())[:30]
    ) or "- (none yet)"
    recent_lines = "\n".join(f"- {title}" for title in summary["recent_titles"]) or "- (none yet)"
    brief = f"""# Pass 1 — Original Concept & 8 Close Variations

You are designing ONE extraordinary, museum-grade 2D HTML5 Canvas generative art piece
for this gallery, planned as **8 close variations** of the exact same visual universe.

## Existing Gallery Snapshot ({summary["piece_count"]} pieces)
Current pattern counts (prefer under-explored ideas or surprising new syntheses):
{pattern_lines}

Recent titles (do NOT repeat these concepts or phrasings):
{recent_lines}

## Creative Direction
1. Invent ONE bold, deeply immersive visual system that feels hypnotic, atmospheric,
   wall-worthy, and genuinely alive in motion on a dark gallery ground (with optional
   subtle light-ground toggle if it enhances the concept).
2. The 8 variations MUST be **close variations** — clearly siblings from the exact same
   core mathematical/physical mechanism and cohesive palette family, NOT 8 unrelated ideas.
3. Give each of the 8 variations (`var1` through `var8`) one deliberate, meaningful
   parameter/structural shift that changes the feeling of immersion, such as:
   - spatial composition / symmetry order / focal breathing room
   - filament density, stroke weight, trail persistence, or luminous layering
   - harmonic frequency ratio, phase coupling, or drift tempo
   - depth cues (parallax, mist/vignette, specular crests, subtle micro-grain)
   - palette emphasis (restrained monochrome vs mineral/ember accents)
4. Do NOT edit `pieces/`, `index.html`, or `styles.css` in this pass.

## Required Output: `threepass/idea.json`
Write ONLY valid JSON to `threepass/idea.json` with this exact structure:

```json
{{
  "title": "Poetic Title of the Work",
  "slug": "poetic-title-of-the-work",
  "patterns": ["pattern name"],
  "technique": "plain ascii technique phrase under 100 chars no hyphens or quotes",
  "mood": "plain ascii mood phrase under 60 chars no hyphens or quotes",
  "palette": "plain ascii palette phrase under 60 chars no hyphens or quotes",
  "concept_summary": "2 to 4 sentences describing the core visual world and why it is immersive.",
  "shared_architecture": "Concrete math, simulation, layering, color, and animation design shared across all 8 variations.",
  "variations": [
    {{
      "id": "var1",
      "subtitle": "Short evocative variation subtitle",
      "focus": "The exact visual/rhythmic axis this variation explores",
      "parameters": "Concrete numeric/structural parameters distinguishing var1"
    }},
    {{ "id": "var2", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var3", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var4", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var5", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var6", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var7", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var8", "subtitle": "...", "focus": "...", "parameters": "..." }}
  ]
}}
```

Rules for JSON fields:
- `slug`: lowercase ASCII letters, digits, and single hyphens only (`a-z0-9-`), must not duplicate any existing file in `pieces/`.
- `patterns`: 1 or 2 lowercase pattern names (`a-z0-9` and spaces only, no hyphens). Reuse `CLAUDE.md` pattern names when applicable, or introduce a clean 1-3 word lowercase name if truly novel.
- `technique`, `mood`, `palette`: plain English using only letters, digits, spaces, and commas (no hyphens, colons, apostrophes, or quotes).
- `variations`: MUST have **exactly 8** entries with ids `var1` through `var8` in order.
"""
    brief_path = staging_dir / "brief1.md"
    brief_path.write_text(brief, encoding="utf-8", newline="\n")
    return brief_path


def write_pass2_brief(staging_dir: Path) -> Path:
    """Write detailed Pass 2 instructions to `threepass/brief2.md`."""
    brief = """# Pass 2 — Implement All 8 Close Variations

Read `threepass/idea.json` and inspect `CLAUDE.md`, `styles.css`, `shared.js`, and 1-2
recent pieces in `pieces/` (for example `pieces/moire-echo-waves.html` and
`pieces/moire-echo-waves.js`) to match the gallery's exact conventions.

## What to Build
Implement ALL 8 close variations (`var1` through `var8`) inside the `threepass/` folder:
- `threepass/var1.html` through `threepass/var8.html`
- Optional companion scripts `threepass/var1.js` through `threepass/var8.js`
  (or inline `<script>` inside each HTML file — keep each variation completely
  self-contained aside from `../styles.css` and `../shared.js` so any single
  variation can be cleanly promoted later).

Because `threepass/varN.html` is at the exact same folder depth as `pieces/<slug>.html`,
use the exact same relative paths:
- `<link rel="stylesheet" href="../styles.css">`
- `<script src="../shared.js"></script>`
- `<a class="back" href="../index.html">&larr; Gallery</a>`

## Craft & Technical Requirements (Every Variation)
1. **Plain HTML, CSS, and 2D Canvas API** — zero external JS libraries, no build step.
2. **True immersion & visual craft** — rich atmospheric depth, layered composition,
   nuanced light/luminosity, smooth 60fps-friendly animation that looks captivating both
   at `t = 1.5s` and `t = 5.0s` and sustains indefinitely without freezing, clipping,
   or blowing out to solid white/black.
3. **Close-variation discipline** — all 8 must clearly belong to the single concept in
   `threepass/idea.json`, yet show unmistakable visual/rhythmic differences when viewed
   side by side in a 4x2 contact sheet.
4. **Gallery standards**:
   - Crisp `devicePixelRatio` scaling and clean window resize handling.
   - Respects `?preview` mode cleanly (remember `shared.js` adds `is-preview` to `<html>`).
   - Seeded randomness (`Gallery.createRandom` or deterministic PRNG) so renders are
     reproducible, plus subtle pointer interaction and `R` (new seed) / `S` (save PNG)
     / `Space` (pause) where natural.
   - **Zero console errors and zero uncaught exceptions.**
5. **Do NOT touch `pieces/`, `index.html`, `styles.css`, or `shared.js` in Pass 2.**

## Required Final File: `threepass/manifest.json`
Write `threepass/manifest.json` **LAST**, after all 8 variations are completely saved:

```json
{
  "variations": [
    {
      "id": "var1",
      "html": "var1.html",
      "js": "var1.js",
      "subtitle": "Short variation subtitle",
      "notes": "Key visual and parameter traits of var1"
    }
  ]
}
```

- List all 8 variations in order `var1` through `var8`.
- Set `"js": null` if a variation's script is inline in its `.html` file, or `"varN.js"` if external.
"""
    brief_path = staging_dir / "brief2.md"
    brief_path.write_text(brief, encoding="utf-8", newline="\n")
    return brief_path


def write_pass3_brief(
    staging_dir: Path, idea: dict[str, Any], render_report: dict[str, Any]
) -> Path:
    """Write detailed Pass 3 visual judging & promotion instructions to `threepass/brief3.md`."""
    rows = []
    for item in render_report.get("variations", []):
        status = "OK"
        if item.get("errors"):
            status = f"ERRORS({len(item['errors'])})"
        elif item.get("canvas_blank"):
            status = "BLANK"
        elif not item.get("animated"):
            status = "STATIC"
        rows.append(
            f"| `{item['id']}` | {item.get('subtitle', '')} | {status} | "
            f"early_var={item.get('early_variance', 0):.1f}, "
            f"late_var={item.get('late_variance', 0):.1f}, "
            f"motion={item.get('motion_delta', 0):.2f} | "
            f"`threepass/renders/{item['id']}early.png`, `threepass/renders/{item['id']}late.png` |"
        )
    table = "\n".join(rows)
    patterns_attr = ", ".join(idea["patterns"])
    brief = f"""# Pass 3 — Visual Selection & Promotion of the Single Most Immersive Piece

All 8 close variations have been rendered in headless Chromium at `1280x800` at
`t = {EARLY_CAPTURE_SECONDS:.1f}s` (early) and `t = {LATE_CAPTURE_SECONDS:.1f}s` (developed).

## Render Diagnostics (`threepass/renders/report.json`)
| ID | Subtitle | Status | Metrics | Full-Res Frames |
|---|---|---|---|---|
{table}

## Step 1 — Visually Inspect the Artworks
1. Use the `Read` tool to inspect `threepass/renders/sheet.png` first (all 8 variations side by side).
2. Disqualify any variation with runtime errors, blank canvas, or frozen motion (unless all failed).
3. Use the `Read` tool to inspect the full-resolution `early` and `late` PNGs of your top
   3 to 4 finalists, and read their source files in `threepass/` to verify motion smoothness,
   code cleanliness, and `?preview` compatibility.

## Step 2 — Choose the SINGLE Most Immersive Art Piece of the 8
Evaluate on:
- **Spatial depth & immersion**: does it pull the viewer into a living world you want to stare at?
- **Motion evolution**: does the shift from early (`1.5s`) to late (`5.0s`) feel alive, balanced, and hypnotic?
- **Composition & luminosity**: wall-worthy framing, refined contrast, zero muddiness or visual clutter.
- **Technical perfection**: zero console errors, crisp HiDPI rendering, smooth resize and `?preview` support.

## Step 3 — Promote ONLY the Single Winner into the Gallery
Follow `CLAUDE.md` strictly:
1. Choose a clean slug (default `{idea["slug"]}`, or refine it if another slug fits the winner better,
   must be lowercase `a-z0-9-` and not collide with an existing file in `pieces/`).
2. **Use the `Write` tool** to create `pieces/<slug>.html` (and `pieces/<slug>.js` if using a separate
   script). If the winner used `varN.js`, copy/adapt it to `pieces/<slug>.js` and update `<script src="<slug>.js">`
   in `pieces/<slug>.html`. Never leave any reference to `threepass/` or `var1`..`var8`.
3. Append ONE card as the last item of `<ul class="grid">` in `index.html` using the EXACT format
   from `CLAUDE.md` (NO static `<iframe>` inside `.card-art`, and set `data-patterns="{patterns_attr}"`).
4. Add ONE `.art-<slug>` preview gradient rule to `styles.css` in the card-art section.
5. Do NOT change any other part of `index.html` or `styles.css`.

## Step 4 — Delete the 7 Non-Winning Variations & Write `threepass/selection.json`
1. Delete the 7 non-winning `varN.html` (and any `varN.js`) files from `threepass/`.
2. Write `threepass/selection.json` **LAST** with this exact JSON schema:

```json
{{
  "winner_id": "var1",
  "slug": "{idea["slug"]}",
  "title": "{idea["title"]}",
  "html_path": "pieces/{idea["slug"]}.html",
  "js_path": "pieces/{idea["slug"]}.js",
  "patterns": {json.dumps(idea["patterns"])},
  "rationale": "Clear visual critique explaining why this variation is the single most immersive of the 8.",
  "rankings": [
    {{"id": "var1", "score": 9.4, "note": "brief visual note"}}
  ]
}}
```
Set `"js_path": null` if the promoted piece has an inline `<script>`.
"""
    brief_path = staging_dir / "brief3.md"
    brief_path.write_text(brief, encoding="utf-8", newline="\n")
    return brief_path


def build_pass1_prompt() -> str:
    """Keyboard-layout-safe Pass 1 prompt typed via pyautogui."""
    prompt = (
        "Read brief1.md in the threepass folder and design one original generative "
        "art concept with eight close variations for the gallery. Write your "
        "complete plan to idea.json in the threepass folder following the schema "
        "in brief1.md."
    )
    return assert_safe_prompt(prompt)


def build_pass2_prompt() -> str:
    """Keyboard-layout-safe Pass 2 prompt typed via pyautogui."""
    prompt = (
        "Read brief2.md and idea.json in the threepass folder. Implement all eight "
        "close variations as var1.html through var8.html in the threepass folder "
        "using plain HTML, CSS, and 2D canvas with shared.js, then write "
        "manifest.json in the threepass folder."
    )
    return assert_safe_prompt(prompt)


def build_pass3_prompt(idea: dict[str, Any]) -> str:
    """Keyboard-layout-safe Pass 3 prompt formatted so sync.py extracts metadata automatically."""
    technique = sanitize_prompt_phrase(idea["technique"], max_chars=100)
    mood = sanitize_prompt_phrase(idea["mood"], max_chars=60)
    palette = sanitize_prompt_phrase(idea["palette"], max_chars=60)
    patterns = sanitize_prompt_phrase(", ".join(idea["patterns"]), max_chars=60)
    prompt = (
        f"Add a new piece to the gallery. Technique, {technique}. "
        f"Mood, {mood}. Palette, {palette}. "
        "Give it the winning design from the eight close variations. "
        "Read brief3.md in the threepass folder, inspect the rendered images and "
        "code of all eight variations, choose the single most immersive art piece "
        "of the eight, promote only that winner into pieces and index.html and "
        f"styles.css with data patterns set to {patterns}, delete the seven non "
        "winning variations, and write selection.json in the threepass folder."
        + INDEX_LOCK_REMINDER
    )
    return assert_safe_prompt(prompt)


def build_repair_prompt(artifact_name: str, error_detail: str) -> str:
    """Keyboard-layout-safe single repair nudge if a pass finished with invalid output."""
    safe_artifact = sanitize_prompt_phrase(artifact_name, max_chars=40)
    safe_error = sanitize_prompt_phrase(error_detail, max_chars=160)
    prompt = (
        f"Your previous output failed validation for {safe_artifact}. "
        f"Problem, {safe_error}. Please fix the missing or invalid files now "
        "and rewrite the required JSON file cleanly."
    )
    return assert_safe_prompt(prompt)


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt: str, *args: Any) -> None:
        pass

    def do_GET(self) -> None:
        try:
            super().do_GET()
        except OSError:
            pass


class LocalStaticServer:
    """Lightweight ephemeral local HTTP server rooted at `directory`."""

    def __init__(self, directory: Path) -> None:
        self.directory = directory
        self._server: http.server.ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self.base_url = ""

    def __enter__(self) -> str:
        handler = functools.partial(_QuietHandler, directory=str(self.directory))
        self._server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = self._server.server_address[1]
        self.base_url = f"http://127.0.0.1:{port}"
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)
        self._thread.start()
        return self.base_url

    def __exit__(self, *_exc: Any) -> None:
        if self._server is not None:
            self._server.shutdown()
            self._server.server_close()
            self._server = None
        if self._thread is not None:
            self._thread.join(timeout=3)
            self._thread = None


_CANVAS_SAMPLE_JS = """() => {
  const canvases = Array.from(document.querySelectorAll('canvas'));
  if (!canvases.length) return { ok: false, reason: 'no canvas element' };
  let target = canvases[0];
  let bestArea = 0;
  for (const c of canvases) {
    const r = c.getBoundingClientRect();
    const area = r.width * r.height;
    if (area > bestArea) { bestArea = area; target = c; }
  }
  if (bestArea < 100) return { ok: false, reason: 'canvas has zero visible area' };
  const sampleW = 64, sampleH = 40;
  const off = document.createElement('canvas');
  off.width = sampleW;
  off.height = sampleH;
  const ctx = off.getContext('2d');
  ctx.drawImage(target, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const rgb = [];
  let sumR = 0, sumG = 0, sumB = 0;
  const n = sampleW * sampleH;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    rgb.push(r, g, b);
    sumR += r; sumG += g; sumB += b;
  }
  const meanR = sumR / n, meanG = sumG / n, meanB = sumB / n;
  let varSum = 0;
  for (let i = 0; i < rgb.length; i += 3) {
    const dr = rgb[i] - meanR, dg = rgb[i + 1] - meanG, db = rgb[i + 2] - meanB;
    varSum += (dr * dr + dg * dg + db * db) / 3;
  }
  return { ok: true, variance: Math.sqrt(varSum / n), rgb };
}"""


def _mean_rgb_delta(sample_a: list[int], sample_b: list[int]) -> float:
    if not sample_a or len(sample_a) != len(sample_b):
        return 0.0
    total = sum(abs(a - b) for a, b in zip(sample_a, sample_b))
    return total / len(sample_a)


def _contact_sheet_html(items: list[dict[str, Any]]) -> str:
    cards = []
    for item in items:
        vid = html.escape(item["id"])
        subtitle = html.escape(item.get("subtitle") or "")
        if item["errors"]:
            badge = f'<span class="badge err">ERR {len(item["errors"])}</span>'
        elif item["canvas_blank"]:
            badge = '<span class="badge warn">BLANK</span>'
        elif not item["animated"]:
            badge = '<span class="badge warn">STATIC</span>'
        else:
            badge = f'<span class="badge ok">OK · Δ{item["motion_delta"]:.1f}</span>'
        cards.append(
            f"""
            <div class="cell">
              <div class="head">
                <span class="vid">{vid.upper()}</span>
                <span class="sub">{subtitle}</span>
                {badge}
              </div>
              <div class="frames">
                <img class="late" src="{vid}late.png" alt="{vid} late" />
                <img class="early" src="{vid}early.png" alt="{vid} early" />
              </div>
            </div>
            """
        )
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{ background: #0c0e14; color: #eef1f7; font-family: Segoe UI, Inter, sans-serif; padding: 16px; }}
  .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }}
  .cell {{ background: #151924; border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; overflow: hidden; }}
  .head {{ display: flex; align-items: center; gap: 8px; padding: 8px 10px; font-size: 13px; border-bottom: 1px solid rgba(255,255,255,0.08); }}
  .vid {{ font-weight: 700; color: #f4c675; letter-spacing: 0.04em; }}
  .sub {{ flex: 1; color: #cfd5e3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}
  .badge {{ font-size: 11px; font-weight: 600; padding: 2px 6px; border-radius: 4px; }}
  .ok {{ background: rgba(74, 210, 149, 0.18); color: #72e6b0; }}
  .warn {{ background: rgba(242, 185, 80, 0.2); color: #f6c86e; }}
  .err {{ background: rgba(235, 92, 92, 0.24); color: #ff8e8e; }}
  .frames {{ position: relative; aspect-ratio: 16 / 10; background: #05070b; }}
  .late {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .early {{ position: absolute; right: 8px; bottom: 8px; width: 28%; aspect-ratio: 16 / 10; object-fit: cover; border: 1.5px solid rgba(255,255,255,0.55); border-radius: 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.6); }}
</style></head>
<body><div class="grid">{''.join(cards)}</div></body></html>
"""


def render_candidates(
    project_dir: Path,
    staging_dir: Path,
    manifest: dict[str, Any],
    early_seconds: float = EARLY_CAPTURE_SECONDS,
    late_seconds: float = LATE_CAPTURE_SECONDS,
) -> dict[str, Any]:
    """Render all 8 variations in headless Playwright and build `renders/sheet.png` + `report.json`."""
    renders_dir = staging_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    results: list[dict[str, Any]] = []

    with LocalStaticServer(project_dir) as base_url:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            try:
                for entry in manifest["variations"]:
                    vid = entry["id"]
                    url = f"{base_url}/{STAGING_DIR_NAME}/{entry['html']}?preview"
                    context = browser.new_context(viewport=RENDER_VIEWPORT)
                    page = context.new_page()
                    errors: list[str] = []
                    page.on(
                        "console",
                        lambda msg, bucket=errors: bucket.append(f"console: {msg.text}")
                        if msg.type == "error"
                        else None,
                    )
                    page.on(
                        "pageerror",
                        lambda exc, bucket=errors: bucket.append(f"pageerror: {exc}"),
                    )
                    page.on(
                        "response",
                        lambda resp, bucket=errors, root=base_url: bucket.append(
                            f"http {resp.status}: {resp.url}"
                        )
                        if resp.url.startswith(root) and resp.status >= 400
                        else None,
                    )
                    try:
                        page.goto(url, wait_until="domcontentloaded", timeout=20000)
                        page.wait_for_timeout(int(early_seconds * 1000))
                        early_path = renders_dir / f"{vid}early.png"
                        page.screenshot(path=str(early_path))
                        early_sample = page.evaluate(_CANVAS_SAMPLE_JS)

                        remaining_ms = max(100, int((late_seconds - early_seconds) * 1000))
                        page.wait_for_timeout(remaining_ms)
                        late_path = renders_dir / f"{vid}late.png"
                        page.screenshot(path=str(late_path))
                        late_sample = page.evaluate(_CANVAS_SAMPLE_JS)

                        if not early_sample.get("ok"):
                            errors.append(f"early canvas check: {early_sample.get('reason')}")
                        if not late_sample.get("ok"):
                            errors.append(f"late canvas check: {late_sample.get('reason')}")

                        early_var = float(early_sample.get("variance", 0.0))
                        late_var = float(late_sample.get("variance", 0.0))
                        motion_delta = _mean_rgb_delta(
                            early_sample.get("rgb", []), late_sample.get("rgb", [])
                        )
                        canvas_blank = (
                            not early_sample.get("ok")
                            or not late_sample.get("ok")
                            or (early_var < MIN_CANVAS_VARIANCE and late_var < MIN_CANVAS_VARIANCE)
                        )
                        animated = motion_delta >= MIN_MOTION_DELTA
                    except Exception as exc:
                        errors.append(f"render exception: {exc}")
                        early_var = 0.0
                        late_var = 0.0
                        motion_delta = 0.0
                        canvas_blank = True
                        animated = False
                    finally:
                        context.close()

                    results.append(
                        {
                            "id": vid,
                            "html": entry["html"],
                            "js": entry.get("js"),
                            "subtitle": entry.get("subtitle", ""),
                            "errors": errors,
                            "canvas_blank": canvas_blank,
                            "animated": animated,
                            "early_variance": round(early_var, 3),
                            "late_variance": round(late_var, 3),
                            "motion_delta": round(motion_delta, 3),
                            "early_image": f"{STAGING_DIR_NAME}/renders/{vid}early.png",
                            "late_image": f"{STAGING_DIR_NAME}/renders/{vid}late.png",
                        }
                    )

                # Build the 4x2 visual contact sheet using Playwright (zero extra deps).
                sheet_html_path = renders_dir / "sheet.html"
                sheet_html_path.write_text(_contact_sheet_html(results), encoding="utf-8")
                sheet_ctx = browser.new_context(viewport={"width": 1920, "height": 840})
                try:
                    sheet_page = sheet_ctx.new_page()
                    sheet_page.goto(
                        f"{base_url}/{STAGING_DIR_NAME}/renders/sheet.html",
                        wait_until="load",
                        timeout=15000,
                    )
                    sheet_page.screenshot(
                        path=str(renders_dir / "sheet.png"), full_page=True
                    )
                finally:
                    sheet_ctx.close()
            finally:
                browser.close()

    report = {
        "viewport": RENDER_VIEWPORT,
        "early_seconds": early_seconds,
        "late_seconds": late_seconds,
        "sheet_image": f"{STAGING_DIR_NAME}/renders/sheet.png",
        "variations": results,
    }
    (renders_dir / "report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return report


def smoke_test_promoted_piece(project_dir: Path, slug: str) -> None:
    """Verify the promoted piece loads cleanly in headless Chromium with zero runtime errors."""
    with LocalStaticServer(project_dir) as base_url:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            try:
                for suffix in ("", "?preview"):
                    context = browser.new_context(viewport=RENDER_VIEWPORT)
                    page = context.new_page()
                    errors: list[str] = []
                    page.on(
                        "console",
                        lambda msg, bucket=errors: bucket.append(f"console: {msg.text}")
                        if msg.type == "error"
                        else None,
                    )
                    page.on(
                        "pageerror",
                        lambda exc, bucket=errors: bucket.append(f"pageerror: {exc}"),
                    )
                    page.on(
                        "response",
                        lambda resp, bucket=errors, root=base_url: bucket.append(
                            f"http {resp.status}: {resp.url}"
                        )
                        if resp.url.startswith(root) and resp.status >= 400
                        else None,
                    )
                    try:
                        page.goto(
                            f"{base_url}/pieces/{slug}.html{suffix}",
                            wait_until="domcontentloaded",
                            timeout=20000,
                        )
                        page.wait_for_timeout(1200)
                        sample = page.evaluate(_CANVAS_SAMPLE_JS)
                        if not sample.get("ok"):
                            errors.append(f"canvas check failed: {sample.get('reason')}")
                    finally:
                        context.close()
                    if errors:
                        raise PassValidationError(
                            f"Promoted piece pieces/{slug}.html{suffix} failed smoke check: "
                            + "; ".join(errors)
                        )
            finally:
                browser.close()


def extract_session_metadata(transcript_path: Path, session_id: str) -> dict[str, Any]:
    """Read the canonical model, effort, and timestamp recorded in a pass transcript."""
    model = None
    effort = None
    completed_at = None
    if transcript_path.exists():
        try:
            with transcript_path.open(encoding="utf-8", errors="replace") as handle:
                for line in handle:
                    if not line.strip():
                        continue
                    try:
                        entry = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if entry.get("type") == "assistant":
                        msg = entry.get("message") or {}
                        if msg.get("model"):
                            model = msg["model"]
                        if entry.get("effort"):
                            effort = entry["effort"]
                        if entry.get("timestamp"):
                            completed_at = entry["timestamp"]
        except OSError:
            pass
    return {
        "model": model or CANONICAL_MODEL_FALLBACK,
        "effort": effort or EFFORT,
        "session": session_id,
        "completed_at": completed_at
        or datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


def run_interactive_pass(
    pass_name: str,
    prompt: str,
    expected_artifact: Path,
    validator: Callable[[Path], Any],
    timeout_seconds: int,
    project_dir: Path = PROJECT_DIR,
    transcript_dir: Path = TRANSCRIPT_DIR,
) -> tuple[Any, dict[str, Any]]:
    """Launch one fresh Fable 5.2 high console session via pyautogui and wait for completion."""
    assert_safe_prompt(prompt)
    session_id = str(uuid.uuid4())
    transcript_path = transcript_dir / f"{session_id}.jsonl"

    print(f"[{pass_name}] Opening Claude Fable 5.2 (high) console (session {session_id[:8]})...")
    before_hwnd = user32.GetForegroundWindow() if user32 is not None else 0
    proc = subprocess.Popen(
        "cmd.exe", cwd=project_dir, creationflags=subprocess.CREATE_NEW_CONSOLE
    )
    time.sleep(WINDOW_OPEN_WAIT_SECONDS)
    claude_window = wait_for_new_console_window(before_hwnd)

    try:
        if not focus_window(claude_window):
            raise ThreePassError(f"[{pass_name}] Could not focus newly opened console window.")
        type_line(claude_command(session_id))
        time.sleep(CLAUDE_START_WAIT_SECONDS)
        # Accept folder trust dialog if shown; ignored otherwise.
        if focus_window(claude_window):
            pyautogui.press("enter")
        time.sleep(WINDOW_OPEN_WAIT_SECONDS)

        if not focus_window(claude_window):
            raise ThreePassError(f"[{pass_name}] Could not focus Claude window to type prompt.")
        type_line(prompt)

        deadline = time.monotonic() + timeout_seconds
        expected_turn = 1
        repair_attempted = False
        turn_done_since: float | None = None

        while time.monotonic() < deadline:
            if not user32.IsWindow(claude_window):
                raise WindowClosedError(f"[{pass_name}] Claude console window was closed.")

            prompt_count, turn_done = transcript_turn_status(transcript_path)
            if prompt_count >= expected_turn and turn_done:
                if expected_artifact.exists():
                    try:
                        validated = validator(expected_artifact)
                        return validated, extract_session_metadata(transcript_path, session_id)
                    except Exception as val_err:
                        if turn_done_since is None:
                            turn_done_since = time.monotonic()
                        if time.monotonic() - turn_done_since < ARTIFACT_FLUSH_GRACE_SECONDS:
                            time.sleep(POLL_INTERVAL_SECONDS)
                            continue
                        if not repair_attempted:
                            repair_attempted = True
                            expected_turn = prompt_count + 1
                            turn_done_since = None
                            print(
                                f"[{pass_name}] Output validation failed ({val_err}); "
                                "sending one repair nudge..."
                            )
                            if not focus_window(claude_window):
                                raise ThreePassError(
                                    f"[{pass_name}] Lost focus before sending repair nudge."
                                )
                            type_line(build_repair_prompt(expected_artifact.name, str(val_err)))
                            time.sleep(POLL_INTERVAL_SECONDS)
                            continue
                        raise PassValidationError(
                            f"[{pass_name}] Validation failed after repair: {val_err}"
                        ) from val_err
                else:
                    if turn_done_since is None:
                        turn_done_since = time.monotonic()
                    if time.monotonic() - turn_done_since >= ARTIFACT_FLUSH_GRACE_SECONDS:
                        if not repair_attempted:
                            repair_attempted = True
                            expected_turn = prompt_count + 1
                            turn_done_since = None
                            print(
                                f"[{pass_name}] Turn ended without {expected_artifact.name}; "
                                "sending one repair nudge..."
                            )
                            if not focus_window(claude_window):
                                raise ThreePassError(
                                    f"[{pass_name}] Lost focus before sending repair nudge."
                                )
                            type_line(
                                build_repair_prompt(
                                    expected_artifact.name,
                                    f"file {expected_artifact.name} was not created",
                                )
                            )
                            time.sleep(POLL_INTERVAL_SECONDS)
                            continue
                        raise PassValidationError(
                            f"[{pass_name}] Turn completed without creating {expected_artifact.name}."
                        )
            else:
                turn_done_since = None

            time.sleep(POLL_INTERVAL_SECONDS)

        raise PassTimeoutError(
            f"[{pass_name}] Timed out after {timeout_seconds}s waiting for {expected_artifact.name}."
        )
    finally:
        close_console(claude_window, proc)


def load_state(state_file: Path = STATE_FILE) -> dict[str, Any]:
    if not state_file.exists():
        return {"cycles_completed": 0, "history": []}
    try:
        data = json.loads(state_file.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("cycles_completed"), int):
            data.setdefault("history", [])
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return {"cycles_completed": 0, "history": []}


def save_state(state: dict[str, Any], state_file: Path = STATE_FILE) -> None:
    state_file.write_text(
        json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def cleanup_staging(staging_dir: Path) -> None:
    """Remove the entire staging directory (including all 7 non-winning variations)."""
    if staging_dir.exists():
        shutil.rmtree(staging_dir)


def run_cycle(
    project_dir: Path = PROJECT_DIR,
    transcript_dir: Path = TRANSCRIPT_DIR,
    do_sync: bool = True,
    state_file: Path = STATE_FILE,
    provenance_file: Path = PROVENANCE_FILE,
) -> dict[str, Any]:
    """Execute one full 3-pass cycle: Idea -> 8 Variations -> Render -> Select -> Cleanup -> Sync."""
    project_dir.mkdir(exist_ok=True)
    staging_dir = project_dir / STAGING_DIR_NAME
    cleanup_staging(staging_dir)
    staging_dir.mkdir(parents=True, exist_ok=True)

    index_path = project_dir / "index.html"
    existing_index = index_path.read_text(encoding="utf-8", errors="replace") if index_path.exists() else ""
    existing_slugs = {slug for _patterns, slug in CARD_PATTERN.findall(existing_index)}

    # Pass 1: Idea + 8 close variation briefs
    write_pass1_brief(staging_dir, project_dir)
    idea, pass1_meta = run_interactive_pass(
        pass_name="pass1",
        prompt=build_pass1_prompt(),
        expected_artifact=staging_dir / "idea.json",
        validator=lambda p: validate_idea(p, project_dir),
        timeout_seconds=PASS_TIMEOUT_SECONDS["pass1"],
        project_dir=project_dir,
        transcript_dir=transcript_dir,
    )
    print(f"[pass1] Idea ready: {idea['title']} ({idea['slug']})")

    # Pass 2: Implement 8 close variations
    write_pass2_brief(staging_dir)
    manifest, pass2_meta = run_interactive_pass(
        pass_name="pass2",
        prompt=build_pass2_prompt(),
        expected_artifact=staging_dir / "manifest.json",
        validator=lambda p: validate_manifest(p, staging_dir),
        timeout_seconds=PASS_TIMEOUT_SECONDS["pass2"],
        project_dir=project_dir,
        transcript_dir=transcript_dir,
    )
    print("[pass2] Implemented all 8 close variations.")

    # Render all 8 variations in headless Playwright for Pass 3 visual inspection
    print("[render] Rendering all 8 variations in headless Chromium...")
    report = render_candidates(project_dir, staging_dir, manifest)
    ok_count = sum(
        1
        for item in report["variations"]
        if not item["errors"] and not item["canvas_blank"]
    )
    print(f"[render] Rendered 8 variations ({ok_count}/8 clean) -> threepass/renders/sheet.png")

    # Pass 3: Visually judge all 8, promote the single most immersive piece, delete the other 7
    write_pass3_brief(staging_dir, idea, report)
    pass3_prompt = build_pass3_prompt(idea)
    selection, pass3_meta = run_interactive_pass(
        pass_name="pass3",
        prompt=pass3_prompt,
        expected_artifact=staging_dir / "selection.json",
        validator=lambda p: validate_selection(p, project_dir, existing_slugs),
        timeout_seconds=PASS_TIMEOUT_SECONDS["pass3"],
        project_dir=project_dir,
        transcript_dir=transcript_dir,
    )
    print(
        f"[pass3] Selected {selection['winner_id']} -> pieces/{selection['slug']}.html "
        f"({selection['title']})"
    )

    # Verify the promoted winner renders cleanly in Playwright before deleting staging
    smoke_test_promoted_piece(project_dir, selection["slug"])

    # Record rich model/workflow provenance and stamp <meta name="art:..."> onto the piece HTML
    provenance_entry = {
        "model": pass3_meta["model"],
        "effort": pass3_meta["effort"],
        "workflow": WORKFLOW_NAME,
        "workflow_details": {
            "script": "claude_three_pass.py",
            "passes": 3,
            "variations_implemented": VARIATION_COUNT,
            "visual_evaluation": (
                f"playwright-chromium-{RENDER_VIEWPORT['width']}x{RENDER_VIEWPORT['height']}"
            ),
            "winner_id": selection["winner_id"],
            "selection_rationale": selection["rationale"],
            "pass_sessions": {
                "pass1_idea": pass1_meta,
                "pass2_variations": pass2_meta,
                "pass3_selection": pass3_meta,
            },
        },
        "created_at": pass3_meta["completed_at"],
        "patterns": selection.get("patterns") or idea["patterns"],
        "technique": idea["technique"],
        "mood": idea["mood"],
        "palette": idea["palette"],
        "prompt": pass3_prompt,
        "session": pass3_meta["session"],
    }
    record_provenance(selection["slug"], provenance_entry, provenance_file)
    stamp_piece_metadata_html(
        project_dir / "pieces" / f"{selection['slug']}.html",
        provenance_entry,
    )

    # Delete the entire staging directory so zero non-winning variations remain
    cleanup_staging(staging_dir)

    state = load_state(state_file)
    state["cycles_completed"] += 1
    state["history"].append(
        {
            "cycle": state["cycles_completed"],
            "slug": selection["slug"],
            "title": selection["title"],
            "winner_id": selection["winner_id"],
            "model": pass3_meta["model"],
            "effort": pass3_meta["effort"],
            "workflow": WORKFLOW_NAME,
            "rationale": selection["rationale"],
        }
    )
    save_state(state, state_file)

    if do_sync:
        print(f"[sync] Mirroring gallery and syncing after 3-pass cycle {state['cycles_completed']}...")
        sync(state["cycles_completed"])

    return selection


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Three-pass Fable 5.2 (high) generative art gallery builder via pyautogui."
    )
    parser.add_argument(
        "--cycles",
        type=int,
        default=0,
        help="Number of 3-pass art pieces to create (0 = run continuously until stopped).",
    )
    parser.add_argument(
        "--no-sync",
        action="store_true",
        help="Skip sync.py (mirror, metadata.json refresh, git commit, and push).",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    completed = 0
    try:
        while args.cycles == 0 or completed < args.cycles:
            try:
                selection = run_cycle(do_sync=not args.no_sync)
                completed += 1
                print(
                    f"Completed cycle {completed}: {selection['title']} "
                    f"(pieces/{selection['slug']}.html)"
                )
            except WindowClosedError as exc:
                print(f"{exc} Stopping.")
                return
            except ThreePassError as exc:
                print(f"Three-pass cycle failed: {exc}")
                if args.cycles > 0:
                    raise

            if args.cycles == 0 or completed < args.cycles:
                pause = noisy_delay(
                    CYCLE_PAUSE_MEAN_SECONDS,
                    CYCLE_PAUSE_NOISE_SECONDS,
                    CYCLE_PAUSE_MIN_SECONDS,
                )
                print(f"Waiting {pause:.0f}s before next three-pass cycle...")
                time.sleep(pause)
    except KeyboardInterrupt:
        print("Stopped by user.")


if __name__ == "__main__":
    main()
