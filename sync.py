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
PROVENANCE_FILE = REPO_DIR / "provenance.json"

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
PIECE_MENTION_PATTERN = re.compile(r"pieces/([a-z0-9-]+)\.html")
# Words long enough to say something about a piece.
WORD_PATTERN = re.compile(r"[a-z]{4,}")
TITLE_PATTERN =re.compile(r"<title>(.*?)</title>", re.DOTALL)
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
        ["robocopy", str(PROJECT_DIR), str(SNAPSHOT_DIR), "/MIR", "/XD", ".git", "threepass",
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


def best_waiting(waiting: deque, page: str) -> dict | None:
    """Remove and return the waiting prompt that fits `page` best, if any waits.

    The fit is the number of the prompt's technique, mood and palette words
    that the page uses. The oldest prompt wins a tie.
    """
    if not waiting:
        return None
    page_words = set(WORD_PATTERN.findall(page.lower()))

    def fit(source: dict) -> int:
        parts = PROMPT_PARTS_PATTERN.search(source["prompt"])
        words = WORD_PATTERN.findall(" ".join(parts.groups()).lower()) if parts else []
        return len(page_words.intersection(words))

    best = max(waiting, key=fit)  # max keeps the first of equal items
    waiting.remove(best)
    return best


def piece_origins() -> dict:
    """For each piece the builder wrote: the prompt, the model and the time.

    A piece belongs to a waiting prompt: one that asked for a piece and has not
    produced one yet. When several wait, because prompts were queued, the piece
    goes to the one whose words its page uses most. When none waits, it belongs
    to the latest prompt.

    A piece that was not created with the Write tool gets the prompt that was
    active when a tool call first named its page.
    """
    origins = {}
    mentions = {}
    waiting = deque()
    latest = None
    for transcript in sorted(TRANSCRIPT_DIR.glob("*.jsonl"), key=lambda p: p.stat().st_mtime):
        with transcript.open(encoding="utf-8") as lines:
            for line in lines:
                # Most of the file is tool output; parse only lines that can matter.
                if not (
                    '"type":"user"' in line
                    or '"type": "user"' in line
                    or "queued_command" in line
                    or ('"tool_use"' in line and "pieces" in line)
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
                    if block.get("type") != "tool_use":
                        continue
                    tool_input = block.get("input") or {}
                    match = PIECE_PATH_PATTERN.search(tool_input.get("file_path", ""))
                    is_new_page = (
                        block.get("name") == "Write"
                        and match is not None
                        and match.group(1) not in origins
                    )
                    if is_new_page:
                        source = best_waiting(waiting, tool_input.get("content", "")) or latest
                        names = [match.group(1)]
                        target = origins
                    else:
                        source = waiting[0] if waiting else latest
                        names = PIECE_MENTION_PATTERN.findall(json.dumps(tool_input))
                        target = mentions
                    for name in names:
                        target.setdefault(name, {
                            "model": message.get("model"),
                            "effort": entry.get("effort"),
                            "created_at": entry.get("timestamp"),
                            "prompt": source["prompt"] if source else None,
                            "prompt_sent_at": source["sent_at"] if source else None,
                            "session": entry.get("sessionId"),
                        })
    return {**mentions, **origins}


META_BLOCK_START = "<!-- art-metadata:start -->"
META_BLOCK_END = "<!-- art-metadata:end -->"
META_BLOCK_PATTERN = re.compile(
    r"[ \t]*" + re.escape(META_BLOCK_START) + r".*?" + re.escape(META_BLOCK_END) + r"\r?\n?",
    re.DOTALL,
)


def existing_metadata() -> dict:
    """Previously recorded piece metadata, used as fallback for pieces not in transcripts."""
    if not METADATA_FILE.exists():
        return {}
    try:
        data = json.loads(METADATA_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    pieces = data.get("pieces") if isinstance(data, dict) else None
    return pieces if isinstance(pieces, dict) else {}


def load_provenance(provenance_file: Path | None = None) -> dict:
    """Structured workflow provenance recorded by multi-pass or custom generators."""
    target = provenance_file or PROVENANCE_FILE
    if not target.exists():
        return {}
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    pieces = data.get("pieces") if isinstance(data, dict) else None
    return pieces if isinstance(pieces, dict) else {}


def record_provenance(
    slug: str, entry: dict, provenance_file: Path | None = None
) -> None:
    """Persist workflow provenance for `slug` outside ~/coorp-project."""
    target = provenance_file or PROVENANCE_FILE
    pieces = load_provenance(target)
    pieces[slug] = entry
    payload = json.dumps({"pieces": dict(sorted(pieces.items()))}, indent=2, ensure_ascii=False) + "\n"
    target.write_text(payload, encoding="utf-8", newline="\n")


def infer_workflow(origin: dict, prov: dict, prior: dict, prompt: str | None, mood: str | None) -> str:
    """Determine which workflow created a piece, always returning a non-empty label."""
    if isinstance(prov.get("workflow"), str) and prov["workflow"].strip():
        return prov["workflow"].strip()
    if isinstance(prior.get("workflow"), str) and prior["workflow"].strip():
        return prior["workflow"].strip()
    prompt_text = prompt or ""
    if (
        "eight close variations" in prompt_text.lower()
        or "three close variations" in prompt_text.lower()
        or "brief3.md" in prompt_text.lower()
    ):
        return "three-pass-visual-select"
    if origin:
        return "single-pass-pyautogui"
    mood_text = mood or ""
    if "variation of #24" in mood_text.lower() or "cedula / szekcio" in mood_text.lower():
        return "interactive-variation-studio"
    return "manual"


def render_metadata_tags(record: dict) -> str:
    """Build the HTML `<meta name="art:...">` block for a piece's `<head>`."""
    tags: list[tuple[str, str]] = [
        ("art:model", str(record.get("model") or "unknown")),
        ("art:effort", str(record.get("effort") or "unknown")),
        ("art:workflow", str(record.get("workflow") or "manual")),
    ]
    details = record.get("workflow_details")
    if isinstance(details, dict):
        if details.get("script"):
            tags.append(("art:generator", str(details["script"])))
        if details.get("passes") is not None:
            tags.append(("art:passes", str(details["passes"])))
        if details.get("variations_implemented") is not None:
            tags.append(("art:variations", str(details["variations_implemented"])))
        if details.get("winner_id"):
            tags.append(("art:winner-id", str(details["winner_id"])))
    if record.get("patterns"):
        tags.append(("art:patterns", ", ".join(str(p) for p in record["patterns"])))
    if record.get("created_at"):
        tags.append(("art:created-at", str(record["created_at"])))

    lines = [f"  {META_BLOCK_START}"]
    for name, value in tags:
        lines.append(
            f'  <meta name="{html.escape(name, quote=True)}" content="{html.escape(value, quote=True)}">'
        )
    lines.append(f"  {META_BLOCK_END}")
    return "\n".join(lines) + "\n"


def stamp_piece_metadata_html(html_path: Path, record: dict) -> bool:
    """Idempotently insert or update `<meta name="art:...">` tags in a piece's `<head>`.

    Returns True if the file was modified.
    """
    original = html_path.read_text(encoding="utf-8")
    newline = "\r\n" if "\r\n" in original else "\n"
    block = render_metadata_tags(record).replace("\n", newline)

    cleaned = META_BLOCK_PATTERN.sub("", original)
    title_match = re.search(r"</title>[ \t]*\r?\n?", cleaned, re.IGNORECASE)
    if title_match:
        insert_at = title_match.end()
        if insert_at > 0 and cleaned[insert_at - 1] not in ("\n", "\r"):
            block = newline + block
        updated = cleaned[:insert_at] + block + cleaned[insert_at:]
    else:
        head_match = re.search(r"</head>", cleaned, re.IGNORECASE)
        if not head_match:
            return False
        updated = cleaned[: head_match.start()] + block + cleaned[head_match.start() :]

    if updated == original:
        return False
    html_path.write_text(updated, encoding="utf-8", newline="")
    return True


def stamp_gallery_pieces(gallery_dir: Path, pieces: dict) -> int:
    """Stamp `<meta name="art:...">` tags onto every piece page in `gallery_dir/pieces`."""
    stamped = 0
    for name, record in pieces.items():
        page = gallery_dir / "pieces" / f"{name}.html"
        if page.exists() and stamp_piece_metadata_html(page, record):
            stamped += 1
    return stamped


def build_metadata(source_dir: Path | None = None) -> dict:
    """One record per piece in `source_dir` (default SNAPSHOT_DIR), keyed by file stem."""
    root = source_dir or SNAPSHOT_DIR
    origins = piece_origins()
    previous = existing_metadata()
    provenance = load_provenance()
    index = (root / "index.html").read_text(encoding="utf-8")
    patterns = {
        name: [pattern.strip() for pattern in value.split(",") if pattern.strip()]
        for value, name in CARD_PATTERN.findall(index)
    }
    pieces = {}
    for page in sorted((root / "pieces").glob("*.html")):
        name = page.stem
        title = TITLE_PATTERN.search(page.read_text(encoding="utf-8"))
        origin = origins.get(name, {})
        prior = previous.get(name, {})
        prov = provenance.get(name, {})
        prompt = origin.get("prompt") or prov.get("prompt") or prior.get("prompt")
        parts = PROMPT_PARTS_PATTERN.search(prompt or "")
        mood = parts.group("mood") if parts else (prov.get("mood") or prior.get("mood"))
        workflow = infer_workflow(origin, prov, prior, prompt, mood)
        workflow_details = prov.get("workflow_details") or prior.get("workflow_details")
        pieces[name] = {
            "title": html.unescape(title.group(1).strip()) if title else prior.get("title"),
            "page": f"gallery/pieces/{name}.html",
            "patterns": patterns.get(name, []),
            "model": origin.get("model") or prov.get("model") or prior.get("model") or "unknown",
            "effort": origin.get("effort") or prov.get("effort") or prior.get("effort") or "unknown",
            "workflow": workflow,
            "workflow_details": workflow_details,
            "created_at": origin.get("created_at") or prov.get("created_at") or prior.get("created_at"),
            "prompt": prompt,
            "prompt_sent_at": origin.get("prompt_sent_at") or prov.get("prompt_sent_at") or prior.get("prompt_sent_at"),
            "technique": parts.group("technique") if parts else (prov.get("technique") or prior.get("technique")),
            "mood": mood,
            "palette": parts.group("palette") if parts else (prov.get("palette") or prior.get("palette")),
            "session": origin.get("session") or prov.get("session") or prior.get("session"),
        }
    return {"pieces": pieces}


def sync(tasks_sent: int | None = None) -> None:
    """Stamp piece metadata, mirror gallery, refresh metadata.json, then commit and push."""
    if not sync_lock.acquire(blocking=False):
        return
    try:
        built = build_metadata(PROJECT_DIR)
        stamp_gallery_pieces(PROJECT_DIR, built["pieces"])
        copy_gallery()
        metadata = json.dumps(built, indent=2, ensure_ascii=False) + "\n"
        if not METADATA_FILE.exists() or METADATA_FILE.read_text(encoding="utf-8") != metadata:
            METADATA_FILE.write_text(metadata, encoding="utf-8", newline="\n")
        git("add", "--all")
        if git("status", "--porcelain").stdout.strip():
            pieces = len(built["pieces"])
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
