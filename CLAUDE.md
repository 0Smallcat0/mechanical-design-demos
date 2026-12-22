# mechanical-design-demos

- No drive-by refactors, renames or cleanups: change only what the task needs. Review the diff, not only the summary.
- Owner decision, 2026-11-11, his word: 「拿掉」. `robot-arm-planning/`, `inverted-pendulum-control/` and `mobile-robot-localization/` are not listed on the home page or in README.md. Their files stay and direct URLs work; being unlinked is intended, not an audit finding. (Commit a10cbb6 put them back on 2026-12-12 by mistake; removed again 2026-12-22.) `scripts/smoke_check.py` fails if either file links to them.
- Done means you actually ran the tests or opened the page and looked at it. A run that executes nothing (zero tests matched, page never opened) is not evidence.
- Pages under `*/live.html` and `*/index.html` open straight from disk or GitHub Pages; check them in a browser (console clean) before saying done.
- Tests: `cd mobile-robot-localization && npm test`; `node robot-arm-planning/tests/test.mjs`; multi-viewport browser smoke test: `python -X utf8 scripts/smoke_check.py` (desktop 1280x720 + mobile 390x844, checks console/page errors, broken images, overflow, interactive clicks).
- New interactive component or layout (dialog, popover, tabs, carousel, scroll effect): first `npx --yes modern-web-guidance@latest search "<feature>"`, then `retrieve <id>` and read the saved guide in full.
- 3D / engineering-sheet engineering guards (from `Moh4696/inkworks-skill` MIT + `Nyxera0x/simulator` + `ZacharyZhang` DESIGN.md):
  - White/light-background 3D scenes: prefer `THREE.NeutralToneMapping` over `ACESFilmicToneMapping` (ACES pulls light tones grey), keep solid part colors no darker than `#8f98a7` so parts don't read as black holes, and use normal blending (not additive) for sprites/sparks.
  - Labels & framing: compute callout positions per frame (project anchors → split left/right columns → push apart by fixed gap inside free viewport), center camera in free region with `camera.setViewOffset`, size `view.box` to cover full stroke/travel at both cycle ends, and pass explicit `dir` to `jumpTo(target, dir)` so stepping back never jumps forward across cycle wrap.
  - Motion & verification: advance particles/accumulators by `deltaTheta` (never wall clock), check OBB/part intersections across full motion cycle, and verify actual rendered viewport (never trust computed CSS alone).
