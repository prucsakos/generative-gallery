"""Fast three-pass generative art launcher driven via pyautogui and Claude Code.

Leaves claude.py untouched and keeps the same interactive console + noisy typing
concept, running three focused high-effort passes for every gallery piece:

  Pass 1 (Quick Idea — Claude Fable 5.2 high):
      One Fable 5.2 high call (`--model fable --effort high --tools Read,Write
      --strict-mcp-config`) reads the self-contained gallery brief and designs
      one original concept plus 3 close variations in threepass/idea.json.
  Pass 2 (3 Close Variations — Claude Opus 5.5 high):
      One Opus 5.5 high call (`--model opus --effort high --tools Read,Write,Edit
      --strict-mcp-config`) implements all 3 close variations as
      threepass/var1.html .. threepass/var3.html (optionally sharing
      threepass/engine.js) and writes threepass/manifest.json.
  Visual Render (Parallel Headless Playwright):
      Renders all 3 variations concurrently in Chromium, records console/page
      errors and canvas motion/non-blank checks, and saves early/late
      screenshots plus a 3-up labeled contact sheet (threepass/renders/sheet.png).
  Pass 3 (Screenshot Evaluation & Promotion — Claude Fable 5.2 high):
      One Fable 5.2 high call (`--model fable --effort high --tools Read,Write,Edit
      --strict-mcp-config`) inspects the rendered screenshots, diagnostics, and
      winning code, selects the single most immersive variation of the 3,
      promotes only that winner into pieces/, index.html, and styles.css, and
      writes threepass/selection.json.

After verifying the promoted piece with Playwright, the staging folder (including
non-winning variations) is deleted completely and sync.py mirrors ~/coorp-project
into gallery/, refreshes metadata.json, commits, and pushes.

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

# Pass 1 (Idea) & Pass 3 (Visual Eval) run Fable 5.2 high; Pass 2 (3 Variations) runs Opus 5.5 high.
FABLE_MODEL = "fable"
FABLE_CANONICAL_FALLBACK = "claude-fable-5-2"
OPUS_MODEL = "opus"
OPUS_CANONICAL_FALLBACK = "claude-opus-5-5"
EFFORT = "high"

# Backward-compatible aliases kept for callers/tests inspecting module defaults.
MODEL = FABLE_MODEL
CANONICAL_MODEL_FALLBACK = FABLE_CANONICAL_FALLBACK

PASS_CONFIG: dict[str, dict[str, str]] = {
    "pass1": {
        "model": FABLE_MODEL,
        "canonical_fallback": FABLE_CANONICAL_FALLBACK,
        "effort": EFFORT,
        "tools": "Read,Write",
        "label": "Fable 5.2 (high)",
    },
    "pass2": {
        "model": OPUS_MODEL,
        "canonical_fallback": OPUS_CANONICAL_FALLBACK,
        "effort": EFFORT,
        "tools": "Read,Write,Edit",
        "label": "Opus 5.5 (high)",
    },
    "pass3": {
        "model": FABLE_MODEL,
        "canonical_fallback": FABLE_CANONICAL_FALLBACK,
        "effort": EFFORT,
        "tools": "Read,Write,Edit",
        "label": "Fable 5.2 (high)",
    },
}

WORKFLOW_NAME = "three-pass-visual-select"

STAGING_DIR_NAME = "threepass"
VARIATION_COUNT = 3
VARIATION_IDS = tuple(f"var{i}" for i in range(1, VARIATION_COUNT + 1))

STATE_FILE = Path(__file__).with_name("three_pass_state.json")

# All typed prompts use only letters, digits, spaces, commas, and periods so
# pyautogui never mistypes AltGr / layout-dependent characters on non-US keyboards.
SAFE_PROMPT_PATTERN = re.compile(r"[A-Za-z0-9 ,.]+")
SAFE_COMMAND_PATTERN = re.compile(r"[A-Za-z0-9 ,.-]+")
SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
PATTERN_NAME_PATTERN = re.compile(r"^[a-z0-9]+(?: [a-z0-9]+)*$")
CARD_TITLE_PATTERN = re.compile(r'<h2 class="card-title">(.*?)</h2>', re.DOTALL)
HTML_SCRIPT_SRC_PATTERN = re.compile(r'<script[^>]+src="([^"]+)"', re.IGNORECASE)
TEMP_SCRIPT_NAME_PATTERN = re.compile(r"^(?:var\d+|engine|shared_engine)\.js$", re.IGNORECASE)

KNOWN_PATTERNS = (
    "boids",
    "cellular automaton",
    "circle packing",
    "differential growth",
    "falling sand",
    "flow field",
    "fractal branching",
    "gravity wells",
    "l system",
    "lissajous",
    "marching squares",
    "phyllotaxis",
    "reaction diffusion",
    "spirograph",
    "strange attractor",
    "truchet tiles",
    "voronoi",
    "wave interference",
)

INDEX_LOCK_REMINDER = (
    " Do not change the design, layout, search or scripts of index.html, "
    "as CLAUDE.md in this folder says."
)

WINDOW_OPEN_WAIT_SECONDS = 1.5
CLAUDE_START_WAIT_SECONDS = 15.0
FOCUS_SETTLE_SECONDS = 0.3
POLL_INTERVAL_SECONDS = 0.5
ARTIFACT_FLUSH_GRACE_SECONDS = 1.5

# Typing cadence intentionally preserved.
KEY_DELAY_MEAN_SECONDS = 0.09
KEY_DELAY_NOISE_SECONDS = 0.04
KEY_DELAY_MIN_SECONDS = 0.02

CYCLE_PAUSE_MEAN_SECONDS = 10.0
CYCLE_PAUSE_NOISE_SECONDS = 3.0
CYCLE_PAUSE_MIN_SECONDS = 5.0

PASS_TIMEOUT_SECONDS = {
    "pass1": 480,
    "pass2": 900,
    "pass3": 600,
}

RENDER_VIEWPORT = {"width": 1280, "height": 800}
EARLY_CAPTURE_SECONDS = 1.2
LATE_CAPTURE_SECONDS = 3.8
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


def claude_command(
    session_id: str,
    model: str = MODEL,
    effort: str = EFFORT,
    tools: str | None = None,
) -> str:
    """Interactive Claude Code launch command with strict MCP isolation and scoped tools."""
    parts = [
        "claude",
        "--dangerously-skip-permissions",
        "--strict-mcp-config",
        "--disable-slash-commands",
        f"--model {model}",
        f"--effort {effort}",
    ]
    if tools:
        parts.append(f"--tools {tools}")
    parts.append(f"--session-id {session_id}")
    command = " ".join(parts)
    if SAFE_COMMAND_PATTERN.fullmatch(command) is None:
        bad = sorted({ch for ch in command if not SAFE_COMMAND_PATTERN.fullmatch(ch)})
        raise ValueError(f"Unsafe characters in claude command: {bad!r}")
    return command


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
    """Read existing titles, slugs, and pattern counts from `index.html` for Pass 1 freshness."""
    index_path = project_dir / "index.html"
    if not index_path.exists():
        return {"piece_count": 0, "patterns": {}, "titles": [], "slugs": []}
    text = index_path.read_text(encoding="utf-8", errors="replace")
    pattern_counts: dict[str, int] = {}
    slugs: list[str] = []
    for raw_patterns, slug in CARD_PATTERN.findall(text):
        slugs.append(slug)
        for pat in raw_patterns.split(","):
            name = pat.strip().lower()
            if name:
                pattern_counts[name] = pattern_counts.get(name, 0) + 1
    titles = [
        html.unescape(re.sub(r"\s+", " ", raw).strip())
        for raw in CARD_TITLE_PATTERN.findall(text)
    ]
    pieces_dir = project_dir / "pieces"
    if pieces_dir.exists():
        file_slugs = {p.stem for p in pieces_dir.glob("*.html")}
        slugs = sorted(set(slugs) | file_slugs)
    else:
        slugs = sorted(set(slugs))
    return {
        "piece_count": len(titles),
        "patterns": dict(sorted(pattern_counts.items(), key=lambda kv: (-kv[1], kv[0]))),
        "titles": titles,
        "slugs": slugs,
    }


def find_gallery_edit_anchors(project_dir: Path) -> dict[str, str]:
    """Locate the exact line ranges in `index.html` and `styles.css` so Pass 3 avoids full scans."""
    index_hint = "Read the end of `<ul class=\"grid\">` in `index.html`."
    index_path = project_dir / "index.html"
    if index_path.exists():
        lines = index_path.read_text(encoding="utf-8", errors="replace").splitlines()
        for idx, line in enumerate(lines, 1):
            if "</ul>" in line:
                start = max(1, idx - 12)
                end = min(len(lines), idx + 3)
                index_hint = f"Read ONLY lines {start}-{end} of `index.html` (closing `</ul>` is at line {idx})."
                break

    styles_hint = "Read the last `.art-*` rule near the end of `styles.css`."
    styles_path = project_dir / "styles.css"
    if styles_path.exists():
        lines = styles_path.read_text(encoding="utf-8", errors="replace").splitlines()
        last_art_line = None
        for idx, line in enumerate(lines, 1):
            if line.lstrip().startswith(".art-"):
                last_art_line = idx
        if last_art_line is not None:
            start = max(1, last_art_line - 4)
            end = min(len(lines), last_art_line + 14)
            styles_hint = (
                f"Read ONLY lines {start}-{end} of `styles.css` "
                f"(last `.art-*` rule starts at line {last_art_line})."
            )

    return {"index_hint": index_hint, "styles_hint": styles_hint}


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
    """Validate `threepass/manifest.json` and verify all 3 variation HTML files exist."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("manifest.json must be a JSON object")
    shared_js = data.get("shared_js")
    if shared_js:
        if not isinstance(shared_js, str) or "/" in shared_js or "\\" in shared_js:
            raise ValueError(f"Invalid shared_js filename: {shared_js!r}")
        shared_file = staging_dir / shared_js
        if not shared_file.exists() or shared_file.stat().st_size < 50:
            raise ValueError(f"Missing or empty shared_js: {shared_file.name}")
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
        cleaned_src = src.strip()
        if TEMP_SCRIPT_NAME_PATTERN.fullmatch(cleaned_src):
            raise ValueError(
                f"pieces/{slug}.html still references temporary candidate script {src!r}"
            )
        if not cleaned_src.startswith(("http://", "https://", "../")):
            script_path = piece_html.parent / cleaned_src
            if not script_path.exists():
                raise ValueError(f"Referenced local script missing: pieces/{cleaned_src}")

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
    """Write a self-contained, fast Pass 1 brief to `threepass/brief1.md`."""
    summary = summarize_existing_gallery(project_dir)
    pattern_lines = ", ".join(
        f"{name} ({count})" for name, count in summary["patterns"].items()
    ) or "(none yet)"
    known_patterns = ", ".join(KNOWN_PATTERNS)
    titles_block = " | ".join(summary["titles"]) or "(none yet)"
    recent_titles = "\n".join(f"- {title}" for title in summary["titles"][-20:]) or "- (none yet)"
    brief = f"""# Pass 1 — Quick Original Concept & 3 Close Variations

> **FAST-PASS RULE:** Everything about the existing gallery is included below.
> Do **NOT** inspect other files or browse the repository. Read this brief, design
> the concept + 3 close variations, write `threepass/idea.json` in a single `Write`
> call, and stop immediately.

You are designing ONE extraordinary, museum-grade 2D HTML5 Canvas generative art
piece for this gallery, planned as **3 close variations** (`var1`, `var2`, `var3`)
of the exact same visual universe.

## Existing Gallery Snapshot ({summary["piece_count"]} pieces)
**Standard pattern names (reuse when applicable, or introduce a clean 1-3 word lowercase name):**
{known_patterns}

**Current pattern counts (favor under-explored techniques or surprising syntheses):**
{pattern_lines}

**Most recent 20 titles (do NOT echo these concepts or phrasings):**
{recent_titles}

**All existing titles (do NOT duplicate any concept or slug):**
{titles_block}

## Creative Direction
1. Invent ONE bold, deeply immersive, hypnotic 2D Canvas visual system on a dark
   gallery ground that looks vivid by `t = {EARLY_CAPTURE_SECONDS:.1f}s` and richly
   developed by `t = {LATE_CAPTURE_SECONDS:.1f}s`.
2. The 3 variations (`var1`, `var2`, `var3`) MUST be **close variations** sharing ONE
   core mathematical/physical engine and cohesive palette family — NOT 3 unrelated ideas.
3. Make each of the 3 variations shift a bold, immediately visible axis so they read
   as unmistakable siblings side by side in a 3-up screenshot sheet:
   - `var1`: balanced baseline composition & luminous atmosphere
   - `var2`: bolder structural geometry / density / trail persistence shift
   - `var3`: distinct harmonic rhythm, depth layering, or mineral/ember accent emphasis
4. Keep `shared_architecture` crisp and implementable in ~220–320 lines of fast 2D Canvas JS.
5. Do NOT edit `pieces/`, `index.html`, or `styles.css` in this pass.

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
  "concept_summary": "2 to 3 sentences describing the visual world and why it is immersive.",
  "shared_architecture": "Concrete math, simulation, layering, color, and animation loop shared by all 3 variations.",
  "variations": [
    {{
      "id": "var1",
      "subtitle": "Short evocative variation subtitle",
      "focus": "Exact visual/rhythmic axis var1 explores",
      "parameters": "Concrete numeric/structural parameters distinguishing var1"
    }},
    {{ "id": "var2", "subtitle": "...", "focus": "...", "parameters": "..." }},
    {{ "id": "var3", "subtitle": "...", "focus": "...", "parameters": "..." }}
  ]
}}
```

Rules for JSON fields:
- `slug`: lowercase ASCII letters, digits, and single hyphens only (`a-z0-9-`), must not match any existing piece.
- `patterns`: 1 or 2 lowercase pattern names (`a-z0-9` and spaces only, no hyphens).
- `technique`, `mood`, `palette`: plain English using ONLY letters, digits, spaces, and commas (no hyphens, colons, apostrophes, or quotes).
- `variations`: MUST have **exactly 3** entries with ids `var1`, `var2`, `var3` in order.
"""
    brief_path = staging_dir / "brief1.md"
    brief_path.write_text(brief, encoding="utf-8", newline="\n")
    return brief_path


