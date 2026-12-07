#!/usr/bin/env python3
"""Behavioral test suite for the 3-pass Fable 5.2 (high) pipeline and sync.py hardening.

Run:
    C:\\Python314\\python.exe -m unittest tests/test_three_pass.py
"""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

REPO_DIR = Path(__file__).resolve().parent.parent
if str(REPO_DIR) not in sys.path:
    sys.path.insert(0, str(REPO_DIR))

import claude_three_pass as tp
import sync as gallery_sync


def _make_valid_idea(slug: str = "luminous-tidal-loom") -> dict:
    return {
        "title": "Luminous Tidal Loom",
        "slug": slug,
        "patterns": ["wave interference", "moire"],
        "technique": "layered harmonic wave ribbons woven across drifting phase lattices",
        "mood": "bioluminescent tide pool under midnight fog",
        "palette": "obsidian indigo with seafoam silver and pale amber",
        "concept_summary": "Phase-coupled filaments weave undulating interference curtains across deep water.",
        "shared_architecture": "Single 2D canvas with 24 coupled wave oscillators and additive veil trails.",
        "variations": [
            {
                "id": f"var{i}",
                "subtitle": f"Study {i}",
                "focus": f"Variation axis {i}",
                "parameters": f"harmonics={i + 2}, drift={0.1 * i:.2f}",
            }
            for i in range(1, 9)
        ],
    }


def _animated_canvas_html(title: str, hue_offset: int, animated: bool = True, broken: bool = False) -> str:
    if broken:
        body_js = "window.addEventListener('DOMContentLoaded', () => { nonexistentFn(); });"
    elif not animated:
        body_js = f"""
        const c = document.querySelector('canvas');
        c.width = window.innerWidth; c.height = window.innerHeight;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#090c14'; ctx.fillRect(0, 0, c.width, c.height);
        for (let i = 0; i < 12; i++) {{
          ctx.fillStyle = 'hsl(' + ({hue_offset} + i * 15) + ', 75%, 55%)';
          ctx.beginPath(); ctx.arc(100 + i * 90, 360, 40, 0, Math.PI * 2); ctx.fill();
        }}
        """
    else:
        body_js = f"""
        const c = document.querySelector('canvas');
        const ctx = c.getContext('2d');
        function resize() {{ c.width = window.innerWidth; c.height = window.innerHeight; }}
        resize(); window.addEventListener('resize', resize);
        let t = 0;
        function frame() {{
          t += 0.14;
          ctx.fillStyle = '#070a12';
          ctx.fillRect(0, 0, c.width, c.height);
          for (let i = 0; i < 18; i++) {{
            const x = c.width * 0.5 + Math.cos(t + i * 0.45) * (160 + i * 16);
            const y = c.height * 0.5 + Math.sin(t * 1.3 + i * 0.6) * (110 + i * 10);
            ctx.fillStyle = 'hsl(' + (({hue_offset} + i * 14 + t * 40) % 360) + ', 82%, 62%)';
            ctx.beginPath(); ctx.arc(x, y, 28, 0, Math.PI * 2); ctx.fill();
          }}
          requestAnimationFrame(frame);
        }}
        requestAnimationFrame(frame);
        """
    return f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>{title}</title></head>
