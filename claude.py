"""Opens cmd in the project folder, starts Claude Code on Sonnet, and types
art-building tasks for it with noisy key timing. Every IDEA_REFRESH_EVERY_TASKS
tasks it asks Fable, through a headless Claude call, for new prompt ideas and
adds them to the pools the tasks are drawn from. After every task it copies
the gallery into this repository, commits and pushes (see sync.py).

Stop it with Ctrl+C in the launching terminal, or by moving the mouse to a
screen corner (pyautogui fail-safe).
"""

import ctypes
import json
import random
import re
import shutil
import subprocess
import threading
import time
from ctypes import wintypes
from pathlib import Path

import pyautogui

from sync import PROJECT_DIR, sync

CLAUDE_COMMAND = "claude --dangerously-skip-permissions --model sonnet --effort medium"
# Resumes the most recent Claude conversation in the project folder.
CLAUDE_CONTINUE_FLAG = " --continue"

# Kept beside the script, not in the project folder, so Sonnet cannot edit it.
STATE_FILE = Path(__file__).with_name("state.json")
TASKS_SENT_KEY = "tasks_sent"

# Prompt ideas that Fable has added. Separate from STATE_FILE, which is
# rewritten whole on every task.
IDEAS_FILE = Path(__file__).with_name("ideas.json")
# About one Fable call an hour at the task pace below.
IDEA_REFRESH_EVERY_TASKS = 20
IDEA_MODEL = "fable"
IDEA_CALL_TIMEOUT_SECONDS = 300
# Most new entries one Fable call may add to each pool.
IDEA_LIMITS = {"techniques": 6, "themes": 6, "palettes": 4, "refinements": 3}
# Fable's text is typed into a session that skips permission prompts, so an
# idea is kept only when it is plain prose in the characters pyautogui types
# reliably, and short.
IDEA_TEXT_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ,.]*")
PATTERN_NAME_PATTERN = re.compile(r"[a-z0-9]+( [a-z0-9]+)*")
IDEA_MAX_CHARS = {
    "pattern": 40,
    "technique": 120,
    "themes": 80,
    "palettes": 80,
    "refinements": 300,
}

# Prompts use only letters, digits, spaces, commas and periods: pyautogui
# mistypes characters that need AltGr on non-US keyboard layouts.
FOUNDING_TASK = (
    "Start a generative art gallery in this folder. Use plain HTML, CSS and "
    "JavaScript with the canvas API, no build step and no dependencies. "
    "Create index.html as a dark, elegant gallery page with a grid of cards, "
    "one card per art piece, each linking to its own page in a pieces folder. "
    "Create a shared stylesheet and a small shared script with helpers for "
    "seeded randomness, color palettes and an animation loop. "
    "Then build the first piece, a slow flow field of drifting particles. "
    "Write a short README that describes the gallery and how to add a piece."
)

# Each technique is a pattern name and a description. The pattern name goes on
# the card in index.html, where the advanced search filters by it.
TECHNIQUES = [
    ("flow field", "a flow field driven by layered noise"),
    ("fractal branching", "recursive fractal branching"),
    ("reaction diffusion", "a reaction diffusion simulation"),
    ("boids", "a boids flocking simulation"),
    ("voronoi", "a Voronoi diagram that slowly shifts"),
    ("circle packing", "circle packing"),
    ("strange attractor", "a strange attractor drawn point by point"),
    ("lissajous", "Lissajous curves with drifting phases"),
    ("l system", "an L system that grows over time"),
    ("cellular automaton", "a cellular automaton"),
    ("differential growth", "differential growth of a closed line"),
    ("gravity wells", "a particle system pulled by moving gravity wells"),
    ("spirograph", "a spirograph of nested rotating circles"),
    ("wave interference", "wave interference from several moving sources"),
    ("truchet tiles", "truchet tiles that rotate in ripples"),
    ("phyllotaxis", "a phyllotaxis spiral"),
    ("marching squares", "marching squares over a noise field"),
    ("falling sand", "a sand drawing where grains fall and pile up"),
]

THEMES = [
    "a forest at dusk",
    "the deep ocean",
    "a city seen from above at night",
    "a storm gathering",
    "old star charts",
    "moss and lichen on stone",
    "northern lights",
    "ink dropped in water",
    "a coral reef",
    "frost on a window",
    "desert dunes in the wind",
    "a loom weaving cloth",
    "migrating birds",
    "molten glass",
    "rain on a lake",
    "a library of unread books",
]

PALETTES = [
    "deep blues with one warm accent",
    "warm earth tones",
    "black, white and a single red",
    "pastel colors on a pale background",
    "neon colors on near black",
    "muted greens and gold",
    "a sunset gradient from violet to orange",
    "monochrome with fine grain",
]