def write_pass2_brief(staging_dir: Path) -> Path:
    """Write a self-contained, fast Pass 2 implementation brief for Opus high."""
    brief = f"""# Pass 2 — Fast Implementation of 3 Close Variations (Opus High)

> **FAST-PASS RULE:** Everything you need about the gallery HTML structure, CSS
> classes, and `shared.js` API is included below. Do **NOT** read `shared.js`,
> `styles.css`, `index.html`, or other files in `pieces/`. Read ONLY
> `threepass/idea.json`, then write the 3 variations directly and finish immediately.
> Headless Chromium will automatically render and verify all 3 right after this pass.

## Recommended Fast Architecture (Shared Engine + 3 Thin Wrappers)
Write **4 code files + `manifest.json`** inside `threepass/`:
1. `threepass/engine.js` — ONE clean, fast (~220–350 line) 2D Canvas engine that reads
   `window.VARIATION_CONFIG` and runs via `Gallery.animate(...)`.
2. `threepass/var1.html`, `threepass/var2.html`, `threepass/var3.html` — THREE thin
   HTML pages, each setting its own `window.VARIATION_CONFIG = {{ ... }}` inline and
   loading `<script src="../shared.js"></script>` + `<script src="engine.js"></script>`.
3. `threepass/manifest.json` — written **LAST**.

(You may alternatively write self-contained `var1.html`..`var3.html` with inline JS or
`var1.js`..`var3.js`, as long as every file lives inside `threepass/`.)

## Exact Gallery HTML Skeleton (same depth as `pieces/<slug>.html`)
```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Title of the Work</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../styles.css">
</head>
<body class="piece-page">
  <header class="piece-header">
    <a class="back" href="../index.html">&larr; Gallery</a>
    <h1>Title of the Work</h1>
  </header>
  <p class="piece-statement">One or two concise sentences describing the piece and pointer interaction.</p>

  <canvas class="piece-canvas" aria-label="Short visual description of the canvas"></canvas>
  <div class="grain-overlay" aria-hidden="true"></div>

  <script src="../shared.js"></script>
  <script>
    window.VARIATION_CONFIG = {{ /* variation-specific numeric & palette parameters */ }};
  </script>
  <script src="engine.js"></script>
</body>
</html>
```

## Compact `../shared.js` (`window.Gallery`) API Cheatsheet
- `Gallery.animate({{ canvas, setup(ctx, size), draw(ctx, size, dt, time), cycle: 0 }})`:
  Handles HiDPI `devicePixelRatio` scaling (drawing is in CSS pixels `size.width x size.height`),
  resize, fade-in, pause (`Space`), and `?preview` / `is-preview` / `is-thumb` modes automatically.
  Set `cycle: 0` for endless pieces, or a positive seconds number / `done()` function for pieces
  that gently restart.
- `Gallery.createRandom(seed)` -> `{{ next(), range(min, max), pick(arr) }}` (seeded mulberry32 PRNG).
- `Gallery.seedFromUrl(defaultSeed)` -> integer seed from `?seed=...` or default.
- `Gallery.createNoise(seed)` / `Gallery.createLayeredNoise(seed, octaves)` -> smooth 2D value/fBm noise.
- `Gallery.trackWindowPointer(canvas)` -> `{{ x, y, active, down }}` in CSS pixels.
- `Gallery.fillBackground(ctx, size, color)`, `Gallery.fillRadialGlow(ctx, x, y, r, inner, outer)`.
- `Gallery.createPixelBuffer(w, h)` / `Gallery.drawStretched(ctx, buf, size)` for fast offscreen fields.
- `Gallery.TAU` (`Math.PI * 2`), `Gallery.mix(a, b, t)`, `Gallery.wrap(v, max)`.
- Keyboard shortcuts: `shared.js` handles `Space` pause; optional `R` (reseed) / `S` (save PNG) welcome.

## Craft & Speed Requirements
1. **Plain HTML, CSS, and 2D Canvas API** — zero external JS libraries, no build step.
2. **Immediate visual richness**: pre-warm/pre-roll the simulation in `setup()` if needed so the
   canvas is already luminous, structured, and unmistakably alive at `t = {EARLY_CAPTURE_SECONDS:.1f}s`
   and evolves clearly by `t = {LATE_CAPTURE_SECONDS:.1f}s` (smooth 60fps, never blank, never clipped to white/black).
3. **Unmistakable close-variation contrast**: all 3 must visibly differ in the 3-up contact sheet
   (composition/density, trail/glow depth, rhythm/accent) while clearly sharing one artistic universe.
4. **Zero console errors, zero uncaught exceptions, clean `?preview` support.**
5. **Do NOT touch `pieces/`, `index.html`, `styles.css`, or `shared.js` in Pass 2.**

## Required Final File: `threepass/manifest.json`
Write `threepass/manifest.json` **LAST**, after all 3 variations are saved:

```json
{{
  "shared_js": "engine.js",
  "variations": [
    {{ "id": "var1", "html": "var1.html", "js": null, "subtitle": "Short subtitle", "notes": "Key traits" }},
    {{ "id": "var2", "html": "var2.html", "js": null, "subtitle": "Short subtitle", "notes": "Key traits" }},
    {{ "id": "var3", "html": "var3.html", "js": null, "subtitle": "Short subtitle", "notes": "Key traits" }}
  ]
}}
```

- List all 3 variations in order `var1`, `var2`, `var3`.
- Set `"shared_js": null` if not using `engine.js`, and `"js": "varN.js"` if using per-variation JS files.
"""
    brief_path = staging_dir / "brief2.md"
    brief_path.write_text(brief, encoding="utf-8", newline="\n")
    return brief_path


