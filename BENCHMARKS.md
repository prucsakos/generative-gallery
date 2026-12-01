# Creativity benchmarks: Claude and Gemini 4

Collected 2026-12-01. Every number below was read from the source page on that
day; nothing is estimated. "Not listed" means the page shows no score for the
model.

## Verdict

- The most reliable public measure is the **Creative Writing category of the
  Arena text leaderboard** (arena.ai, formerly LMArena): blind pairwise votes by
  people, 1,508,322 votes in this category.
- On it, Claude Fable 5.2, Gemini 4 Argon, Claude Opus 5.5 and Gemini 4 Carbon
  sit within 7 points of each other. That is a tie, not a ranking: the page
  shows no confidence intervals and the models run at different effort
  settings.
- Gemini 4 Neon is 21 points under Fable 5.2 at about one fifth of the blended
  price.
- **Claude Haiku 5.5 and Claude Sonnet 5.5 have no creative-writing score** on
  any source checked. They cannot be placed.
- **No reliable benchmark for visual or generative art was found** for these
  models. See the last section.

## 1. Arena, Creative Writing (human votes)

Source: https://arena.ai/leaderboard/text/creative-writing, page dated
Nov 22, 2026, 426 models. Score is an Elo-style rating from blind head-to-head
votes. "Blended price" is the page's own figure, dollars per million tokens at
a 3:1 input to output mix; it is not a list price.

| Rank | Model (effort setting) | Creative Writing | Overall text (rank) | Blended price |
|---|---|---|---|---|
| 1 | Claude Fable 5.2 (Max) | 1,525 | 1,502 (8) | $32 |
| 2 | Gemini 4 Argon (High) | 1,521 | 1,520 (2) | $8 |
| 3 | Claude Opus 5.5 (High) | 1,518 | 1,507 (5) | $16 |
| 4 | Gemini 4 Carbon (High) | 1,518 | 1,527 (1) | $16 |
| 5 | Gemini 4 Neon (xHigh) | 1,504 | 1,512 (3) | $6 |
| 8 | Gemini 4 Hydrogen (xHigh) | 1,492 | not listed | $6 |
| - | Claude Sonnet 5.5 | not listed | not listed | - |
| - | Claude Haiku 5.5 | not listed | not listed | - |

Overall text column: https://arena.ai/leaderboard/text, dated Nov 22, 2026,
9,241,799 votes, 428 models.

Reading it:

- Claude is relatively stronger at creative writing than overall: Fable 5.2 is
  8th overall and 1st in creative writing. The Gemini 4 models are the reverse.
- The four Gemini 4 names found are Argon, Carbon, Neon and Hydrogen. Neither
  page states which is the flagship or the small tier, so they are ordered here
  by score and price only.
- Sonnet 5.5 and Haiku 5.5 exist on the site as model pages, but the fetched
  tables (top 15 with scores) do not include them.

## 2. LLM Creative Story-Writing Benchmark (model-graded)

Source: https://github.com/lechmazur/writing, latest update Nov 17, 2026,
67 models. Each model writes 400 stories of 600 to 800 words from a brief of 10
required elements. Other models compare story pairs; the score is a relative
strength centered on zero, higher is better.

| Rank | Model | Score |
|---|---|---|
| 1 | GPT-6.2 Astra (high) | 4.302 |
| 2 | Claude Fable 5.2 (high) | 3.564 |
| 4 | Claude Fable 5.1 (high) | 3.510 |
| 5 | Claude Opus 5 (xhigh) | 3.443 |
| 6 | Claude Opus 5.5 (high) | 3.355 |
| 19 | Gemini 4 Carbon (high) | 1.618 |
| 27 | Gemini 4 Argon (high) | 0.454 |
| - | Gemini 4 Neon | not listed |
| - | Claude Sonnet 5.5, Claude Haiku 5.5 | not listed |

Weaker evidence than section 1, for three reasons: the judges are models, not
people, and the page does not name them; Fable 5.2 refused 58 of 400 prompts at
first and was scored after three retry rounds; Neon, Sonnet and Haiku are
missing. It agrees with Arena that Fable and Opus lead, and disagrees on
Gemini 4, which it places far lower.

## 3. Not usable

- **EQ-Bench Creative Writing v3** (https://eqbench.com/creative_writing.html):
  the table is filled in by script and could not be read. Its Elo judge is
  Claude Opus 5, which is a conflict of interest for ranking Claude models.
- **Search-result summaries** quoted Fable 5.2 at 1511 and Neon at 1521 on
  Arena creative writing. The page itself says 1,525 and 1,504, so the
  summaries were dropped.

## 4. Visual and generative art

Nothing reliable. What exists measures SVG drawing, not art quality, and no
source could be confirmed first-hand:

- Design Arena SVG board, quoted by an aggregator (modelgrep.com): GPT-6 Astra
  1415, Gemini 4 Carbon 1394, Gemini 4 Argon 1336. No Claude entry was quoted.
- benchmark.ai SVG leaderboard (human preference, updated 2026-10-20): lists
  claude-opus-5.5-thinking in second place.
- SVG-Bench: compiled from providers' own reports.

The closest evidence to this gallery's task is Arena WebDev (building pages
from a prompt), where an aggregator (benchleader.com, 1 Dec 2026) lists Claude
Fable 5.2 (xhigh) first at 1822. That measures web building, not art.
