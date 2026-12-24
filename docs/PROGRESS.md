# Progress

## Release pipeline

A version tag builds and publishes the module. Design: Wiretap's release design of 2026-12-20.

- `.github/workflows/release.yml`: a pushed `v*` tag on a commit of `main` runs lint, the unit tests, the build and
  `check:release`, then stages, zips and publishes `wiretap-lumen.zip` and `module.json` with the version's changelog
  section as notes. A manual run is a dry run: it keeps the zip as an artifact and publishes nothing.
- `scripts/stage-release.mjs` holds the allow-list of shipped files; `scripts/lib/releaseStage.mjs` is the same file
  in Wiretap, wiretap-markup and this repository.
- `module.json`: Foundry 14.370 or later in v14, Wiretap 1.0.0 or later with the manifest address Foundry installs it
  from, and the license address. `CHANGELOG.md` starts with 0.0.1. `.gitattributes` keeps the guide skill at LF.
- Tests: `releaseStage.test.js` and `noPersonalPaths.test.js` (the same files as Wiretap's) and
  `releaseFiles.test.js`.
- Dry run (measured, run 51494751746 on `main` at `d80381b`, started by hand, nothing published): every step passed,
  with 32 unit test files green on Linux. The zip holds 8 files, `module.json` at its root and nothing from `src/`,
  `tests/` or `docs/`.

## M1: lighting add-on

Wiretap numbers this milestone M26. Design: `specs/2026-12-05-wiretap-lumen-m1-lighting-design.md`; plan:
`plans/2026-12-10-wiretap-lumen-m1-lighting.md`. The owner's words are in the run's user's-words file, kept outside
the repository.

Status: complete 2026-12-10. The whole-branch final review approved it with no Critical or Important finding.

### The owner's rulings

- 2026-12-05: light presets torch, candle, lamp, brazier, campfire, fire, magical and generic (no effects), editable in
  the module's settings; mood presets; window daylight from existing window walls; on and off and the darkness range;
  animation effects; the global light; the agent searches a scene for lights and edits them; no automatic light finder.
- 2026-12-10: lumen works without Wiretap Markup; the agent also places lights by its own reading of the map and finds
  windows and their room side by hand; a preset edit leaves placed lights as they are; the agent may save new presets
  with the GM's approval and edit presets on the user's instruction; the approval is option "A": Wiretap adds one
  public ask-the-GM call for add-ons, judged under World changes, so Approve for this turn and the Ask and Always
  settings apply.

### What shipped

- Module `wiretap-lumen` for Foundry v14, requiring Wiretap 0.0.2. Registers on `wiretap.registerTools` (API version
  1): five tools and the guide skill `wiretap-lumen__lumen`. Plain JavaScript, no runtime dependency, no import from
  Wiretap.
- `place_lights`: lights from a preset or `key=value` fields, up to 100 per call, at the level's base elevation, with
  the preset's name in `flags['wiretap-lumen'].preset`; window daylight from a window wall (by view number or id) or a
  segment the agent reads, the room side from the agent's inside point or a one-sided wall's direction.
- `find_lights`: lights with view number, preset, on or off and darkness range, filtered by area, nearness, preset,
  state or animation, in pages within 4,000 bytes with a cursor.
- `edit_lights`: lights by id, view number or filter: on or off, re-apply a preset, move one, set fields, or delete;
  per-light failure rows.
- `set_mood`: the scene's darkness and environment from a mood preset or single values, and the global light.
- `save_preset`: adds or changes a light or mood preset after the GM approves it through Wiretap's
  `ctx.core.approveChange` under World changes; a preset changed in the editor while the GM was asked is `PRESET_STALE`.
- The presets world setting (nine light presets, five moods) and its GM editor window (plain ApplicationV2, no Svelte):
  select, add, duplicate, rename, delete, reset a shipped preset, save the fields. Every preset change of one browser,
  the tool's and the editor's, runs through one queue (`queuePresetChange` in `src/presets/store.js`).
- The guide skill (`skills/wiretap-lumen/SKILL.md` and `reference.md`), each file within 7,600 bytes served.
- The e2e harness: Wiretap's gate sidecar, a recorded and restored world state (the module configuration and five
  settings), prefixed inactive scenes.
- README, this file, TODO, the bug lists and a codebase skill (`wiretap:wiretap-lumen`) in the Wiretap skills plugin.
- In Wiretap (its M26): `ctx.core.approveChange` and `ctx.core.stopIfCancelled`, and version 0.0.2.

### Tests (the full run of 2026-12-10)

- Unit: `npm test`, 28 test files, 244 tests, all pass.
- e2e: `npx playwright test`, 11 tests, all pass.
- Wiretap's own `npm test` on `m26-approve-change`: 223 test files, 4,290 passed and 3 skipped; Wiretap's headless
  e2e: 137 passed and 1 skipped.

### Controller calls

Choices the design left to the plan, made under the owner's authority (the plan's "Controller calls and choices"):