REFINEMENT_TASKS = [
    "Open every piece in the gallery and read its code. Pick the weakest "
    "one and rework it so it is as beautiful as the best one.",
    "Add mouse and touch interaction to one piece that does not have it yet, "
    "so the art reacts gently to the pointer.",
    "Give every piece a seed shown in the corner, a key to draw a new seed, "
    "and a key to save the canvas as a PNG image.",
    "Check every piece for errors and for slow frame rates. Fix what you "
    "find and make sure every piece fills the window and handles resize.",
    "Add a title and a two sentence artist statement to each piece that "
    "does not have one yet, shown subtly on its page.",
    "Pick two existing pieces and create a new piece that combines their "
    "techniques into something neither does alone. Add it to the gallery, "
    "and list both patterns in the data patterns attribute of its card.",
    "Refactor the shared script so the pieces share more code, without "
    "changing how any piece looks. Update the README.",
]

REFINEMENT_PROBABILITY = 0.3

# Appended to every task. The index page design is locked; CLAUDE.md in the
# project folder holds the full rule and the card format.
INDEX_LOCK_REMINDER = (
    " Do not change the design, layout, search or scripts of index.html, "
    "as CLAUDE.md in this folder says."
)

WINDOW_OPEN_WAIT_SECONDS = 1.5
CLAUDE_START_WAIT_SECONDS = 15.0

KEY_DELAY_MEAN_SECONDS = 0.09
KEY_DELAY_NOISE_SECONDS = 0.04
KEY_DELAY_MIN_SECONDS = 0.02

# About one task every 3 minutes. Claude queues a task typed while Sonnet is
# still working on the previous one.
TASK_PAUSE_MEAN_SECONDS = 180.0
TASK_PAUSE_NOISE_SECONDS = 30.0
TASK_PAUSE_MIN_SECONDS = 90.0

FOCUS_SETTLE_SECONDS = 0.3
SW_RESTORE = 9

# pyautogui's default fixed 0.1 s pause after each call would mask the noise.
pyautogui.PAUSE = 0

user32 = ctypes.WinDLL("user32", use_last_error=True)
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
user32.GetForegroundWindow.restype = wintypes.HWND
user32.SetForegroundWindow.argtypes = [wintypes.HWND]
user32.IsWindow.argtypes = [wintypes.HWND]
user32.IsIconic.argtypes = [wintypes.HWND]
user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
user32.GetWindowThreadProcessId.argtypes = [
    wintypes.HWND,
    ctypes.POINTER(wintypes.DWORD),
]
user32.GetWindowThreadProcessId.restype = wintypes.DWORD
user32.AttachThreadInput.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
kernel32.GetCurrentThreadId.restype = wintypes.DWORD


def noisy_delay(mean: float, noise: float, minimum: float) -> float:
    """Gaussian-distributed delay around `mean`, never below `minimum`."""
    return max(minimum, random.gauss(mean, noise))


def type_line(text: str) -> None:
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


def is_typable(text: object, max_chars: int) -> bool:
    return (
        isinstance(text, str)
        and len(text) <= max_chars
        and IDEA_TEXT_PATTERN.fullmatch(text) is not None
    )


def valid_ideas(raw: object) -> dict:
    """The entries of `raw` that are safe to type; anything else is dropped."""
    ideas = {"techniques": [], "themes": [], "palettes": [], "refinements": []}
    if not isinstance(raw, dict):
        return ideas
    for entry in raw.get("techniques") or []:
        if not isinstance(entry, dict):
            continue
        pattern, technique = entry.get("pattern"), entry.get("technique")
        if (
            isinstance(pattern, str)
            and len(pattern) <= IDEA_MAX_CHARS["pattern"]
            and PATTERN_NAME_PATTERN.fullmatch(pattern)
            and is_typable(technique, IDEA_MAX_CHARS["technique"])
        ):
            ideas["techniques"].append({"pattern": pattern, "technique": technique})
    for pool in ("themes", "palettes", "refinements"):
        for text in raw.get(pool) or []:
            # A refinement that names the index page would break the lock.
            if is_typable(text, IDEA_MAX_CHARS[pool]) and not (
                pool == "refinements" and "index" in text.lower()
            ):
                ideas[pool].append(text)
    return ideas


def load_ideas() -> dict:
    """Ideas Fable added in earlier calls; empty pools when there are none."""
    if not IDEAS_FILE.exists():
        return valid_ideas(None)
    try:
        return valid_ideas(json.loads(IDEAS_FILE.read_text(encoding="utf-8")))
    except (OSError, json.JSONDecodeError) as error:
        # A half-written or hand-edited file must not stop the typing loop.
        print(f"Ignoring unreadable {IDEAS_FILE.name}: {error!r}")
        return valid_ideas(None)


