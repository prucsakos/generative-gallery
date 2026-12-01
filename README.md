# Generative gallery

A generative art gallery that Claude Sonnet builds piece by piece, and the
script that feeds it prompts.

| Path | What it is |
|---|---|
| `claude.py` | The launcher. Opens a console in `~/coorp-project`, starts Claude Code on Sonnet, and types one art task about every 3 minutes. |
| `ideas.json` | Prompt ideas added by Fable. Created and extended by `claude.py`. |
| `state.json` | Number of tasks typed so far. |
| `gallery/` | Snapshot of the gallery from `~/coorp-project`. Open `gallery/index.html`. |
| `BENCHMARKS.md` | Creativity benchmark comparison of Claude and Gemini 4 models. |

## Run

```
C:\Python314\python.exe C:\Users\akos.prucs\claude\claude.py
```

Stop it with Ctrl+C in the launching terminal, or move the mouse to a screen
corner.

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

## Updating the snapshot

`gallery/` is a copy, not the live folder, so the Sonnet session has no access
to this repository. To refresh it:

```
robocopy C:\Users\akos.prucs\coorp-project C:\Users\akos.prucs\claude\gallery /MIR
```