1. Light and mood fields are `key=value` strings (`fields`) and the filters strings (`where`), so `place_lights` and
   `edit_lights` list at 749 and 729 bytes, under Wiretap's 800-byte guideline (declared one by one they list at about
   950 to 1,370).
2. The fields are the preset fields (radii, colour, colour intensity, angle, animation type, speed and intensity,
   darkness range), plus `rotation` when placing or editing.
3. Radii are grid spaces in arguments, presets and the editor; the light data holds spaces times `grid.distance`,
   rounded to two decimals.
4. A window light's `at` is its inside point; there is no separate `inside` argument.
5. Window cone: dim 1.5 spaces per space of window length, bright in the preset's ratio, the preset's angle, the light
   at the window's midpoint facing the room; fields override radii, angle and rotation.
6. `edit_lights` delete takes no other change, so one call asks once.
7. `edit_lights` reports per-light failures and edits the rest; a bad argument, a missing preset or `move` on more
   than one light refuses the whole call; a selection names lights or gives at least one filter.
8. A placed light's elevation is the level's base elevation.
9. `approveChange`: a dry run still reads the permission (Always deny refuses); the owner in each need is the
   registered tool's module id; the unbound call uses owner `wiretap` and cannot ask.
10. Wiretap version 0.0.2 for the core call; lumen requires it.
11. Preset names: 1 to 40 characters of a-z, 0-9, space and `-`; `none` is reserved; unique per kind.
12. Editor: Reset to default resets the selected shipped preset; each action saves at once; a new light preset starts
    as `generic`, a new mood as Foundry's defaults.
13. `find_lights` without `level` lists each light once, at its first level in the scene's level order; the cursor is a
    position in that order.
14. Moods hold `darknessLevel`, every `globalLight` field except `coloration`, and the `base` and `dark` values;
    `darknessLock` and `cycle` are left alone.
15. The shipped preset values (the plan's "Shipped preset values" tables).
16. Approve for this turn on a preset save grants World changes to the connection, which also covers world document
    changes for that turn.
17. Guide skill bound: 7,600 bytes served per file, 400 under Wiretap's 8,000-byte cap.
18. The e2e Ask tests use the human endpoint (the GM window), so the test answers by clicking.

### Where the build departs from the plan's wording

- The guide's frontmatter is `name: wiretap-lumen` (the plan said `name: lumen`): the test and Wiretap Markup's
  pattern use the folder name. The registered short name is `lumen`, so agents see `wiretap-lumen__lumen`.
- The lumen e2e has 11 tests (the plan said ten): the one added in review is "an approved change to a shipped preset is
  stored" (`ee98093`, `tests/e2e/presets.spec.js`). The case of a preset save while the GM edits another preset is a
  unit test (`cee60d0`, `tests/unit/savePreset.test.js`).
- `save_preset` and the editor's writes run through one per-browser queue, `queuePresetChange` in
  `src/presets/store.js`, which the plan did not list; the editor's Save refuses with `PRESET_STALE` when the preset
  changed after the window showed it.

### Owner answers (2026-12-10)

1. Presets kept as shipped.
2. A turn grant on a preset save is kept per add-on, apart from the world document grant, both ways (in Wiretap).
3. `approveChange` keeps all six permission areas and actions.
4. A label or type that is empty after cleaning is refused (in Wiretap).
5. A stale editor Save stays refused.
6. Two GM browsers saving presets at once: the limit is stated in the README.
7. a. The editor's Save is disabled while a save runs.
   b. A preset change still running after 10 seconds fails with `PRESET_SAVE_TIMEOUT` and the queue moves on.
   c. `place_lights` refuses a wall id from another level with `WALL_NOT_FOUND`.
8. "Edit presets on your instruction" stays guidance.
9. The editor shows readable, translatable field labels, with the field key as the hover tip.

### Known problems

None open in `OPEN_BUGS.md`. Deferred work is in `TODO.md`. The bugs found and fixed in this milestone are in
`CLOSED_BUGS.md`.

### Commits

On `m1-lighting`: `f3948cd`, `c7cae26`, `277c3f1` (design and plan); `82ad86c` (scaffold); `c934d6a`, `2b26a72`,
`cd07475`, `aa32a69`, `a4c2d58`, `2a9c1e6`, `84fc9ad`, `cee60d0`, `7b745a4`, `c9a741d`, `b596ca7`, `3d11e59`, `ee98093`
(failing tests first and the test tooling); `7aaeb7a`, `61637ef`, `3ac14bf`, `b07ecfe`, `8d91ecf`, `298cb15`, `2090da9`
(features and guide skill); `963b55f`, `1011045`, `d078566`, `4e9db06`, `079020f`, `9874ce6`, `4dc91dc` (bug fixes); and
the docs commit that brings this file, the README and the bug lists. In Wiretap (`m26-approve-change`): `2fa2421`,
`1e9fb93` (failing tests first), `853a487` (the core call), `f9506e8` (version 0.0.2), `eb74e00` (docs).
