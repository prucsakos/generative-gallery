# Generative gallery

A generative art gallery that Claude Sonnet builds piece by piece, and the
script that feeds it prompts.

**Live gallery:** https://prucsakos.github.io/generative-gallery/gallery/

| Path | What it is |
|---|---|
| `claude.py` | The original single-pass launcher. Opens a console in `~/coorp-project`, starts Claude Code on Sonnet, and types one art task about every 3 minutes. |
| `claude_three_pass.py` | Fast three-pass launcher using the same `pyautogui` console + noisy typing concept: Pass 1 (Fable 5.2 high) invents one concept + 3 close variations, Pass 2 (Opus 5.5 high) implements all 3 fast, Playwright renders all 3 in parallel, Pass 3 (Fable 5.2 high) visually judges the screenshots and promotes only the single most immersive piece, then deletes staging and syncs. |
| `ideas.json` | Prompt ideas added by Fable. Created and extended by `claude.py`. |
| `sync.py` | Copies the gallery here, writes `metadata.json`, commits and pushes. Run by the launcher after every task. |
| `metadata.json` | For each piece: model, effort, workflow, workflow details, prompt, technique, mood, palette, patterns and creation time. |
| `provenance.json` | Per-piece multi-pass workflow provenance written by `claude_three_pass.py` (all 3 pass sessions, model, effort, winner ID, rationale). |
| `state.json` | Number of tasks typed so far. |
| `gallery/` | Snapshot of the gallery from `~/coorp-project`. Open `gallery/index.html`. |
| `BENCHMARKS.md` | Creativity benchmark comparison of Claude and Gemini 4 models. |

## Run

```
C:\Python314\python.exe C:\Users\akos.prucs\claude\claude.py
```

Stop it with Ctrl+C in the launching terminal, or move the mouse to a screen
corner.

## Three-pass launcher (Fable high + Opus high, 3 variations)

`claude_three_pass.py` leaves `claude.py` untouched and keeps the same
`pyautogui` interactive console and noisy typing cadence, optimized for fast
three-pass iterations with strict MCP isolation (`--strict-mcp-config`) and
per-pass scoped tools:

1. **Pass 1 (Quick Idea — Fable 5.2 high):** One `--model fable --effort high`
   call (`--tools Read,Write`) reads the self-contained gallery snapshot in
   `threepass/brief1.md` and designs one original concept + **3 close variations**
   in `~/coorp-project/threepass/idea.json`.
2. **Pass 2 (3 Close Variations — Opus 5.5 high):** One `--model opus --effort high`
   call (`--tools Read,Write,Edit`) rapidly implements all 3 variations
   (`var1.html`..`var3.html`, optionally sharing `engine.js`) using the inline
   gallery API cheatsheet in `threepass/brief2.md` and writes `threepass/manifest.json`.
3. **Parallel Visual Render (Playwright):** Renders all 3 variations concurrently
   in headless Chromium at `1280x800` (early + developed frames), checks for
   runtime errors, blank canvases, and frozen motion, and writes individual PNGs,
   a 3-up contact sheet (`threepass/renders/sheet.png`), and `threepass/renders/report.json`.
4. **Pass 3 (Screenshot Evaluation & Promotion — Fable 5.2 high):** One
   `--model fable --effort high` call (`--tools Read,Write,Edit`) inspects the
   rendered screenshots and diagnostics, picks the single most immersive piece of
   the 3, and promotes only that winner into `pieces/`, `index.html`, and
   `styles.css`. After a concurrent Playwright smoke check on the promoted piece,
   `threepass/` is removed and `sync.py` mirrors and pushes.

Run continuously or for a fixed number of pieces:

```
C:\Python314\python.exe C:\Users\akos.prucs\claude\claude_three_pass.py
C:\Python314\python.exe C:\Users\akos.prucs\claude\claude_three_pass.py --cycles 1
```

## New prompt ideas from Fable

Every 20 tasks (`IDEA_REFRESH_EVERY_TASKS`, about once an hour) the launcher
runs one headless call, `claude --print --model fable`, on a background thread.
Fable sees the current pools and replies with new techniques, moods, palettes
and refinement tasks. Entries that pass the filter are appended to
`ideas.json`, and the next tasks are drawn from the built-in pools plus that
file.

The filter keeps a string only when it is short and made of letters, digits,
spaces, commas and periods, because the text is typed by simulated key presses
into a session that skips permission prompts. A refinement that mentions the
index page is dropped. A failed call changes nothing.

Example: Fable returned `{"pattern": "moire", "technique": "moire patterns from
two fine line grids that rotate slowly against each other"}`. A later task then
reads "Add a new piece to the gallery. Technique, moire patterns from two fine
line grids that rotate slowly against each other. ... with the data patterns
attribute of the card set to moire."

## Locked index page and pattern search

The design of `gallery/index.html` is locked: `CLAUDE.md` in the gallery folder
tells Sonnet to change nothing on it except adding one card, and every task ends
with a reminder. Each card's `<li>` carries `data-patterns`, for example
`data-patterns="boids, marching squares"`. The advanced search on the index
page builds its pattern buttons from those attributes, so a new pattern shows
up without a change to the page.

The same script sorts the cards into categories when the page loads: Swarms and
particles, Curves and lines, Growth and branching, Cells and tilings, Waves and
fields. The cards stay one flat list in the HTML. A card goes to the category
of its first listed pattern that has one, and a pattern that is in no category
appears under "Other techniques". To assign a pattern, add its name to the
`CATEGORIES` list in the script of `~/coorp-project/index.html`.

## Automatic sync, metadata and pushes

After every task it types, the launcher runs `sync()` from `sync.py` on a
background thread. One sync does three things:

1. Mirrors `~/coorp-project` into `gallery/`. It is a copy, not the live
   folder, so the Sonnet session has no access to this repository.
2. Rewrites `metadata.json`, one record per piece.
3. Commits everything that changed as "Sync gallery after task N: M pieces" and
   pushes to `origin/main`. A failed push is retried by the next sync.

To run one sync by hand:

```
C:\Python314\python.exe C:\Users\akos.prucs\claude\sync.py
```

`metadata.json` is built from Claude Code transcripts plus `provenance.json`
(for multi-pass runs) and prior entries. Every piece is also stamped directly in
its HTML `<head>` with idempotent `<meta name="art:...">` tags (`art:model`,
`art:effort`, `art:workflow`, plus `art:generator`, `art:passes`, `art:variations`,
and `art:winner-id` for three-pass pieces) so each piece carries its own
provenance standalone. A record in `metadata.json` looks like this:

```json
"where-the-light-forgets": {
  "title": "Where the Light Forgets Its Way",
  "page": "gallery/pieces/where-the-light-forgets.html",
  "patterns": ["lissajous"],
  "model": "claude-haiku-5-5",
  "effort": "low",
  "workflow": "single-pass-pyautogui",
  "workflow_details": null,
  "created_at": "2026-11-24T14:11:55.416Z",
  "prompt": "Add a new piece to the gallery. Technique, Lissajous curves with drifting phases. Mood, the deep ocean. ...",
  "prompt_sent_at": "2026-11-24T14:11:42.444Z",
  "technique": "Lissajous curves with drifting phases",
  "mood": "the deep ocean",
  "palette": "neon colors on near black",
  "session": "54bf3565-5357-4309-83dd-4894318503f4"
}
```

`model` and `effort` are those of the call that created the piece's page.
`technique`, `mood` and `palette` are empty for a piece that came from a
refinement task, such as one that combines two pieces. When prompts were queued
and several were waiting, a piece is matched to the prompt whose technique,
mood and palette words its page uses most.