def write_pass3_brief(
    staging_dir: Path,
    project_dir: Path,
    idea: dict[str, Any],
    render_report: dict[str, Any],
    manifest: dict[str, Any] | None = None,
) -> Path:
    """Write focused Pass 3 visual judging & promotion instructions to `threepass/brief3.md`."""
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
    anchors = find_gallery_edit_anchors(project_dir)
    shared_js_note = ""
    if manifest and manifest.get("shared_js"):
        shared_js_note = (
            f"\n- Note: Pass 2 used shared script `threepass/{manifest['shared_js']}`. "
            f"Combine the winning variation's config and `threepass/{manifest['shared_js']}` "
            "into ONE self-contained `pieces/<slug>.js` (no reference to `engine.js` or `threepass/`)."
        )
    brief = f"""# Pass 3 — Visual Screenshot Evaluation & Promotion (3 Variations)

> **FAST-PASS RULE:** All 3 variations have already been rendered below, and the
> runner will smoke-test the promoted piece and delete `threepass/` automatically
> after this pass. Do **NOT** delete files in `threepass/` yourself, and do **NOT**
> scan unrelated files in the repo. Follow Steps 1–4 directly and finish quickly.

All 3 close variations were rendered in headless Chromium at `1280x800` at
`t = {render_report.get('early_seconds', EARLY_CAPTURE_SECONDS):.1f}s` (early) and
`t = {render_report.get('late_seconds', LATE_CAPTURE_SECONDS):.1f}s` (developed).

## Render Diagnostics (`threepass/renders/report.json`)
| ID | Subtitle | Status | Metrics | Full-Res Frames |
|---|---|---|---|---|
{table}

## Step 1 — Visually Inspect the Screenshots
1. Use `Read` on `threepass/renders/sheet.png` (all 3 variations side by side).
2. Disqualify any variation with runtime errors, blank canvas, or frozen motion (unless all failed).
3. Use `Read` on the full-resolution `late.png` (and `early.png` where helpful) of the
   candidates to compare depth, composition, luminosity, and motion evolution.

## Step 2 — Choose the SINGLE Most Immersive Art Piece of the 3
Evaluate on:
- **Spatial depth & immersion**: pulls the viewer into a living world worth staring at.
- **Motion evolution**: alive, balanced, and hypnotic from early to late frame.
- **Composition & luminosity**: wall-worthy framing, refined contrast, zero muddiness.
- **Technical cleanliness**: zero errors, crisp HiDPI rendering, smooth `?preview` support.

## Step 3 — Promote ONLY the Single Winner into the Gallery
1. Choose slug `{idea["slug"]}` (or refine if needed; lowercase `a-z0-9-`, no collision in `pieces/`).
2. `Read` the winning variation's source file(s) in `threepass/` and use `Write` to create
   `pieces/<slug>.html` and `pieces/<slug>.js` (or inline script).{shared_js_note}
   - Never leave any reference to `threepass/`, `engine.js`, or `var1`..`var3` in `pieces/<slug>.html`.
   - Fix any tiny visual or resize defect you spotted during inspection if warranted.
3. Append ONE card right before `</ul>` in `index.html`:
   - {anchors["index_hint"]}
   - Use this exact card format (NO static `<iframe>` inside `.card-art`, NO other edits):
```html
      <li data-patterns="{patterns_attr}">
        <a class="card" href="pieces/<slug>.html">
          <div class="card-art art-<slug>"></div>
          <div class="card-body">
            <h2 class="card-title">{idea["title"]}</h2>
            <p class="card-meta">One concise line describing the piece</p>
          </div>
        </a>
      </li>
```
4. Add ONE `.art-<slug>` preview gradient rule to `styles.css`:
   - {anchors["styles_hint"]}
   - Do NOT change any other rule in `styles.css` or `index.html`.

## Step 4 — Write `threepass/selection.json` LAST
Write `threepass/selection.json` with this exact JSON schema and stop immediately:

```json
{{
  "winner_id": "var1",
  "slug": "{idea["slug"]}",
  "title": "{idea["title"]}",
  "html_path": "pieces/{idea["slug"]}.html",
  "js_path": "pieces/{idea["slug"]}.js",
  "patterns": {json.dumps(idea["patterns"])},
  "rationale": "Concise visual critique explaining why this variation is the single most immersive of the 3.",
  "rankings": [
    {{"id": "var1", "score": 9.2, "note": "brief visual note"}},
    {{"id": "var2", "score": 8.6, "note": "brief visual note"}},
    {{"id": "var3", "score": 8.1, "note": "brief visual note"}}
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
        "Read brief1.md in the threepass folder and quickly design one original "
        "generative art concept with three close variations. Write idea.json in "
        "the threepass folder following brief1.md and stop."
    )
    return assert_safe_prompt(prompt)


def build_pass2_prompt() -> str:
    """Keyboard-layout-safe Pass 2 prompt typed via pyautogui."""
    prompt = (
        "Read brief2.md and idea.json in the threepass folder. Quickly implement "
        "all three close variations as var1.html through var3.html in the "
        "threepass folder using plain HTML, CSS, and 2D canvas with shared.js, "
        "then write manifest.json in the threepass folder and stop."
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
        "Give it the winning design from the three close variations. "
        "Read brief3.md in the threepass folder, inspect the rendered screenshots "
        "of all three variations, promote the single most immersive winner into "
        f"pieces, index.html, and styles.css with data patterns set to {patterns}, "
        "and write selection.json in the threepass folder."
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
  .grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }}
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
    """Render all 3 variations concurrently in headless Playwright and build `sheet.png` + `report.json`."""
    render_started = time.monotonic()
    renders_dir = staging_dir / "renders"
    renders_dir.mkdir(parents=True, exist_ok=True)
    results: list[dict[str, Any]] = []

    with LocalStaticServer(project_dir) as base_url:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            slots: list[dict[str, Any]] = []
            try:
                # Open and navigate all 3 variations concurrently inside separate contexts.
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
                    slot: dict[str, Any] = {
                        "entry": entry,
                        "vid": vid,
                        "context": context,
                        "page": page,
                        "errors": errors,
                        "loaded_at": None,
                        "early_sample": {},
                        "late_sample": {},
                        "failed": False,
                    }
                    try:
                        page.goto(url, wait_until="domcontentloaded", timeout=20000)
                        slot["loaded_at"] = time.monotonic()
                    except Exception as exc:
                        errors.append(f"render exception: {exc}")
                        slot["failed"] = True
                    slots.append(slot)

                # Capture early frames across all 3 pages with one shared elapsed window.
                for slot in slots:
                    if slot["failed"]:
                        continue
                    try:
                        elapsed = time.monotonic() - slot["loaded_at"]
                        remaining_ms = max(0, int((early_seconds - elapsed) * 1000))
                        if remaining_ms > 0:
                            slot["page"].wait_for_timeout(remaining_ms)
                        early_path = renders_dir / f"{slot['vid']}early.png"
                        slot["page"].screenshot(path=str(early_path))
                        slot["early_sample"] = slot["page"].evaluate(_CANVAS_SAMPLE_JS)
                    except Exception as exc:
                        slot["errors"].append(f"render exception: {exc}")
                        slot["failed"] = True

                # Capture developed late frames across all 3 pages in parallel.
                for slot in slots:
                    if slot["failed"]:
                        continue
                    try:
                        elapsed = time.monotonic() - slot["loaded_at"]
                        remaining_ms = max(100, int((late_seconds - elapsed) * 1000))
                        slot["page"].wait_for_timeout(remaining_ms)
                        late_path = renders_dir / f"{slot['vid']}late.png"
                        slot["page"].screenshot(path=str(late_path))
                        slot["late_sample"] = slot["page"].evaluate(_CANVAS_SAMPLE_JS)
                    except Exception as exc:
                        slot["errors"].append(f"render exception: {exc}")
                        slot["failed"] = True

                for slot in slots:
                    entry = slot["entry"]
                    vid = slot["vid"]
                    errors = slot["errors"]
                    if not slot["failed"]:
                        early_sample = slot["early_sample"]
                        late_sample = slot["late_sample"]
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
                    else:
                        early_var = 0.0
                        late_var = 0.0
                        motion_delta = 0.0
                        canvas_blank = True
                        animated = False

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

                for slot in slots:
                    try:
                        slot["context"].close()
                    except Exception:
                        pass
                slots.clear()

                # Build the 3-up visual contact sheet using Playwright (zero extra deps).
                sheet_html_path = renders_dir / "sheet.html"
                sheet_html_path.write_text(_contact_sheet_html(results), encoding="utf-8")
                sheet_ctx = browser.new_context(viewport={"width": 1800, "height": 520})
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
                for slot in slots:
                    try:
                        slot["context"].close()
                    except Exception:
                        pass
                browser.close()

    render_seconds = round(time.monotonic() - render_started, 2)
    report = {
        "viewport": RENDER_VIEWPORT,
        "early_seconds": early_seconds,
        "late_seconds": late_seconds,
        "render_seconds": render_seconds,
        "sheet_image": f"{STAGING_DIR_NAME}/renders/sheet.png",
        "variations": results,
    }
    (renders_dir / "report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return report


def smoke_test_promoted_piece(project_dir: Path, slug: str) -> None:
    """Verify the promoted piece loads cleanly in headless Chromium (full + ?preview) concurrently."""
    with LocalStaticServer(project_dir) as base_url:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            checks: list[dict[str, Any]] = []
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
                    page.goto(
                        f"{base_url}/pieces/{slug}.html{suffix}",
                        wait_until="domcontentloaded",
                        timeout=20000,
                    )
                    checks.append(
                        {
                            "suffix": suffix,
                            "context": context,
                            "page": page,
                            "errors": errors,
                            "loaded_at": time.monotonic(),
                        }
                    )

                for item in checks:
                    elapsed = time.monotonic() - item["loaded_at"]
                    remaining_ms = max(0, int((1.0 - elapsed) * 1000))
                    if remaining_ms > 0:
                        item["page"].wait_for_timeout(remaining_ms)
                    sample = item["page"].evaluate(_CANVAS_SAMPLE_JS)
                    if not sample.get("ok"):
                        item["errors"].append(f"canvas check failed: {sample.get('reason')}")
                    if item["errors"]:
                        raise PassValidationError(
                            f"Promoted piece pieces/{slug}.html{item['suffix']} failed smoke check: "
                            + "; ".join(item["errors"])
                        )
            finally:
                for item in checks:
                    try:
                        item["context"].close()
                    except Exception:
                        pass
                browser.close()


def extract_session_metadata(
    transcript_path: Path,
    session_id: str,
    canonical_fallback: str = CANONICAL_MODEL_FALLBACK,
    default_effort: str = EFFORT,
    elapsed_seconds: float | None = None,
) -> dict[str, Any]:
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
    meta: dict[str, Any] = {
        "model": model or canonical_fallback,
        "effort": effort or default_effort,
        "session": session_id,
        "completed_at": completed_at
        or datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
    }
    if elapsed_seconds is not None:
        meta["elapsed_seconds"] = round(elapsed_seconds, 1)
    return meta


def run_interactive_pass(
    pass_name: str,
    prompt: str,
    expected_artifact: Path,
    validator: Callable[[Path], Any],
    timeout_seconds: int,
    project_dir: Path = PROJECT_DIR,
    transcript_dir: Path = TRANSCRIPT_DIR,
) -> tuple[Any, dict[str, Any]]:
    """Launch one fresh console session via pyautogui using per-pass model/tools and wait."""
    assert_safe_prompt(prompt)
    cfg = PASS_CONFIG[pass_name]
    session_id = str(uuid.uuid4())
    transcript_path = transcript_dir / f"{session_id}.jsonl"
    started_at = time.monotonic()

    print(
        f"[{pass_name}] Opening Claude {cfg['label']} console "
        f"(tools={cfg['tools']}, session {session_id[:8]})..."
    )
    before_hwnd = user32.GetForegroundWindow() if user32 is not None else 0
    proc = subprocess.Popen(
        "cmd.exe", cwd=project_dir, creationflags=subprocess.CREATE_NEW_CONSOLE
    )
    time.sleep(WINDOW_OPEN_WAIT_SECONDS)
    claude_window = wait_for_new_console_window(before_hwnd)

    try:
        if not focus_window(claude_window):
            raise ThreePassError(f"[{pass_name}] Could not focus newly opened console window.")
        type_line(
            claude_command(
                session_id,
                model=cfg["model"],
                effort=cfg["effort"],
                tools=cfg["tools"],
            )
        )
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
                        elapsed = time.monotonic() - started_at
                        return validated, extract_session_metadata(
                            transcript_path,
                            session_id,
                            canonical_fallback=cfg["canonical_fallback"],
                            default_effort=cfg["effort"],
                            elapsed_seconds=elapsed,
                        )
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
    """Remove the entire staging directory (including all non-winning variations)."""
    if staging_dir.exists():
        shutil.rmtree(staging_dir)


def run_cycle(
    project_dir: Path = PROJECT_DIR,
    transcript_dir: Path = TRANSCRIPT_DIR,
    do_sync: bool = True,
    state_file: Path = STATE_FILE,
    provenance_file: Path = PROVENANCE_FILE,
) -> dict[str, Any]:
    """Execute one fast 3-pass cycle: Fable Idea -> Opus 3 Variations -> Render -> Fable Eval -> Sync."""
    cycle_started = time.monotonic()
    project_dir.mkdir(exist_ok=True)
    staging_dir = project_dir / STAGING_DIR_NAME
    cleanup_staging(staging_dir)
    staging_dir.mkdir(parents=True, exist_ok=True)

    index_path = project_dir / "index.html"
    existing_index = index_path.read_text(encoding="utf-8", errors="replace") if index_path.exists() else ""
    existing_slugs = {slug for _patterns, slug in CARD_PATTERN.findall(existing_index)}

    # Pass 1: Quick Idea + 3 close variation briefs (Fable 5.2 high)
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
    print(
        f"[pass1] Idea ready in {pass1_meta.get('elapsed_seconds', 0):.1f}s: "
        f"{idea['title']} ({idea['slug']})"
    )

    # Pass 2: Implement 3 close variations fast (Opus 5.5 high)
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
    print(
        f"[pass2] Implemented {VARIATION_COUNT} close variations in "
        f"{pass2_meta.get('elapsed_seconds', 0):.1f}s ({pass2_meta['model']})."
    )

    # Render all 3 variations concurrently in headless Playwright for Pass 3 screenshot evaluation
    print(f"[render] Rendering {VARIATION_COUNT} variations in parallel in headless Chromium...")
    report = render_candidates(project_dir, staging_dir, manifest)
    ok_count = sum(
        1
        for item in report["variations"]
        if not item["errors"] and not item["canvas_blank"]
    )
    print(
        f"[render] Rendered {VARIATION_COUNT} variations ({ok_count}/{VARIATION_COUNT} clean) "
        f"in {report.get('render_seconds', 0):.1f}s -> threepass/renders/sheet.png"
    )

    # Pass 3: Visually evaluate screenshots, promote the single winner (Fable 5.2 high)
    write_pass3_brief(staging_dir, project_dir, idea, report, manifest=manifest)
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
        f"[pass3] Selected {selection['winner_id']} in {pass3_meta.get('elapsed_seconds', 0):.1f}s "
        f"-> pieces/{selection['slug']}.html ({selection['title']})"
    )

    # Verify the promoted winner renders cleanly in Playwright before deleting staging
    smoke_test_promoted_piece(project_dir, selection["slug"])

    cycle_seconds = round(time.monotonic() - cycle_started, 1)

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
            "render_seconds": report.get("render_seconds"),
            "cycle_seconds": cycle_seconds,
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
            "implementation_model": pass2_meta["model"],
            "effort": pass3_meta["effort"],
            "variations": VARIATION_COUNT,
            "cycle_seconds": cycle_seconds,
            "workflow": WORKFLOW_NAME,
            "rationale": selection["rationale"],
        }
    )
    save_state(state, state_file)

    if do_sync:
        print(
            f"[sync] Mirroring gallery and syncing after 3-pass cycle "
            f"{state['cycles_completed']} ({cycle_seconds:.1f}s total)..."
        )
        sync(state["cycles_completed"])

    return selection


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Fast three-pass generative art builder via pyautogui "
            "(Pass 1 Fable high -> Pass 2 Opus high x3 variations -> Pass 3 Fable high visual eval)."
        )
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
