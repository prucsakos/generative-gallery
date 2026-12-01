# Creativity and art benchmarks: Claude and Gemini 4

Collected 2026-12-01. Every number below was read from the source page on that
day, in a browser; nothing is estimated. "Not listed" means the page has no
row for the model.

## Verdict

- **Most reliable for creative writing: the Creative Writing category of the
  Arena text leaderboard** (arena.ai, formerly LMArena). People vote blind
  between two answers; the page publishes a 95% interval and a vote count for
  every model.
- **Most reliable for visual art: the Design Arena SVG board**
  (designarena.ai). Same method, people vote blind between two generated
  drawings. It measures SVG drawings, not animated canvas art, and it does not
  list Fable 5.2 or Neon.
- Writing: Fable 5.2, Gemini 4 Argon, Opus 5.5, Gemini 4 Carbon and Gemini 4
  Neon cannot be told apart; their intervals overlap. Sonnet 5.5 is clearly
  below that group, and Haiku 5.5 is far below it.
- Visual: Gemini 4 Carbon and Argon are clearly ahead of every Claude model.
  Opus 5.5 and Sonnet 5.5 are close to each other; Haiku 5.5 is about 100
  points below them.

## 1. Arena, Creative Writing (human votes)

Source: https://arena.ai/leaderboard/text/creative-writing, dated Nov 22, 2026,
426 models, 1,508,322 votes. The rating is Elo-style. "Rank range" is the best
and worst rank the interval allows. "Blended price" is the page's own figure,
dollars per million tokens at a 3:1 input to output mix, not a list price.

| Rank (range) | Model (effort setting) | Rating (95% interval) | Votes | Blended price |
|---|---|---|---|---|
| 1 (1-7) | Claude Fable 5.2 (Max) | 1525 (1507-1543) | 1,254 | $32 |
| 2 (1-5) | Gemini 4 Argon (High) | 1521 (1512-1530) | 6,772 | $8 |
| 3 (1-7) | Claude Opus 5.5 (High) | 1518 (1507-1528) | 4,561 | $16 |
| 4 (1-10) | Gemini 4 Carbon (High) | 1518 (1497-1538) | 1,006 | $16 |
| 5 (1-17) | Gemini 4 Neon (xHigh) | 1504 (1485-1522) | 1,226 | $6 |
| 8 (2-30) | Gemini 4 Hydrogen (xHigh) | 1492 (1472-1512) | 1,025 | $6 |
| 32 (18-64) | Claude Sonnet 5.5 (xHigh) | 1461 (1451-1472) | 4,128 | not read |
| 179 (152-206) | Claude Haiku 5.5 (High) | 1359 (1349-1370) | 4,250 | not read |

Reading it:

- Ranks 1 to 5 are a statistical tie. Fable 5.2, Carbon, Neon and Hydrogen
  have about 1,000 to 1,250 votes each, so their intervals are wide.
- Neon reaches that group at $6 against $32 for Fable 5.2.
- The steps inside Claude are large: Opus 5.5 to Sonnet 5.5 is 57 points,
  Sonnet 5.5 to Haiku 5.5 is 102 points. Both gaps are outside the intervals.
- On the overall text board (https://arena.ai/leaderboard/text, same date) the
  order flips: Carbon 1527, Argon 1520, Neon 1512, Opus 5.5 1507,
  Fable 5.2 1502. Claude is relatively stronger at creative writing than
  overall.
- The four Gemini 4 names found are Argon, Carbon, Neon and Hydrogen. No page
  states which is the flagship or the small tier.

## 2. Design Arena, SVG (human votes, visual)

Source: https://www.designarena.ai/leaderboard?section=art&board=svgs, read
Dec 1, 2026, 128 models. Models draw an SVG from a prompt; people pick the
better of two. Elo rating, win rate with its margin.

| Rank | Model | Elo | Win rate |
|---|---|---|---|
| 1 | Arrow 2 Telos (QuiverAI, for reference) | 1538 | 76.4% ±2.5 |
| 3 | Gemini 4 Carbon | 1464 | 70.3% ±3.6 |
| 6 | Gemini 4 Argon | 1388 | 61.8% ±3.3 |
| 7 | Claude Opus 5.5 | 1369 | 54.4% ±2.5 |
| 16 | Claude Sonnet 5.5 | 1344 | 55.0% ±3.5 |
| 18 | Claude Fable 5.1 | 1341 | 56.6% ±2.7 |
| 43 | Claude Haiku 5.5 | 1261 | 45.5% ±3.4 |
| - | Claude Fable 5.2 | not listed | |
| - | Gemini 4 Neon, Gemini 4 Hydrogen | not listed | |

The same site has a "Code Art" board, which would match this gallery's task
(art drawn by code). It is marked "coming soon" and has no data.

## 3. Model-graded writing benchmarks (secondary)

Both are graded by models, not people, so they rank below sections 1 and 2.

**LLM Creative Story-Writing Benchmark**, https://github.com/lechmazur/writing,
updated Nov 17, 2026, 67 models. Each model writes 400 stories of 600 to 800
words from a brief of 10 required elements; other models compare story pairs.
The score is relative strength centered on zero.

| Rank | Model | Score |
|---|---|---|
| 1 | GPT-6.2 Astra (high) | 4.302 |
| 2 | Claude Fable 5.2 (high) | 3.564 |
| 6 | Claude Opus 5.5 (high) | 3.355 |
| 19 | Gemini 4 Carbon (high) | 1.618 |
| 27 | Gemini 4 Argon (high) | 0.454 |
| - | Gemini 4 Neon, Claude Sonnet 5.5, Claude Haiku 5.5 | not listed |

The page does not name its grader models. Fable 5.2 refused 58 of 400 prompts
at first and was scored after three retry rounds.

**EQ-Bench Creative Writing v3**, https://eqbench.com/creative_writing.html,
147 models. 32 prompts, 3 runs each. The Elo judge is Claude Opus 5, which is a
conflict of interest when ranking Claude models.

| Rank | Model | Elo | Rubric score |
|---|---|---|---|
| 1 | gpt-6-astra | 2176.9 | 79.70 |
| 3 | claude-fable-5-1 | 2155.3 | 81.35 |
| 8 | claude-opus-5-5 | 2050.9 | 79.90 |
| 32 | gemini-4-argon | 1757.8 | 77.80 |
| - | Fable 5.2, Sonnet 5.5, Haiku 5.5, Neon, Carbon, Hydrogen | not listed | |

Both agree with Arena that Fable and Opus are at the top. Both place Gemini 4
far lower than human voters do.

## 4. Dropped

Search-result summaries quoted Fable 5.2 at 1511 and Neon at 1521 on Arena
creative writing. The page itself says 1525 and 1504, so those figures were
not used.

## Sources

- https://arena.ai/leaderboard/text/creative-writing
- https://arena.ai/leaderboard/text
- https://www.designarena.ai/leaderboard?section=art&board=svgs
- https://github.com/lechmazur/writing
- https://eqbench.com/creative_writing.html