def idea_pools() -> dict:
    """The built-in pools plus the ideas Fable has added."""
    ideas = load_ideas()
    return {
        "techniques": TECHNIQUES
        + [(entry["pattern"], entry["technique"]) for entry in ideas["techniques"]],
        "themes": THEMES + ideas["themes"],
        "palettes": PALETTES + ideas["palettes"],
        "refinements": REFINEMENT_TASKS + ideas["refinements"],
    }


def bullet_list(lines: list) -> str:
    return "\n".join(f"- {line}" for line in lines)


def idea_request(pools: dict) -> str:
    techniques = [
        f"{pattern}: {technique}" for pattern, technique in pools["techniques"]
    ]
    return (
        "You supply prompt ideas for a generative art gallery. A smaller model "
        "builds one canvas piece per prompt, in plain HTML, CSS and JavaScript "
        "with the 2D canvas API, no dependencies. Each prompt combines a "
        "technique, a mood and a palette. Now and then a refinement task is "
        "sent instead, which improves the existing pieces.\n\n"
        "Propose new entries that differ clearly from the existing ones, that "
        "a 2D canvas animation can show well, and that suit a dark, elegant "
        "gallery of slow, wall-worthy pieces.\n\n"
        "Existing techniques, as pattern name and description:\n"
        f"{bullet_list(techniques)}\n\n"
        f"Existing moods:\n{bullet_list(pools['themes'])}\n\n"
        f"Existing palettes:\n{bullet_list(pools['palettes'])}\n\n"
        f"Existing refinement tasks:\n{bullet_list(pools['refinements'])}\n\n"
        "Rules:\n"
        "- Every string uses only letters, digits, spaces, commas and periods. "
        "No hyphens, apostrophes, quotes, colons, brackets or accented letters, "
        "because the text is typed by simulated key presses.\n"
        "- A pattern is a short lowercase name of one to three words. A "
        "technique is one phrase of at most 100 characters.\n"
        "- A mood or a palette is one phrase of at most 60 characters.\n"
        "- A refinement task is one to two sentences, at most 250 characters, "
        "about the pieces or the shared script. It never asks to change the "
        "gallery index page, whose design is locked.\n\n"
        "Reply with one JSON object and nothing else, with at most "
        f"{IDEA_LIMITS['techniques']} techniques, {IDEA_LIMITS['themes']} themes, "
        f"{IDEA_LIMITS['palettes']} palettes and {IDEA_LIMITS['refinements']} "
        "refinements, in this shape:\n"
        '{"techniques": [{"pattern": "...", "technique": "..."}], '
        '"themes": ["..."], "palettes": ["..."], "refinements": ["..."]}'
    )


def ask_fable(prompt: str) -> dict:
    """One headless Claude call on Fable. Returns the JSON object it replies with."""
    claude = shutil.which("claude")
    if claude is None:
        raise FileNotFoundError("claude is not on PATH")
    completed = subprocess.run(
        [
            claude,
            "--print",
            "--model",
            IDEA_MODEL,
            "--output-format",
            "json",
            # A plain text reply: no tools, no MCP servers, no saved session.
            "--tools",
            "",
            "--strict-mcp-config",
            "--no-session-persistence",
        ],
        input=prompt,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=IDEA_CALL_TIMEOUT_SECONDS,
        # Not the project folder: the Sonnet session there is resumed with
        # --continue, which picks the most recent conversation in its folder.
        cwd=Path(__file__).parent,
        creationflags=subprocess.CREATE_NO_WINDOW,
        check=True,
    )
    reply = json.loads(completed.stdout)["result"]
    return json.loads(reply[reply.index("{") : reply.rindex("}") + 1])


def refresh_ideas() -> None:
    """Ask Fable for new ideas and add the valid, new ones to IDEAS_FILE.

    Runs on a background thread. A failed call leaves the pools as they are.
    """
    try:
        pools = idea_pools()
        fresh = valid_ideas(ask_fable(idea_request(pools)))
        stored = load_ideas()
        known_patterns = {pattern for pattern, _ in pools["techniques"]}
        added = 0
        for entry in fresh["techniques"][: IDEA_LIMITS["techniques"]]:
            if entry["pattern"] not in known_patterns:
                known_patterns.add(entry["pattern"])
                stored["techniques"].append(entry)
                added += 1
        for pool in ("themes", "palettes", "refinements"):
            for text in fresh[pool][: IDEA_LIMITS[pool]]:
                if text not in pools[pool]:
                    stored[pool].append(text)
                    added += 1
        IDEAS_FILE.write_text(json.dumps(stored, indent=2), encoding="utf-8")
        print(f"Fable added {added} prompt ideas to {IDEAS_FILE.name}.")
    except Exception as error:  # The typing loop must not stop for this.
        print(f"Could not get new prompt ideas from Fable: {error!r}")