<body style="margin:0;background:#070a12;overflow:hidden;">
<canvas style="display:block;width:100vw;height:100vh;"></canvas>
<script>{body_js}</script>
</body></html>
"""


class PromptAndModelTests(unittest.TestCase):
    def test_claude_command_pins_fable_high_and_session(self) -> None:
        cmd = tp.claude_command("11111111-2222-3333-4444-555555555555")
        self.assertIn("--model fable", cmd)
        self.assertIn("--effort high", cmd)
        self.assertIn("--session-id 11111111-2222-3333-4444-555555555555", cmd)
        self.assertIn("--dangerously-skip-permissions", cmd)

    def test_all_typed_prompts_are_layout_safe_and_sync_compatible(self) -> None:
        p1 = tp.build_pass1_prompt()
        p2 = tp.build_pass2_prompt()
        noisy_idea = _make_valid_idea()
        noisy_idea["technique"] = "op-art moiré: ribbons (28-echoes) — 'live'!"
        noisy_idea["mood"] = "deep-ocean's glow... at 3:00am"
        noisy_idea["palette"] = "blue/gold & near-black #0a0d14"
        p3 = tp.build_pass3_prompt(noisy_idea)
        pr = tp.build_repair_prompt("idea.json", "Missing field: 'slug' (bad/path)")

        for prompt in (p1, p2, p3, pr):
            self.assertIsNotNone(tp.SAFE_PROMPT_PATTERN.fullmatch(prompt), prompt)

        self.assertIsNotNone(gallery_sync.PIECE_PROMPT_PATTERN.search(p3))
        parts = gallery_sync.PROMPT_PARTS_PATTERN.search(p3)
        self.assertIsNotNone(parts)
        assert parts is not None
        self.assertIn("op art moir", parts.group("technique"))
        self.assertIn("deep ocean", parts.group("mood"))
        self.assertIn("blue gold", parts.group("palette"))

    def test_assert_safe_prompt_rejects_unsafe_characters(self) -> None:
        for bad in ("path/to/file", "non-ascii é", "say 'hello'", "a: b", "flag --x"):
            with self.assertRaises(ValueError):
                tp.assert_safe_prompt(bad)


class ValidationContractTests(unittest.TestCase):
    def test_validate_idea_accepts_valid_and_rejects_invalid(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "pieces").mkdir()
            (root / "pieces" / "existing-piece.html").write_text("<html></html>", encoding="utf-8")

            idea_path = root / "idea.json"
            idea_path.write_text(json.dumps(_make_valid_idea()), encoding="utf-8")
            parsed = tp.validate_idea(idea_path, root)
            self.assertEqual(len(parsed["variations"]), 8)

            # Collision with existing piece slug must fail
            colliding = _make_valid_idea(slug="existing-piece")
            idea_path.write_text(json.dumps(colliding), encoding="utf-8")
            with self.assertRaises(ValueError):
                tp.validate_idea(idea_path, root)

            # Wrong variation count (7 instead of 8) must fail
            short = _make_valid_idea()
            short["variations"] = short["variations"][:7]
            idea_path.write_text(json.dumps(short), encoding="utf-8")
            with self.assertRaises(ValueError):
                tp.validate_idea(idea_path, root)

            # Hyphenated pattern name must fail CLAUDE.md rule
            bad_pat = _make_valid_idea()
            bad_pat["patterns"] = ["wave-interference"]
            idea_path.write_text(json.dumps(bad_pat), encoding="utf-8")
            with self.assertRaises(ValueError):
                tp.validate_idea(idea_path, root)

    def test_validate_manifest_requires_all_eight_files(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            staging = Path(tmp)
            entries = []
            for i in range(1, 9):
                (staging / f"var{i}.html").write_text(_animated_canvas_html(f"V{i}", i * 30), encoding="utf-8")
                entries.append({"id": f"var{i}", "html": f"var{i}.html", "js": None, "subtitle": f"S{i}"})
            manifest_path = staging / "manifest.json"
            manifest_path.write_text(json.dumps({"variations": entries}), encoding="utf-8")
            self.assertEqual(len(tp.validate_manifest(manifest_path, staging)["variations"]), 8)

            # Missing var8.html must fail
            (staging / "var8.html").unlink()
            with self.assertRaises(ValueError):
                tp.validate_manifest(manifest_path, staging)

    def test_validate_selection_enforces_gallery_rules(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "pieces").mkdir()
            (root / "styles.css").write_text(
                ".art-old-piece { background: #111; }\n.art-tidal-loom { background: #123; }\n",
                encoding="utf-8",
            )
            (root / "index.html").write_text(
                """<ul class="grid">
                  <li data-patterns="flow field">
                    <a class="card" href="pieces/old-piece.html"><div class="card-art art-old-piece"></div></a>
                  </li>
                  <li data-patterns="wave interference, moire">
                    <a class="card" href="pieces/tidal-loom.html"><div class="card-art art-tidal-loom"></div></a>
                  </li>
                </ul>""",
                encoding="utf-8",
            )
            (root / "pieces" / "tidal-loom.html").write_text(
                _animated_canvas_html("Tidal Loom", 180), encoding="utf-8"
            )
            sel_path = root / "selection.json"
            sel = {
                "winner_id": "var4",
                "slug": "tidal-loom",
                "title": "Tidal Loom",
                "html_path": "pieces/tidal-loom.html",
                "js_path": None,
                "patterns": ["wave interference", "moire"],
                "rationale": "Deepest layered interference motion.",
            }
            sel_path.write_text(json.dumps(sel), encoding="utf-8")
            validated = tp.validate_selection(sel_path, root, existing_slugs={"old-piece"})
            self.assertEqual(validated["winner_id"], "var4")

            # Static iframe in card must be rejected
            (root / "index.html").write_text(
                """<ul class="grid">
                  <li data-patterns="flow field">
                    <a class="card" href="pieces/old-piece.html"><div class="card-art art-old-piece"></div></a>
                  </li>
                  <li data-patterns="moire">
                    <a class="card" href="pieces/tidal-loom.html"><div class="card-art art-tidal-loom"><iframe src="pieces/tidal-loom.html?preview"></iframe></div></a>
                  </li>
                </ul>""",
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                tp.validate_selection(sel_path, root, existing_slugs={"old-piece"})

            # Stale reference to var4.js inside promoted HTML must be rejected
            (root / "index.html").write_text(
                """<ul class="grid">
                  <li data-patterns="flow field">
                    <a class="card" href="pieces/old-piece.html"><div class="card-art art-old-piece"></div></a>
                  </li>
                  <li data-patterns="moire">
                    <a class="card" href="pieces/tidal-loom.html"><div class="card-art art-tidal-loom"></div></a>
                  </li>
                </ul>""",
                encoding="utf-8",
            )
            (root / "pieces" / "tidal-loom.html").write_text(
                '<!doctype html><html><body><canvas></canvas><script src="var4.js"></script></body></html>' + (" " * 80),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                tp.validate_selection(sel_path, root, existing_slugs={"old-piece"})


class TranscriptWatcherTests(unittest.TestCase):
    def test_transcript_turn_status_tracks_tool_loops_and_repairs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tpath = Path(tmp) / "session.jsonl"
            self.assertEqual(tp.transcript_turn_status(tpath), (0, False))

            lines = [
                json.dumps({"type": "user", "message": {"content": "Pass 1 prompt"}}),
                json.dumps({
                    "type": "assistant",
                    "message": {
                        "stop_reason": "tool_use",
                        "content": [{"type": "tool_use", "name": "Write"}],
                    },
                }),
                json.dumps({
                    "type": "user",
                    "message": {"content": [{"type": "tool_result", "content": "ok"}]},
                }),
            ]
            tpath.write_text("\n".join(lines) + "\n", encoding="utf-8")
            self.assertEqual(tp.transcript_turn_status(tpath), (1, False))

            # Assistant finishes turn + trailing half-written line must be tolerated
            lines.append(
                json.dumps({
                    "type": "assistant",
                    "message": {
                        "stop_reason": "end_turn",
                        "content": [{"type": "text", "text": "Done"}],
                    },
                })
            )
            tpath.write_text("\n".join(lines) + '\n{"type":"system","partial', encoding="utf-8")
            self.assertEqual(tp.transcript_turn_status(tpath), (1, True))

            # Repair nudge starts turn 2 -> incomplete until turn_duration
            lines.append(json.dumps({"type": "user", "message": {"content": "Fix idea.json"}}))
            tpath.write_text("\n".join(lines) + "\n", encoding="utf-8")
            self.assertEqual(tp.transcript_turn_status(tpath), (2, False))

            lines.append(json.dumps({"type": "system", "subtype": "turn_duration"}))
            tpath.write_text("\n".join(lines) + "\n", encoding="utf-8")
            self.assertEqual(tp.transcript_turn_status(tpath), (2, True))


class PlaywrightVisualRenderTests(unittest.TestCase):
    def test_render_candidates_and_smoke_check_real_chromium(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            staging = root / tp.STAGING_DIR_NAME
            staging.mkdir(parents=True)
            (root / "pieces").mkdir()

            entries = []
            for i in range(1, 9):
                html_content = _animated_canvas_html(
                    f"Variation {i}",
                    hue_offset=i * 35,
                    animated=(i != 7),
                    broken=(i == 8),
                )
                (staging / f"var{i}.html").write_text(html_content, encoding="utf-8")
                entries.append(
                    {"id": f"var{i}", "html": f"var{i}.html", "js": None, "subtitle": f"Study {i}"}
                )
            manifest = {"variations": entries}

            report = tp.render_candidates(
                root, staging, manifest, early_seconds=0.35, late_seconds=0.95
            )
            self.assertEqual(len(report["variations"]), 8)
            self.assertTrue((staging / "renders" / "sheet.png").exists())
            self.assertTrue((staging / "renders" / "report.json").exists())

            by_id = {item["id"]: item for item in report["variations"]}
            for i in range(1, 7):
                item = by_id[f"var{i}"]
                self.assertEqual(item["errors"], [], f"var{i} had unexpected errors")
                self.assertFalse(item["canvas_blank"])
                self.assertTrue(item["animated"])
                self.assertTrue((staging / "renders" / f"var{i}early.png").exists())
                self.assertTrue((staging / "renders" / f"var{i}late.png").exists())

            # var7 is drawn once and frozen -> non-blank, zero errors, animated=False
            self.assertEqual(by_id["var7"]["errors"], [])
            self.assertFalse(by_id["var7"]["canvas_blank"])
            self.assertFalse(by_id["var7"]["animated"])

            # var8 throws a JS ReferenceError -> captured in errors
            self.assertTrue(by_id["var8"]["errors"])

            # Smoke test promoted winner: healthy passes, broken fails
            (root / "pieces" / "winner-piece.html").write_text(
                _animated_canvas_html("Winner", 140, animated=True), encoding="utf-8"
            )
            tp.smoke_test_promoted_piece(root, "winner-piece")

            (root / "pieces" / "broken-piece.html").write_text(
                _animated_canvas_html("Broken", 140, broken=True), encoding="utf-8"
            )
            with self.assertRaises(tp.PassValidationError):
                tp.smoke_test_promoted_piece(root, "broken-piece")

            # Cleanup removes staging + all 7 non-winning variations completely
            tp.cleanup_staging(staging)
            self.assertFalse(staging.exists())


class SyncHardeningTests(unittest.TestCase):
    def test_build_metadata_preserves_hand_curated_entries_and_reads_fable_transcript(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            snap = root / "gallery"
            (snap / "pieces").mkdir(parents=True)
            tdir = root / "transcripts"
            tdir.mkdir()
            meta_file = root / "metadata.json"

            # Two pieces: one hand-curated (no transcript), one from Pass 3 Fable 5.2 high
            (snap / "pieces" / "hand-curated.html").write_text(
                "<!doctype html><html><head><title>Hand Curated</title></head><body></body></html>",
                encoding="utf-8",
            )
            (snap / "pieces" / "fable-winner.html").write_text(
                "<!doctype html><html><head><title>Fable Winner</title></head><body></body></html>",
                encoding="utf-8",
            )
            (snap / "index.html").write_text(
                """<ul class="grid">
                  <li data-patterns="strange attractor">
                    <a class="card" href="pieces/hand-curated.html"></a>
                  </li>
                  <li data-patterns="moire, wave interference">
                    <a class="card" href="pieces/fable-winner.html"></a>
                  </li>
                </ul>""",
                encoding="utf-8",
            )
            meta_file.write_text(
                json.dumps(
                    {
                        "pieces": {
                            "hand-curated": {
                                "title": "Hand Curated",
                                "page": "gallery/pieces/hand-curated.html",
                                "patterns": ["strange attractor"],
                                "model": None,
                                "effort": None,
                                "created_at": "2026-12-04T14:25:00.000Z",
                                "prompt": None,
                                "prompt_sent_at": None,
                                "technique": "Hand-crafted Clifford ribbon",
                                "mood": "quiet ink",
                                "palette": "mineral inks on obsidian",
                                "session": None,
                            }
                        }
                    }
                ),
                encoding="utf-8",
            )

            pass3_prompt = tp.build_pass3_prompt(_make_valid_idea(slug="fable-winner"))
            (tdir / "aaaa-bbbb.jsonl").write_text(
                "\n".join(
                    [
                        json.dumps(
                            {
                                "type": "user",
                                "timestamp": "2026-12-07T11:00:00.000Z",
                                "message": {"content": pass3_prompt},
                            }
                        ),
                        json.dumps(
                            {
                                "type": "assistant",
                                "effort": "high",
                                "timestamp": "2026-12-07T11:02:00.000Z",
                                "sessionId": "aaaa-bbbb",
                                "message": {
                                    "model": "claude-fable-5-2",
                                    "content": [
                                        {
                                            "type": "tool_use",
                                            "name": "Write",
                                            "input": {
                                                "file_path": "C:\\Users\\x\\coorp-project\\pieces\\fable-winner.html",
                                                "content": "<html>layered harmonic wave ribbons</html>",
                                            },
                                        }
                                    ],
                                },
                            }
                        ),
                    ]
                )
                + "\n",
                encoding="utf-8",
            )

            with (
                mock.patch.object(gallery_sync, "SNAPSHOT_DIR", snap),
                mock.patch.object(gallery_sync, "TRANSCRIPT_DIR", tdir),
                mock.patch.object(gallery_sync, "METADATA_FILE", meta_file),
                mock.patch.object(gallery_sync, "PROVENANCE_FILE", root / "provenance.json"),
            ):
                built = gallery_sync.build_metadata()["pieces"]

            self.assertEqual(built["hand-curated"]["created_at"], "2026-12-04T14:25:00.000Z")
            self.assertEqual(built["hand-curated"]["technique"], "Hand-crafted Clifford ribbon")
            self.assertEqual(built["hand-curated"]["palette"], "mineral inks on obsidian")
            self.assertEqual(built["hand-curated"]["model"], "unknown")
            self.assertEqual(built["hand-curated"]["workflow"], "manual")

            self.assertEqual(built["fable-winner"]["model"], "claude-fable-5-2")
            self.assertEqual(built["fable-winner"]["effort"], "high")
            self.assertEqual(built["fable-winner"]["workflow"], "three-pass-visual-select")
            self.assertEqual(
                built["fable-winner"]["technique"],
                "layered harmonic wave ribbons woven across drifting phase lattices",
            )
            self.assertEqual(
                built["fable-winner"]["mood"],
                "bioluminescent tide pool under midnight fog",
            )
            self.assertEqual(
                built["fable-winner"]["palette"],
                "obsidian indigo with seafoam silver and pale amber",
            )
            self.assertEqual(built["fable-winner"]["session"], "aaaa-bbbb")

    def test_provenance_and_html_meta_stamping_are_complete_and_idempotent(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            snap = root / "gallery"
            (snap / "pieces").mkdir(parents=True)
            tdir = root / "transcripts"
            tdir.mkdir()
            prov_file = root / "provenance.json"
            meta_file = root / "metadata.json"

            # Extract canonical model/effort from a pass transcript
            pass_t = tdir / "sess-3.jsonl"
            pass_t.write_text(
                json.dumps(
                    {
                        "type": "assistant",
                        "effort": "high",
                        "timestamp": "2026-12-07T12:00:00.000Z",
                        "message": {"model": "claude-fable-5-2", "content": []},
                    }
                )
                + "\n",
                encoding="utf-8",
            )
            extracted = tp.extract_session_metadata(pass_t, "sess-3")
            self.assertEqual(extracted["model"], "claude-fable-5-2")
            self.assertEqual(extracted["effort"], "high")

            # Record full 3-pass provenance
            gallery_sync.record_provenance(
                "velvet-caustics",
                {
                    "model": extracted["model"],
                    "effort": extracted["effort"],
                    "workflow": tp.WORKFLOW_NAME,
                    "workflow_details": {
                        "script": "claude_three_pass.py",
                        "passes": 3,
                        "variations_implemented": 8,
                        "visual_evaluation": "playwright-chromium-1280x800",
                        "winner_id": "var5",
                        "selection_rationale": "Richest depth & 'specular' motion",
                    },
                    "created_at": extracted["completed_at"],
                    "patterns": ["wave interference"],
                },
                prov_file,
            )

            piece_html = snap / "pieces" / "velvet-caustics.html"
            piece_html.write_text(
                '<!doctype html><html lang="en"><head>\n'
                '  <meta charset="utf-8">\n'
                '  <title>Velvet Caustics</title>\n'
                '  <link rel="stylesheet" href="../styles.css">\n'
                '</head><body><canvas></canvas></body></html>\n',
                encoding="utf-8",
            )
            (snap / "index.html").write_text(
                '<ul class="grid"><li data-patterns="wave interference">'
                '<a class="card" href="pieces/velvet-caustics.html"></a></li></ul>',
                encoding="utf-8",
            )

            with (
                mock.patch.object(gallery_sync, "SNAPSHOT_DIR", snap),
                mock.patch.object(gallery_sync, "TRANSCRIPT_DIR", tdir),
                mock.patch.object(gallery_sync, "METADATA_FILE", meta_file),
                mock.patch.object(gallery_sync, "PROVENANCE_FILE", prov_file),
            ):
                built = gallery_sync.build_metadata()["pieces"]

            rec = built["velvet-caustics"]
            self.assertEqual(rec["model"], "claude-fable-5-2")
            self.assertEqual(rec["effort"], "high")
            self.assertEqual(rec["workflow"], "three-pass-visual-select")
            self.assertEqual(rec["workflow_details"]["passes"], 3)
            self.assertEqual(rec["workflow_details"]["variations_implemented"], 8)
            self.assertEqual(rec["workflow_details"]["winner_id"], "var5")

            # First stamp modifies the HTML; second stamp is strictly idempotent
            self.assertTrue(gallery_sync.stamp_piece_metadata_html(piece_html, rec))
            self.assertFalse(gallery_sync.stamp_piece_metadata_html(piece_html, rec))
            stamped_text = piece_html.read_text(encoding="utf-8")
            self.assertIn('<meta name="art:model" content="claude-fable-5-2">', stamped_text)
            self.assertIn('<meta name="art:effort" content="high">', stamped_text)
            self.assertIn('<meta name="art:workflow" content="three-pass-visual-select">', stamped_text)
            self.assertIn('<meta name="art:passes" content="3">', stamped_text)
            self.assertIn('<meta name="art:variations" content="8">', stamped_text)
            self.assertIn('<meta name="art:winner-id" content="var5">', stamped_text)
            self.assertEqual(stamped_text.count("art-metadata:start"), 1)

    def test_copy_gallery_excludes_threepass_staging(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            proj = root / "proj"
            snap = root / "snap"
            (proj / "pieces").mkdir(parents=True)
            (proj / "threepass").mkdir(parents=True)
            (proj / "pieces" / "keep.html").write_text("<html>ok</html>", encoding="utf-8")
            (proj / "threepass" / "var1.html").write_text("<html>temp</html>", encoding="utf-8")

            with (
                mock.patch.object(gallery_sync, "PROJECT_DIR", proj),
                mock.patch.object(gallery_sync, "SNAPSHOT_DIR", snap),
            ):
                gallery_sync.copy_gallery()

            self.assertTrue((snap / "pieces" / "keep.html").exists())
            self.assertFalse((snap / "threepass").exists())


if __name__ == "__main__":
    unittest.main()
