"""Copies the gallery into this repository, records how each piece was made,
and commits and pushes the result.

The launcher runs sync() after every task. To run it once by hand:

    C:\\Python314\\python.exe C:\\Users\\akos.prucs\\claude\\sync.py

The metadata comes from the transcript that Claude Code keeps of the builder
session: it holds every prompt, every file the model wrote, and the model that
wrote it. Nothing depends on the builder reporting about itself.
"""

import html
import json
import re
import subprocess
import threading
from collections import deque
from pathlib import Path

PROJECT_DIR = Path.home() / "coorp-project"
REPO_DIR = Path(__file__).parent
SNAPSHOT_DIR = REPO_DIR / "gallery"
METADATA_FILE = REPO_DIR / "metadata.json"

# Claude Code stores a project's transcripts in a folder named after the
# project path, with every character that is not a letter or digit as a dash.
TRANSCRIPT_DIR = (
    Path.home() / ".claude" / "projects" / re.sub(r"[^A-Za-z0-9]", "-", str(PROJECT_DIR))
)

# robocopy exit codes below 8 mean the copy worked.
ROBOCOPY_FAILURE_EXIT_CODE = 8
GIT_TIMEOUT_SECONDS = 120

# A prompt that asks for a piece, as opposed to a refinement of existing ones.
PIECE_PROMPT_PATTERN = re.compile(
    r"Add a new piece|create a new piece|build the first piece", re.IGNORECASE
)
PROMPT_PARTS_PATTERN = re.compile(
    r"Technique, (?P<technique>.+?)\. Mood, (?P<mood>.+?)\. Palette, (?P<palette>.+?)\. Give"
)
PIECE_PATH_PATTERN = re.compile(r"pieces[\\/]+([^\\/]+)\.html$")
TITLE_PATTERN = re.compile(r"<title>(.*?)</title>", re.DOTALL)
CARD_PATTERN = re.compile(
    r'<li data-patterns="([^"]*)">\s*<a class="card" href="pieces/([^"]+)\.html"'
)

# One sync at a time; a sync that would overlap is skipped, the next one
# picks up its changes.
sync_lock = threading.Lock()


def run(command: list, **options) -> subprocess.CompletedProcess:
    return subprocess.run(
        command,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=GIT_TIMEOUT_SECONDS,
        creationflags=subprocess.CREATE_NO_WINDOW,
        **options,
    )


def git(*arguments: str) -> subprocess.CompletedProcess:
    return run(["git", *arguments], cwd=REPO_DIR, check=True)


def copy_gallery() -> None:
    completed = run(
        ["robocopy", str(PROJECT_DIR), str(SNAPSHOT_DIR), "/MIR", "/XD", ".git",
         "/NFL", "/NDL", "/NJH", "/NJS", "/NP"]
    )
    if completed.returncode >= ROBOCOPY_FAILURE_EXIT_CODE:
        raise RuntimeError(f"robocopy failed: {completed.stdout[-500:]}")


def typed_prompt(entry: dict) -> str | None:
    """The prompt text when `entry` is a prompt the user typed, else None."""
    if entry.get("type") == "attachment":
        attachment = entry.get("attachment") or {}
        # A prompt typed while the model was busy arrives as an attachment.
        if attachment.get("type") == "queued_command":
            return attachment.get("prompt")
        return None
    if entry.get("type") != "user" or entry.get("isMeta"):
        return None
    content = entry.get("message", {}).get("content")
    if isinstance(content, list):
        if any(block.get("type") != "text" for block in content):
            return None  # a tool result, not a prompt
        content = " ".join(block["text"] for block in content)
    if not isinstance(content, str) or content.startswith("<"):
        return None  # command output and other generated messages
    return content