def new_piece_task(pools: dict) -> str:
    pattern, technique = random.choice(pools["techniques"])
    return (
        f"Add a new piece to the gallery. Technique, {technique}. "
        f"Mood, {random.choice(pools['themes'])}. "
        f"Palette, {random.choice(pools['palettes'])}. "
        "Give it a poetic title, put it in its own page in the pieces folder, "
        "make it animate slowly and fill the window, and add its card to "
        "index.html in the existing card format, with the data patterns "
        f"attribute of the card set to {pattern}. "
        "Aim for something a person would hang on a wall."
    )


def next_task() -> str:
    pools = idea_pools()
    if random.random() < REFINEMENT_PROBABILITY:
        task = random.choice(pools["refinements"])
    else:
        task = new_piece_task(pools)
    return task + INDEX_LOCK_REMINDER


def focus_window(window: int) -> bool:
    """Bring `window` to the foreground. Returns whether it now has focus."""
    if user32.GetForegroundWindow() == window:
        return True
    if user32.IsIconic(window):
        user32.ShowWindow(window, SW_RESTORE)
    # Windows only lets a thread set the foreground window while it shares
    # input state with the thread that currently owns the foreground.
    foreground_thread = user32.GetWindowThreadProcessId(
        user32.GetForegroundWindow(), None
    )
    this_thread = kernel32.GetCurrentThreadId()
    user32.AttachThreadInput(this_thread, foreground_thread, True)
    user32.SetForegroundWindow(window)
    user32.AttachThreadInput(this_thread, foreground_thread, False)
    time.sleep(FOCUS_SETTLE_SECONDS)
    return user32.GetForegroundWindow() == window


def load_tasks_sent() -> int:
    """Number of tasks typed in earlier runs; 0 when there is no state yet."""
    if not STATE_FILE.exists():
        return 0
    tasks_sent = json.loads(STATE_FILE.read_text(encoding="utf-8"))[TASKS_SENT_KEY]
    if not isinstance(tasks_sent, int) or tasks_sent < 0:
        raise ValueError(f"Invalid {TASKS_SENT_KEY} in {STATE_FILE}: {tasks_sent!r}")
    return tasks_sent


def save_tasks_sent(tasks_sent: int) -> None:
    STATE_FILE.write_text(json.dumps({TASKS_SENT_KEY: tasks_sent}), encoding="utf-8")


def main() -> None:
    tasks_sent = load_tasks_sent()
    is_resuming = tasks_sent > 0

    PROJECT_DIR.mkdir(exist_ok=True)
    subprocess.Popen(
        "cmd.exe", cwd=PROJECT_DIR, creationflags=subprocess.CREATE_NEW_CONSOLE
    )
    time.sleep(WINDOW_OPEN_WAIT_SECONDS)
    # The new console takes focus when it opens; remember it so later tasks
    # are typed there even if another window has been focused since.
    claude_window = user32.GetForegroundWindow()

    try:
        type_line(CLAUDE_COMMAND + (CLAUDE_CONTINUE_FLAG if is_resuming else ""))
        time.sleep(CLAUDE_START_WAIT_SECONDS)
        # Accepts the folder trust dialog if Claude shows one; otherwise it is
        # an empty prompt, which Claude ignores.
        pyautogui.press("enter")
        time.sleep(WINDOW_OPEN_WAIT_SECONDS)

        task = next_task() if is_resuming else FOUNDING_TASK
        while True:
            if not user32.IsWindow(claude_window):
                print("The Claude window was closed; stopping.")
                return
            if focus_window(claude_window):
                type_line(task)
                tasks_sent += 1
                save_tasks_sent(tasks_sent)
                # Uploads what the earlier tasks produced: copies the gallery
                # into this repository with its metadata, commits and pushes.
                threading.Thread(target=sync, args=(tasks_sent,), daemon=True).start()
                if tasks_sent % IDEA_REFRESH_EVERY_TASKS == 0:
                    threading.Thread(target=refresh_ideas, daemon=True).start()
                task = next_task()
            else:
                print("Could not focus the Claude window; retrying after the pause.")
            time.sleep(
                noisy_delay(
                    TASK_PAUSE_MEAN_SECONDS,
                    TASK_PAUSE_NOISE_SECONDS,
                    TASK_PAUSE_MIN_SECONDS,
                )
            )
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