def piece_origins() -> dict:
    """For each piece the builder wrote: the prompt, the model and the time.

    A piece belongs to the oldest waiting prompt that asked for a piece and has
    not produced one yet, because queued prompts are worked off in order. When
    no such prompt is waiting, it belongs to the latest prompt.
    """
    origins = {}
    waiting = deque()
    latest = None
    for transcript in sorted(TRANSCRIPT_DIR.glob("*.jsonl"), key=lambda p: p.stat().st_mtime):
        with transcript.open(encoding="utf-8") as lines:
            for line in lines:
                # Most of the file is tool output; parse only lines that can matter.
                if not (
                    '"type":"user"' in line
                    or "queued_command" in line
                    or ('"Write"' in line and "pieces" in line)
                ):
                    continue
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    continue  # the last line can be half written
                prompt = typed_prompt(entry)
                if prompt is not None:
                    latest = {"prompt": prompt, "sent_at": entry.get("timestamp")}
                    if entry.get("type") == "user":
                        # A prompt that starts a turn: the earlier ones are done.
                        waiting.clear()
                    if PIECE_PROMPT_PATTERN.search(prompt):
                        waiting.append(latest)
                    continue
                if entry.get("type") != "assistant":
                    continue
                message = entry.get("message", {})
                for block in message.get("content") or []:
                    if block.get("type") != "tool_use" or block.get("name") != "Write":
                        continue
                    match = PIECE_PATH_PATTERN.search(block["input"].get("file_path", ""))
                    if match is None or match.group(1) in origins:
                        continue
                    source = waiting.popleft() if waiting else latest
                    origins[match.group(1)] = {
                        "model": message.get("model"),
                        "effort": entry.get("effort"),
                        "created_at": entry.get("timestamp"),
                        "prompt": source["prompt"] if source else None,
                        "prompt_sent_at": source["sent_at"] if source else None,
                        "session": entry.get("sessionId"),
                    }
    return origins


def build_metadata() -> dict:
    """One record per piece in the snapshot, keyed by the piece's file name."""
    origins = piece_origins()
    index = (SNAPSHOT_DIR / "index.html").read_text(encoding="utf-8")
    patterns = {
        name: [pattern.strip() for pattern in value.split(",") if pattern.strip()]
        for value, name in CARD_PATTERN.findall(index)
    }
    pieces = {}
    for page in sorted((SNAPSHOT_DIR / "pieces").glob("*.html")):
        name = page.stem
        title = TITLE_PATTERN.search(page.read_text(encoding="utf-8"))
        origin = origins.get(name, {})
        prompt = origin.get("prompt")
        parts = PROMPT_PARTS_PATTERN.search(prompt or "")
        pieces[name] = {
            "title": html.unescape(title.group(1).strip()) if title else None,
            "page": f"gallery/pieces/{name}.html",
            "patterns": patterns.get(name, []),
            "model": origin.get("model"),
            "effort": origin.get("effort"),
            "created_at": origin.get("created_at"),
            "prompt": prompt,
            "prompt_sent_at": origin.get("prompt_sent_at"),
            "technique": parts.group("technique") if parts else None,
            "mood": parts.group("mood") if parts else None,
            "palette": parts.group("palette") if parts else None,
            "session": origin.get("session"),
        }
    return {"pieces": pieces}


def sync(tasks_sent: int | None = None) -> None:
    """Snapshot the gallery, refresh metadata.json, then commit and push."""
    if not sync_lock.acquire(blocking=False):
        return
    try:
        copy_gallery()
        metadata = json.dumps(build_metadata(), indent=2, ensure_ascii=False) + "\n"
        if not METADATA_FILE.exists() or METADATA_FILE.read_text(encoding="utf-8") != metadata:
            METADATA_FILE.write_text(metadata, encoding="utf-8", newline="\n")
        git("add", "--all")
        if git("status", "--porcelain").stdout.strip():
            pieces = len(json.loads(metadata)["pieces"])
            after = f" after task {tasks_sent}" if tasks_sent is not None else ""
            git("commit", "--quiet", "--message", f"Sync gallery{after}: {pieces} pieces")
        # Also sends commits that an earlier, failed push left behind.
        git("push", "--quiet")
        print("Gallery synced and pushed.")
    except Exception as error:  # The typing loop must not stop for this.
        detail = getattr(error, "stderr", "") or ""
        print(f"Could not sync the gallery: {error!r} {detail.strip()[-300:]}")
    finally:
        sync_lock.release()


if __name__ == "__main__":
    sync()
