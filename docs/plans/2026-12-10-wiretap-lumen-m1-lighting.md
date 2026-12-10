# Wiretap M26 / wiretap-lumen M1: lighting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: `parallel-subagent-development` (with `dispatching-sdd-agents`). Steps
> use checkbox (`- [ ]`) syntax for tracking. Every task text below is written to be its implementer's whole brief; the
> dispatcher adds the Global Constraints section to each brief.

**Execution method:** parallel (`parallel-subagent-development`), in two phases. Phase 1 (T1 to T10) writes every
failing test of the milestone (unit, integration and e2e) and shows each one failing for the stated reason. Phase 2 (I1
to I10) does all the work, then runs every test together, then updates the documents. Agents of one phase may run at
the same time; no phase-2 task starts before every phase-1 task has landed and its review group has passed. Owner's
standing rule: "first build the failing tests, make sure they all fail, do all the work, then test them all"; "Multiple
agents can run at once, but they should all either be building tests, or doing work, and never both at the same time."

**Goal:** An agent lights a Foundry v14 map through a new add-on, wiretap-lumen: it places preset lights or lights of
its own design, lets daylight in through window walls or windows it finds in the art, finds and edits lights, sets the
scene's mood, and adds or changes presets only after the GM approves through a new public Wiretap call.

**Architecture:** Wiretap gains one `ctx.core` member, `approveChange`, that asks the GM about a change that is not a
document through the existing approval path (permission setting, window or agent-client question, turn grants), plus
`ctx.core.stopIfCancelled`. wiretap-lumen is a plain-JavaScript Foundry module copied in shape from wiretap-markup: it
registers five tools and a guide skill on `wiretap.registerTools`, keeps presets in one world setting edited by a
plain ApplicationV2 window, writes lights and the scene through `ctx.core`'s writes, and saves presets with
`game.settings.set` after `ctx.core.approveChange`.

**Tech Stack:** JavaScript ES2022, Foundry VTT v14 (source at `FV`; AmbientLight, LightData, Scene `environment`, Wall
`move`/`light`/`dir`, Level), Wiretap plugin API version 1, Vite 8, vitest 4 (node environment), Playwright 1.60
(headless, Wiretap's gate sidecar, the MCP SDK client). Wiretap itself: Svelte 5, vitest, Playwright.

**Spec:** `L/docs/specs/2026-12-05-wiretap-lumen-m1-lighting-design.md` (approved; §9 and §10 hold settled calls).
Owner's words: `C:/Users/emper/.claude/work/lumen-m26/user-words.md`. Wiretap numbers this milestone M26
(`W/docs/PLAN.md`, section "M26 — Lighting add-on wiretap-lumen").

**Roots used below:**
- `W` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap` (Wiretap; branch `m26-approve-change`, made from
  `main` by T1).
- `L` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-lumen` (this repository; branch `m1-lighting`, which
  exists).
- `M` = `C:/FoundryVTT/V14/dev/foundryuserdata/Data/modules/wiretap-markup` (the sibling add-on; read only, copied
  from).
- `FV` = `C:/FoundryVTT/V14/foundry` (Foundry v14 source; read only).
- `SK` = `C:/Users/emper/.claude/plugins/local/personal-skills/wiretap/skills` (the codebase skills; outside both
  repositories, never committed).

Every path in a task names its root.

## Global Constraints

Include this whole section in every task's dispatch; every task's requirements include it.

- The owner asked for the lighting milestone as the design describes it (§1 to §10) and chose the Wiretap core call
  ("A": a public ask-the-GM call for add-ons, judged under World changes). Build only what the task names. If a task
  seems to need more (a new file, option, helper or test not listed), stop and report it; do not build it.
- Phase rule: a phase-1 task writes test files, test helpers and the tooling it lists, and runs its tests to show they
  fail. A phase-2 task writes product code (and the documents it lists) and does not edit a phase-1 test; a test that
  looks wrong stops the lane and is reported with the test name, what it asserts and why it looks wrong.
- Anti-goals (design §2): never change or delete a light the GM placed by hand without a call that names it (ids, view
  numbers or a filter the agent passes); every placed light is plain Foundry light data; no approval window beside
  Wiretap's; changing a preset never changes a placed light.
- Platform: Foundry VTT v14 only. Lumen is plain JavaScript with no Svelte, no styles and no new dependency (its
  devDependencies are exactly wiretap-markup's; stop and report if one more seems needed). `L/src/` imports nothing from
  Wiretap; it uses only the hook `wiretap.registerTools` (`api.apiVersion === 1`, `registerTool`, `registerSkill`) and
  in handlers `ctx.core` and `ctx.signal`. Foundry's own globals (`game`, `CONFIG`, `foundry`, `Hooks`, `ui`) are not
  Wiretap surface. Wiretap stays system agnostic.
- Every refusal of lumen is a `LumenError(code, text)` from `L/src/errors.js` (message `CODE: text`, at most 256 UTF-8
  bytes), because Wiretap cuts any other error message to 256 bytes and reports it as `OP_FAILED`. Errors that
  `ctx.core` throws (`APPROVAL_DENIED`, `APPROVAL_STALE`, `GATE_DENIED`, `ARGS_INVALID`) pass through unchanged.
- Positions are Foundry scene coordinates (the canvas including padding, as `view_scene` uses). Radii in lumen's
  arguments, presets and editor are grid spaces; placed light data holds Foundry's distance units (spaces times the
  scene's `grid.distance`).
- No aliases, shims, migrations or deprecation paths: Wiretap and lumen are unpublished. Lumen's `module.json` requires
  Wiretap at the version that ships the core call; there is no path for an older Wiretap.
- Size and complexity rules warn, never refuse (owner: "At most a warning."); this milestone adds no refusing limit.
  Every lumen tool's listed definition stays under Wiretap's 800-byte guideline (`L/tests/unit/definitionSize.test.js`).
- Every line of every tracked file is at most 120 characters (`L/tests/unit/lineWidth.test.js` fails otherwise),
  Markdown tables included; `package-lock.json` is the only file skipped. Wiretap has the same rule.
- Code style (Wiretap's): multi-line `{}` for every conditional scope; objects with more than one property and arrays
  with more than one entry are multi-line; every variable has a JSDoc type and a one-line comment; every function has
  a JSDoc block with purpose, typed params (`{Type} [optional] - description`), typed return and `@throws`. Comments say
  what the code does or why, in the present tense; no task, plan or spec references, no history; only a plain `TODO:`
  marker, logged in `docs/TODO.md`. `L/src/log.js` is lumen's only console sink; Wiretap uses its own logger. No
  `console.log`, no `debugger;`, no dynamic import, no test code in shipping builds, no `:global` CSS. Cite the Foundry
  source (path and line) for every Foundry rule the code mirrors; algorithms are clean-room and cite their source;
  never mention proprietary software.
- Nothing deletes files permanently: remove a file with `trash <path>` (forward slashes; check it is gone), then
  `git add <path>` for a tracked one. Never `rm`, `git rm`, `unlink`, `rmSync` or `rimraf`. Debug output goes to
  `debug/dumps/` of the repository, never committed. Build output only in `dist/`; `npm run check:release` must pass
  after `npm run build`.
- e2e: headless only, one worker; never the Playwright MCP `browser_*` tools. Every wait inside a loaded page
  (`expect.poll`, `waitForFunction`, `toPass`, `toBeVisible`, `toHaveCount`, explicit `timeout:`) is at most 1,000 ms,
  except world boot, login, page reload, the build, per-test limits and a wait on Foundry drawing a scene's canvas.
  A wait that needs longer is a defect to report, not a limit to raise. Scenes are created with `active: false`.
  Documents the e2e creates in the shared `test-titan` world are valid, named with the prefix `Wiretap Lumen E2E ` (or
  Wiretap's `E2E_PREFIX` in Wiretap's specs) and removed in a `finally` or `afterEach`; changed settings are recorded
  and restored.
- One-at-a-time resources (Wiretap's `.claude/CLAUDE.md` "Shared resources"): **Foundry** = the live Foundry server on
  :30000 with sidecar ports 31416 to 31419 (free when `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419
  -State Listen` returns nothing and no other e2e run, Wiretap's, a lumen, markup or titan one, is active); **dist-W** =
  `W/dist/` and **dist-L** = `L/dist/` (lumen's e2e global setup builds both); **Data** = the shared Foundry
  `Data/modules` folder and the `test-titan` world's module configuration. Never stop a process this task did not start.
- Tests make no assertion on wall-clock duration (`L/tests/unit/noWallClockBounds.test.js`).
- Shell on this machine: no `grep`, `sed` or heredocs in Bash; use the Grep tool or `rg`, Read with offset and limit,
  and Write. Absolute paths for .NET file APIs. A `PreToolUse:Bash hook error` is a deny: do not reword around it.
- Before reading or editing Wiretap files, invoke `wiretap:wiretap-codebase-core` and the subsystem skill the task
  names; before lumen files, read this plan's Interfaces (the `wiretap:wiretap-lumen` skill exists only after I10).
  Code wins over skills.
- Commit each task when its own checks pass, in the repository it changed, the message ending with the two lines
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01GuTjnVkCtNrh5CKHrTD4rX`. Do not push. Never rewrite history.
- Bugs found go to that repository's `docs/OPEN_BUGS.md`, deferrals to its `docs/TODO.md`; report each one in the task
  report at once.

## Review Focus

1. **A window wall that is one-sided, with an inside point on its other side.** The agent's point wins (design §10)
   and the cone faces the point's side. Pinned by T5 (`L/tests/unit/window.test.js`): `'an inside point wins over the
   wall direction'`, and `L/tests/unit/placeLights.test.js`: `'an inside point wins over a one-sided window wall'`.
2. **A preset deleted in the editor after lights were placed from it.** The lights keep the name; `find_lights` with
   `preset=<name>` still finds them; `edit_lights` `apply` of it is `PRESET_NOT_FOUND` with nothing written. Pinned by
   T6: `'a preset filter finds lights of a deleted preset by name'` and `'apply of a missing preset is PRESET_NOT_FOUND
   and writes nothing'`.
3. **The GM edits a preset in the editor while `save_preset`'s question is open.** The save is `PRESET_STALE` and
   nothing is written. Pinned by T7 (`L/tests/unit/savePreset.test.js`): `'a preset changed while the GM was asked is
   PRESET_STALE and writes nothing'`.
4. **A scene whose grid distance is not 5 (metres, squares).** Radii are grid spaces, so a torch is 4 and 8 spaces on
   every scene; Foundry data gets spaces times `grid.distance`. Pinned by T5: `'radii scale with the scene grid
   distance'` (placeLights) and `'toConfig scales radii by grid distance and rounds to 2 decimals'` (lightData).
5. **A scene with many lights.** `find_lights` pages stay within 4,000 B, the cursor resumes with no repeat and no
   gap, and a cursor lumen did not issue is `CURSOR_INVALID`. Pinned by T6 (`L/tests/unit/select.test.js`): `'pages 200
   lights within 4000 B and the cursors cover every row once in order'` and `'refuses a cursor it did not issue'`.

## Model/Effort directives

- Plan written by the plan-writing subagent the controller dispatched.
- Execution method: parallel (`parallel-subagent-development`), two phases as above; at most 4 builders at once; test
  tasks and work tasks never run at the same time.
- Loop owner: the mainline session (controller), not `sdd-dispatcher`; the owner is away and asked for the milestone to
  be driven to completion.
- Implementers are the project's own agents (project rule; `dispatching-sdd-agents` tiers only pick their model):
  - Phase 1, every task (T1 to T10: tests, test helpers, tooling): `wiretap:wiretap-coder`.
  - Phase 2 Foundry-client code (I1 in `W/src/`; I2 to I7 in `L/src/` and `L/lang/`): `wiretap:foundry-module-dev`.
  - Phase 2 other work (I8 guide skill, I9 every test together, I10 documents and skills): `wiretap:wiretap-coder`.
- Per review group: `wiretap:wiretap-spec-reviewer`, then `wiretap:wiretap-code-reviewer`; at most three fix rounds per
  group, then stop and follow `dispatching-sdd-agents` "Stuck Dispatch Loops".
- Final whole-branch review after I10: `sdd-final-reviewer`, over both branches (`W` `m26-approve-change`, `L`
  `m1-lighting`), its dispatch carrying the Global Constraints above and the project rules of
  `W/.claude/CLAUDE.md` and `L/.claude/CLAUDE.md`, since it starts without any `CLAUDE.md`.
- Never pass `model` or `effort` on a dispatch to these agents. A BLOCKED or complexity-flagged report is re-dispatched
  one rung up the `dispatching-sdd-agents` ladder.

## Buddy-check directives

Run `buddy-checking` (two blind reviewers, then a debate) with `wiretap:wiretap-spec-reviewer` and
`wiretap:wiretap-code-reviewer` as the two reviewers, in place of the single group review, on this approval boundary:

- Group G1 (I1 with T1 and T2): `ctx.core.approveChange`. The check confirms: Always allow returns without asking;
  Always deny is `GATE_DENIED` naming the setting without asking; Ask goes through `approveWrite` (window or
  agent-client question, turn grant of the `<area>.<action>` key to the connection only); a deny, close, timeout or
  cancel is `APPROVAL_DENIED`; a dry run asks nothing and reads no permission; a caller without a bound approval cannot
  pass Ask; the owner in each need comes from the registered tool's `moduleId`, never from the caller's params, and a
  script cannot pass its own approval or owner; `stopIfCancelled` throws once the call is cancelled; nothing is written.

Every other group gets the ordinary group review.

---

## File structure

Wiretap (`W`, branch `m26-approve-change`):

- Create `W/src/bridge/approvals/approveChange.js`: the core call (one function).
- Modify `W/src/bridge/scripts/core.js` (`scriptCore` and `bindCore` gain `approveChange` and `stopIfCancelled`),
  `W/src/bridge/scripts/ctx.js` (`buildContext` passes the tool's owner to `bindCore`), `W/module.json`,
  `W/package.json`, `W/package-lock.json`, `W/CHANGELOG.md`, `W/server/mcp.ts` (the version text at line 600).
- Tests: create `W/tests/unit/approveChange.test.js`, `W/tests/integration/approveChange.test.js`; modify
  `W/tests/unit/scriptCore.test.js`, `W/tests/e2e/plugin-fixture/index.js`, `W/tests/e2e/pluginTools.spec.js`.

wiretap-lumen (`L`, branch `m1-lighting`), every file new:

| File | Holds |
|---|---|
| `package.json`, `package-lock.json`, `vite.config.mjs` | tooling copied from `M` |
| `vitest.config.mjs`, `eslint.config.js`, `playwright.config.mjs` | tooling copied from `M` |
| `jsconfig.json`, `.gitignore`, `LICENSE`, `.claude/`, `scripts/**` | tooling copied from `M` |
| `module.json` | the manifest; requires Wiretap 0.0.2 or later |
| `lang/en.json` | the editor and settings texts |
| `src/index.js` | the hooks: settings at `init`, tools and skill on `wiretap.registerTools` |
| `src/constants.js`, `src/errors.js`, `src/log.js` | ids and bounds; `LumenError`; the console sink |
| `src/settings.js` | the `presets` world setting and the editor menu |
| `src/presets/fields.js` | the light and mood field tables and the `key=value` reader |
| `src/presets/shipped.js` | the nine light presets and five moods |
| `src/presets/store.js` | read, find and write the stored presets; the name rule |
| `src/presets/editorModel.js` | the editor's actions as pure functions |
| `src/presets/editorApp.js` | the plain ApplicationV2 editor and its HTML |
| `src/lights/lightData.js` | Foundry's light defaults, field merge, Foundry `config` from fields |
| `src/lights/window.js` | the window test, the room side and the daylight cone |
| `src/lights/where.js` | the `where` filter reader and matcher |
| `src/lights/select.js` | lights by level and view number, the page and the cursor |
| `src/scene/target.js` | scene and level resolution |
| `src/tools/{placeLights,findLights,editLights,setMood,savePreset}.js` | one tool each |
| `src/tools/index.js`, `src/tools/register.js` | the tool list and the registration |
| `skills/wiretap-lumen/{SKILL.md,reference.md}` | the guide skill |
| `tests/unit/*.test.js`, `tests/e2e/*` | the tests |
| `README.md`, `docs/{PROGRESS,TODO,OPEN_BUGS,CLOSED_BUGS}.md` | the documents |

Plugin skills (`SK`): create `SK/wiretap-lumen/SKILL.md`; modify `SK/wiretap-plugin-api/SKILL.md`,
`SK/wiretap-write-approval/SKILL.md`, `SK/wiretap-codebase-core/SKILL.md` (subsystem map).

### Interfaces (every task reads these; names and shapes are fixed)

~~~js
// ---- Wiretap: W/src/bridge/approvals/approveChange.js ----
/**
 * @typedef {object} ChangeItem
 * @property {string} label - What changes, as the GM reads it (a preset name). Non-empty.
 * @property {string} type - What kind of thing it is (e.g. 'Light preset'). Non-empty. Shown where a write shows the
 *   document class.
 */
/**
 * @typedef {object} ChangeParams
 * @property {'world'|'maps'|'compendiums'} area
 * @property {'change'|'delete'} action
 * @property {ChangeItem[]} items - At least one.
 * @property {string} [reason] - As every write's reason (checkReason: at most REASON_MAX_CHARS = 500).
 * @property {string} [detail] - Shown with the question; approveWrite cuts it to DETAIL_MAX_CHARS = 500.
 * @property {boolean} [dryRun] - True: asks nothing (an Always deny still refuses, as for every write).
 */
export async function approveChange(params, { approval, owner }) // -> Promise<undefined>
// Runs approveWrite(approval, { dryRun, reason, detail }, prepare). prepare reads readPermission(area, action):
// 'deny' throws ScriptError(GATE_DENIED, permissionDenial(area, action)); 'ask' adds one need per item:
// { area, action, uuid: <owner> + ':' + <label>, documentName: <cleaned type>, name: <cleaned label>,
//   container: null }, each text cleaned with cleanForApproval(text, SUMMARY_TEXT_MAX_BYTES).trim() as needOf
// does (W/src/bridge/approvals/needs.js); 'allow' adds none.
// Throws ScriptError ARGS_INVALID for bad params (area not in WRITE_AREAS, action not in WRITE_ACTIONS, items not a
// non-empty array of { label, type } non-empty strings, reason refused by checkReason, detail not a string,
// dryRun not a boolean); GATE_DENIED; APPROVAL_DENIED; APPROVAL_STALE (from approveWrite).

// ---- Wiretap: W/src/bridge/scripts/core.js ----
scriptCore.approveChange(params)  // = approveChange(params, { approval: undefined, owner: 'wiretap' })
scriptCore.stopIfCancelled()      // returns undefined, does nothing (an unbound call cannot be cancelled)
bindCore(approval, owner = 'wiretap') // the frozen table also gets approveChange(params) =
                                      // approveChange(params, { approval, owner }) and
                                      // stopIfCancelled() = approval.stopIfCancelled()
// ---- Wiretap: W/src/bridge/scripts/ctx.js ----
buildContext(definition, signal, log, approval) // core = approval ? bindCore(approval, definition.moduleId ??
                                                //   'wiretap') : scriptCore

// ---- lumen: L/src/constants.js ----
export const MODULE_ID = 'wiretap-lumen';
export const SUPPORTED_API_VERSION = 1;
export const PRESETS_SETTING = 'presets';
export const EDITOR_MENU = 'presetEditor';
export const PRESET_FLAG = 'preset';             // flags['wiretap-lumen'].preset = the preset name
export const RESULT_BUDGET_BYTES = 4000;         // every tool's result.budgetBytes
export const PAGE_BYTES_MAX = 4000;              // a find_lights result, measured as UTF-8 JSON
export const WINDOW_DEPTH_PER_LENGTH = 1.5;      // daylight dim radius per space of window length
export const PLACE_LIGHTS_MAX = 100;             // maxItems of place_lights.lights
export const EDIT_LIGHTS_MAX = 500;              // maxItems of edit_lights.lights
export const FIELDS_MAX = 24;                    // maxItems of every fields array
export const WHERE_MAX = 5;                      // maxItems of every where array
export const PRESET_NAME_MAX_CHARS = 40;
export const LIGHT_KIND = 'light';
export const MOOD_KIND = 'mood';
export const DAYLIGHT_PRESET = 'daylight';
export const NONE = 'none';                      // the word for "no value": no colour, no animation, no preset

// ---- lumen: L/src/errors.js ----
export class LumenError extends Error { constructor(code, text) } // .code = code; message <code> + ': ' + <text>,
// cut to at most 256 UTF-8 bytes the way M/src/errors.js MarkupError cuts.
// Thrown codes: SCENE_NOT_FOUND, LEVEL_NOT_FOUND, LIGHT_INVALID, FIELD_INVALID, PRESET_NOT_FOUND,
// PRESET_NAME_INVALID, PRESET_NAME_TAKEN, PRESET_SHIPPED, PRESET_NOT_SHIPPED, PRESET_STALE, WALL_NOT_FOUND,
// WALL_NOT_WINDOW, ROOM_SIDE_NEEDED, SELECTION_INVALID, WHERE_INVALID, EDIT_INVALID, CURSOR_INVALID, NOTHING_TO_SET.
// LIGHT_NOT_FOUND is only a failure-row code of edit_lights, never thrown.

// ---- lumen: L/src/log.js ----
export function warn(message) // console.warn('Wiretap Lumen | ' + message)

// ---- lumen: L/src/presets/fields.js ----
/** @typedef {'number'|'integer'|'boolean'|'color'|'animation'} FieldKind */
/** @typedef {{ key: string, kind: FieldKind, min?: number, max?: number, below?: number, radius?: true }} FieldSpec */
/** @typedef {Record<string, number|boolean|string|null>} FieldValues   flat dotted keys, e.g. 'animation.type' */
export const LIGHT_FIELDS // FieldSpec[], in this order:
//  bright number min 0 radius | dim number min 0 radius | color color | alpha number 0..1 | angle number 0..360
//  animation.type animation | animation.speed integer 0..10 | animation.intensity integer 1..10
//  darkness.min number 0..1 | darkness.max number 0..1
export const PLACE_FIELDS // LIGHT_FIELDS, then { key: 'rotation', kind: 'number', min: 0, max: 360 }
export const MOOD_FIELDS  // FieldSpec[], in this order:
//  darknessLevel number 0..1
//  globalLight.enabled boolean | globalLight.alpha number 0..1 | globalLight.bright boolean | globalLight.color color
//  globalLight.luminosity number 0..1 | globalLight.saturation number -1..1 | globalLight.contrast number -1..1
//  globalLight.shadows number 0..1 | globalLight.darkness.min number 0..1 | globalLight.darkness.max number 0..1
//  base.hue number min 0 below 1 | base.intensity 0..1 | base.luminosity -1..1 | base.saturation -1..1
//  base.shadows 0..1 | dark.hue, dark.intensity, dark.luminosity, dark.saturation, dark.shadows as base.*
//  (FV/common/documents/scene.mjs:116-133 and :54-60; FV/common/data/fields.mjs:3844 HueField: 0 <= hue < 1)
export function parseFieldList(list, table, { animationTypes = [], label }) // -> FieldValues; messages start <label>: 
// list: string[] of 'key=value'. Value forms: number kinds a decimal (Number(text), finite, within min..max, below
// 'below' when set); integer kinds an integer in range; boolean 'true' or 'false'; color '#rrggbb' (any case, stored
// lower-case) or 'none' (null); animation a member of animationTypes or 'none' (null). Throws FIELD_INVALID naming
// the entry for: no '=', an unknown key, a bad value, a key given twice. undefined or [] gives {}. Example message:
// 'FIELD_INVALID: lights[0]: "alpha=2" is outside 0 to 1'.
export function checkRanges(values, label) // throws FIELD_INVALID: <label> + ': darkness.min is above darkness.max'
// when values['darkness.min'] > values['darkness.max'], and the same for the globalLight.darkness pair; a pair
// with a key missing is not checked.

// ---- lumen: L/src/presets/shipped.js ----
/** @typedef {{ name: string, fields: FieldValues }} Preset   every key of the kind's table, no other key */
/** @typedef {{ light: Preset[], mood: Preset[] }} Presets */
export const SHIPPED_LIGHTS // Preset[], deep-frozen: the nine of "Shipped preset values", in that order
export const SHIPPED_MOODS  // Preset[], deep-frozen: the five, in that order
export const MOOD_DEFAULTS  // FieldValues: Foundry's initial environment values (table below)
export function shippedPresets() // -> Presets, a deep copy
export function isShipped(kind, name) // -> boolean
export function newPresetFields(kind) // -> FieldValues: light = a copy of the shipped 'generic' fields;
                                      //    mood = a copy of MOOD_DEFAULTS

// ---- lumen: L/src/presets/store.js ----
export function readPresets(settings = game.settings) // -> Presets (a deep copy of the stored value)
export function findPreset(presets, kind, name) // -> Preset | undefined
export async function writePresets(presets, settings = game.settings) // settings.set(MODULE_ID, PRESETS_SETTING, ...)
export function checkPresetName(name) // -> name; PRESET_NAME_INVALID unless a string of 1..40 characters from a-z,
                                      //    0-9, space and '-', not starting or ending with a space, and not 'none'

// ---- lumen: L/src/presets/editorModel.js (pure; each returns a new Presets and leaves its input untouched) ----
export function addPreset(presets, kind, name)                  // fields newPresetFields(kind); PRESET_NAME_TAKEN
export function duplicatePreset(presets, kind, name, newName)   // PRESET_NOT_FOUND, PRESET_NAME_TAKEN
export function renamePreset(presets, kind, name, newName)      // PRESET_SHIPPED for a shipped one
export function deletePreset(presets, kind, name)               // PRESET_SHIPPED for a shipped one
export function resetPreset(presets, kind, name)                // PRESET_NOT_SHIPPED for a GM-added one
export function updatePresetFields(presets, kind, name, values) // values merged over the preset; keys outside the
                                                                 // kind's table FIELD_INVALID; checkRanges
// A new name goes through checkPresetName; names are compared exactly. Added and duplicated presets go at the end of
// their kind's list. A missing name is PRESET_NOT_FOUND in every function that takes one.

// ---- lumen: L/src/presets/editorApp.js ----
export function editorHtml(state, localize) // -> string; localize(key) gives a text of lang/en.json.
//   state: { presets: Presets, kind: 'light'|'mood', selected: string,
//   animationTypes: string[], message?: string }. Every name and the message are HTML-escaped (& < > " ').
//   Holds: lists [data-kind="light"] and [data-kind="mood"] of buttons [data-action="select"][data-kind][data-name];
//   one input per field of the selected preset with name = the field key (input type number for number and integer
//   kinds; checkbox for boolean; text for color, 'none' allowed; select for animation with 'none' first);
//   input[name="newName"]; buttons [data-action] add, duplicate, rename, delete, reset, save; rename and delete
//   disabled for a shipped preset, reset disabled for a GM-added one; the message in [data-role="message"].
export function createPresetEditorClass(base) // -> class PresetEditor extends base (base: ApplicationV2)
// DEFAULT_OPTIONS: id 'wiretap-lumen-presets', window.title 'WIRETAP_LUMEN.Editor.Title', position.width 640,
// actions { select, add, duplicate, rename, delete, reset, save }. _renderHTML returns editorHtml(state);
// _replaceHTML sets the content element's innerHTML; localize is game.i18n.localize bound to game.i18n.
// Each action reads the stored presets, runs the editorModel
// function ('add' adds a preset of the kind of the selected one), writes the result with writePresets, keeps the
// selection (the new name after add, duplicate, rename; the kind's first preset after delete) and renders; 'save'
// reads every field input of the form into values and runs updatePresetFields; a LumenError shows its message and
// writes nothing.

// ---- lumen: L/src/lights/lightData.js ----
export const FOUNDRY_LIGHT_DEFAULTS // FieldValues: bright 0, dim 0, color null, alpha 0.5, angle 360,
//   'animation.type' null, 'animation.speed' 5, 'animation.intensity' 5, 'darkness.min' 0, 'darkness.max' 1
//   (FV/common/data/data.mjs, class LightData at line 42)
export function round2(value) // Math.round(value * 100) / 100
export function lightValues(preset, overrides, label) // -> FieldValues: FOUNDRY_LIGHT_DEFAULTS, then preset?.fields,
//   then overrides without 'rotation'; checkRanges(result, label)
export function currentValues(config, gridDistance) // -> FieldValues: every LIGHT_FIELDS key read from a placed
//   light's config, bright and dim as round2(units / gridDistance), color as a string or null
export function toConfig(values, gridDistance) // -> { bright, dim, color, alpha, angle,
//   animation: { type, speed, intensity }, darkness: { min, max } }; bright and dim = round2(spaces * gridDistance)
export function configPatches(values, gridDistance) // -> { path: 'config.' + key, value, op: 'set' }[] for every
//   LIGHT_FIELDS key present in values, in table order, radii converted as toConfig

// ---- lumen: L/src/lights/window.js ----
export const WINDOW_LIGHT_TYPES // [0, 10, 30]: CONST.EDGE_SENSE_TYPES NONE, LIMITED, PROXIMITY
//   (FV/common/constants.mjs)
export function isWindowWall(wall) // -> boolean: wall.move !== 0 (WALL_MOVEMENT_TYPES.NONE) and
                                   //    WINDOW_LIGHT_TYPES includes wall.light
export function roomNormal(a, b, { inside, dir, label }) // -> { x, y } unit vector into the room;
//   messages start <label>: 
//   inside given: orient2d(a, b, inside) < 0 -> the left normal, > 0 -> the right normal, 0 -> LIGHT_INVALID;
//   else dir 1 (LEFT) -> the left normal, dir 2 (RIGHT) -> the right normal; else ROOM_SIDE_NEEDED.
//   orient2d(a, b, c) = (a.y - c.y) * (b.x - c.x) - (a.x - c.x) * (b.y - c.y) (FV/common/utils/geometry.mjs:18);
//   negative is LEFT (FV/client/canvas/geometry/edges/edge.mjs:238-242). With d = b - a: left normal
//   (-d.y, d.x) / |d|, right normal (d.y, -d.x) / |d|. A one-sided wall lets sight through from the side that
//   equals its dir (FV/client/canvas/geometry/clockwise-sweep.mjs:268-275); that side is the room.
export function windowPlacement(a, b, normal, gridSize) // -> { x, y, rotation, lengthSpaces }:
//   x, y = Math.round of the midpoint; rotation = round2 of (atan2(n.y, n.x) in degrees - 90) normalized to
//   [0, 360) (a light's cone faces rotation + 90 degrees:
//   FV/client/canvas/geometry/shapes/limited-angle-polygon.mjs:53);
//   lengthSpaces = |b - a| / gridSize.
export function windowRadii(lengthSpaces, values) // -> { bright, dim } in spaces: dim = round2(lengthSpaces *
//   WINDOW_DEPTH_PER_LENGTH); bright = values.dim > 0 ? round2(dim * values.bright / values.dim) : 0

// ---- lumen: L/src/lights/where.js ----
/** @typedef {{ region?: number[], near?: number[], preset?: string|null, state?: 'on'|'off',
 *   animation?: string|null }} Where   (preset null and animation null mean 'none') */
export function parseWhere(list) // -> Where. 'region=x,y,w,h' (w, h > 0), 'near=x,y,r' (r > 0), 'preset=<name>|none',
//   'state=on|off', 'animation=<type>|none'. WHERE_INVALID naming the entry: no '=', unknown key, bad value, a key
//   given twice. undefined or [] gives {}.
export function matchesWhere(light, where) // -> boolean; light: an AmbientLight document. region: rx <= x <= rx + w
//   and ry <= y <= ry + h; near: Math.hypot(x - nx, y - ny) <= r; preset: (flags['wiretap-lumen']?.preset ?? null)
//   equals it; state: 'on' when !hidden; animation: (config.animation.type ?? null) equals it.

// ---- lumen: L/src/lights/select.js ----
/** @typedef {{ number: string, id: string, level: string, light: object }} Numbered */
export function numberedLights(scene, levelIds, numberLists) // -> Numbered[]: for each level id in order, its
//   list in numberLists (same index; the [{ label, id }] of ctx.core.viewNumbers) mapped to scene.lights.get(id); a
//   light already listed at an earlier level is skipped.
export function lightRow(entry) // -> { number, id, level, at: [x, y], preset: string | null, on: boolean,
//   darkness: [min, max] }
export function encodeCursor(index) // -> base64url of JSON [index]
export function decodeCursor(text)  // -> index; CURSOR_INVALID unless text decodes to [n], n a non-negative integer
export function pageRows(rows, cursor) // -> { rows, total, nextCursor? }: rows from the cursor's index (0 without
//   a cursor), as many as keep the UTF-8 JSON of { rows, total, nextCursor } within PAGE_BYTES_MAX, at least one
//   when any remain; total = rows.length; nextCursor only when rows remain. A cursor index at or past rows.length is
//   CURSOR_INVALID. No rows and no cursor give { rows: [], total: 0 }.

// ---- lumen: L/src/scene/target.js ----
export function resolveScene(id, env = { game }) // -> Scene; no id: env.game.scenes.viewed; SCENE_NOT_FOUND
export function resolveLevel(scene, id) // -> Level; no id: scene.initialLevel; LEVEL_NOT_FOUND
export function sceneLevelIds(scene) // -> string[]: the ids of scene.levels in collection order

// ---- lumen: L/src/tools/*.js ----
// Each exports <name>Tool = { definition, handler } and <name>Handler(args, ctx, deps = <defaults>).
// definition = { name, version: '1.0.0', description, requires: 'api', mutates, result: { budgetBytes: 4000 },
// inputSchema } exactly as the "Tool definitions" section. deps hold the Foundry reads a test replaces; each tool
// takes the ones it uses from: { resolveScene, resolveLevel, sceneLevelIds, readPresets, writePresets,
// animationTypes } (animationTypes default: () => Object.keys(CONFIG.Canvas.lightAnimations)).
export const LUMEN_TOOLS // [placeLightsTool, findLightsTool, editLightsTool, setMoodTool, savePresetTool]
export async function registerLumen(api, tools = LUMEN_TOOLS) // as M/src/tools/register.js registerMarkup; skill
//   entry { moduleId: MODULE_ID, name: 'lumen',
//   files: ['skills/wiretap-lumen/SKILL.md', 'skills/wiretap-lumen/reference.md'] }

// ---- lumen: L/src/settings.js ----
export function registerSettings(settings, editorClass) // settings.register(MODULE_ID, PRESETS_SETTING,
//   { scope: 'world', config: false, type: Object, default: shippedPresets() }) and settings.registerMenu(MODULE_ID,
//   EDITOR_MENU, { name: 'WIRETAP_LUMEN.Menu.Name', label: 'WIRETAP_LUMEN.Menu.Label',
//   hint: 'WIRETAP_LUMEN.Menu.Hint', icon: 'fas fa-lightbulb', type: editorClass, restricted: true })
~~~

### Tool definitions

Every tool: `version: '1.0.0'`, `requires: 'api'`, `result: { budgetBytes: 4000 }`, no property descriptions. `S` is
`{ type: 'string' }`, `N` `{ type: 'number' }`, `B` `{ type: 'boolean' }`, `A(x, n)` `{ type: 'array', items: x,
maxItems: n }`. Every object below has `additionalProperties: false`. Measured listed sizes (Wiretap's listed form,
as `L/tests/unit/definitionSize.test.js` measures): 749, 444, 729, 463 and 491 bytes, all under 800.

Names, `mutates` and exact descriptions:

- `place_lights`, mutates true: "Places lights on a scene level from a preset, your own fields, or as daylight through
  a window. Creates only."
- `find_lights`, mutates false: "Lists the lights of a scene with view numbers, preset, on or off and darkness range,
  filtered by area, preset or state."
- `edit_lights`, mutates true: "Changes lights named by id, view number or filter: on or off, re-apply a preset, move,
  set fields, or delete."
- `set_mood`, mutates true: "Sets a scene's darkness and environment from a mood preset or single values, and
  switches the global light."
- `save_preset`, mutates true: "Adds or changes a light or mood preset after the GM approves it. Change an existing
  preset only when the user asks."

Each description is one line in code (within 160 characters); the line breaks above are this plan's.

~~~js
place_lights: { scene: S, level: S, lights: A({ at: A(N, 2), preset: S, fields: A(S, 24), hidden: B, wall: S,
   window: A(N, 4) }, 100) }, required ['lights']
find_lights:  { scene: S, level: S, where: A(S, 5), cursor: S }
edit_lights:  { scene: S, level: S, lights: A(S, 500), where: A(S, 5), turn: { type: 'string', enum: ['on', 'off'] },
   apply: S, move: A(N, 2), fields: A(S, 24), delete: B, reason: S }
set_mood:     { scene: S, mood: S, fields: A(S, 24), globalLight: B, reason: S }
save_preset:  { kind: { type: 'string', enum: ['light', 'mood'] }, name: S, fields: A(S, 24), reason: S },
   required ['kind', 'name']
~~~

### Tool behaviour

`ctx.core` calls are awaited. A tool result is the object named, returned as is (Wiretap serializes it).

**place_lights** (`placeLightsHandler(args, ctx, deps)`; deps `resolveScene`, `resolveLevel`, `readPresets`,
`animationTypes`):

1. `scene = resolveScene(args.scene)`, `level = resolveLevel(scene, args.level)`. An empty `lights` is
   `LIGHT_INVALID: lights: give at least one light`.
2. When any light names a `wall`: `walls = await ctx.core.viewNumbers(scene.id, level.id, 'walls')`.
3. Check every light `i` before any write, with `label = 'lights[' + i + ']'` in every message:
   - `wall` and `window` together: `LIGHT_INVALID`. A light with neither is a plain light and needs `at` of two finite
     numbers, else `LIGHT_INVALID`.
   - `preset` (for a window light default `'daylight'`) must name a light preset (`findPreset`), else
     `PRESET_NOT_FOUND`.
   - `overrides = parseFieldList(fields, PLACE_FIELDS, { animationTypes, label })`;
     `values = lightValues(preset, overrides, label)`.
   - A `wall` matching `/^w\d+$/` is looked up in `walls` by label, any other text by `scene.walls.get`; none is
     `WALL_NOT_FOUND`; `!isWindowWall(wall)` is `WALL_NOT_WINDOW`; its ends are `wall.c`. A `window` needs four finite
     numbers and two different ends, else `LIGHT_INVALID`. For either, `at` (optional) is the inside point:
     `normal = roomNormal(a, b, { inside: at, dir: wall?.dir, label })`;
     `placed = windowPlacement(a, b, normal, scene.grid.size)`; `radii = windowRadii(placed.lengthSpaces, values)`;
     `values.bright = overrides.bright ?? radii.bright`, `values.dim = overrides.dim ?? radii.dim`, then
     `checkRanges` again; position `placed.x`, `placed.y`; rotation `overrides.rotation ?? placed.rotation`.
   - A plain light: position `Math.round(at[0])`, `Math.round(at[1])`; rotation `overrides.rotation ?? 0`.
   - Data: `{ x, y, elevation: level.elevation.base, levels: [level.id], rotation, hidden: hidden === true,
     config: toConfig(values, scene.grid.distance) }` plus `flags: { 'wiretap-lumen': { preset: <name> } }` when a
     preset was used (none otherwise). `level.elevation.base` is the level's bottom, or its top capped at 0 when the
     bottom is not finite (`FV/client/documents/level.mjs:64-65`).
4. One `ctx.core.createDocuments({ documentName: 'AmbientLight', parentUuid: scene.uuid, data })`.
5. `numbers = await ctx.core.viewNumbers(scene.id, level.id, 'lights')`. Result `{ lights: [{ id, number }] }` in
   the order given, `id` the last `.`-segment of each row's uuid, `number` its label in `numbers`.

**find_lights** (deps `resolveScene`, `resolveLevel`, `sceneLevelIds`):

1. `where = parseWhere(args.where)` first, so a bad filter refuses before any read; then `scene =
   resolveScene(args.scene)` and `levelIds = args.level ? [resolveLevel(scene, args.level).id] : sceneLevelIds(scene)`.
2. `lists` = `ctx.core.viewNumbers(scene.id, id, 'lights')` for each level id; `numberedLights(scene, levelIds,
   lists)`, kept where `matchesWhere(entry.light, where)`, mapped with `lightRow`.
3. Result `pageRows(rows, args.cursor)`.

**edit_lights** (deps `resolveScene`, `resolveLevel`, `sceneLevelIds`, `readPresets`, `animationTypes`):

1. `scene`. Exactly one of `lights` (one or more entries) and `where` (one or more entries), else
   `SELECTION_INVALID`. `delete: true` with any of `turn`, `apply`, `move`, `fields` is `EDIT_INVALID` (delete takes
   no other change); none of the five is `EDIT_INVALID`. `apply` must name a light preset, else `PRESET_NOT_FOUND`.
   `overrides = parseFieldList(args.fields, PLACE_FIELDS, { animationTypes, label: 'fields' })`. All of this before
   any write.
2. Targets. With `lights`: `level = resolveLevel(scene, args.level)`, `numbers = viewNumbers(scene.id, level.id,
   'lights')`; an entry matching `/^l\d+$/` is looked up by label, any other by `scene.lights.get`; one not found is
   the failure row `{ light: <entry>, code: 'LIGHT_NOT_FOUND', text: 'no light "<entry>"' }`; a light named twice
   counts once. With `where`: as find_lights steps 1 and 2. `matched` = the number of distinct lights found.
3. `move` with `matched !== 1` is `EDIT_INVALID` (move names one light), before any write.
4. Delete: `ctx.core.deleteDocuments({ uuids, reason })` when there is a target. Result `{ matched, changed: 0,
   deleted: <rows returned>, failures }`.
5. Otherwise, patches per light, in this order: `apply` gives `configPatches(lightValues(preset, {}, label), gd)`
   and `{ path: 'flags.wiretap-lumen.preset', value: <name>, op: 'set' }`; `fields` (without rotation) are merged over
   the applied values, or over `currentValues(light.config, gd)` when there is no `apply`, and the merge is checked
   with `checkRanges` (a light whose merge fails gets the failure row `{ light, code: 'FIELD_INVALID', text }` and no
   patch); with `apply` the config patches are one `configPatches` of the merged values (each path once), without it
   `configPatches` of the override keys only; `rotation` gives `{ path: 'rotation', value, op: 'set' }`; `turn` gives
   `{ path: 'hidden', value: turn === 'off', op: 'set' }`; `move` gives `x` and `y` rounded. `gd = scene.grid.distance`;
   `label` is the light's number or id. Position, `levels`, `elevation` and `hidden` are written only by `move` and
   `turn`.
6. One `ctx.core.updateDocuments({ updates: [{ uuid, patches }], reason })` for every light with patches (none when
   no light has any). Result `{ matched, changed: <rows whose changed list is not empty>, deleted: 0, failures }`.
   Wiretap asks once for the whole call (`mapChanges` or `mapDeletes`); its errors pass through.

**set_mood** (deps `resolveScene`, `readPresets`):

1. `scene`. None of `mood`, `fields` (one or more entries) and `globalLight` is `NOTHING_TO_SET`. `mood` must name a
   mood preset, else `PRESET_NOT_FOUND`.
2. `values` = the mood's fields, then `parseFieldList(args.fields, MOOD_FIELDS, { label: 'fields' })`, then
   `'globalLight.enabled': globalLight` when given; `checkRanges(values, 'mood')`.
3. One `ctx.core.updateDocuments({ updates: [{ uuid: scene.uuid, patches }], reason })`, a patch
   `{ path: 'environment.' + key, value, op: 'set' }` per key in `MOOD_FIELDS` order. Result
   `{ scene: scene.id, changed: <the row's changed list> }`.

**save_preset** (deps `readPresets`, `writePresets`, `animationTypes`):

1. `name = checkPresetName(args.name)`; `values = parseFieldList(args.fields, <the kind's table>, { animationTypes,
   label: 'fields' })`.
2. `before = readPresets()`; `existing = findPreset(before, kind, name)`; `base = existing ? existing.fields :
   newPresetFields(kind)`; `merged = { ...base, ...values }`; `checkRanges(merged, name)`.
3. `changed`: for an existing preset the table keys (in table order) whose merged value differs from `base`; for a new
   one the keys given, in table order. An existing preset with nothing changed returns `{ kind, name, created: false,
   changed: [] }` and asks nothing.
4. `await ctx.core.approveChange({ area: 'world', action: 'change', items: [{ label: name, type: kind === 'light' ?
   'Light preset' : 'Mood preset' }], reason, detail })`, `detail` = `'New preset: '` or `'Changes: '` followed by
   `key=value` pairs of `changed` joined by `', '` (null shown as `none`), or `'New preset with default fields'` when a
   new preset changes nothing.
5. `after = readPresets()`; when `JSON.stringify(findPreset(after, kind, name)) !== JSON.stringify(existing)`:
   `PRESET_STALE: preset "<name>" changed while the GM was asked; nothing was saved. Call again.`
6. `ctx.core.stopIfCancelled()`, then `writePresets` of `after` with the preset replaced in place (or appended).
   Result `{ kind, name, created: !existing, changed }`.

### Shipped preset values

Light presets, radii in grid spaces (a torch is 4 and 8 spaces, 20 and 40 feet on a 5-foot grid). Every preset is on
across the whole darkness range except `daylight`, which is on only up to darkness 0.5: the daylight threshold.

| Preset | bright | dim | color | alpha | angle | animation.type | speed | intensity | darkness.min | darkness.max |
|---|---|---|---|---|---|---|---|---|---|---|
| torch | 4 | 8 | #ff9329 | 0.4 | 360 | torch | 5 | 5 | 0 | 1 |
| candle | 1 | 2 | #ffb46b | 0.3 | 360 | flame | 3 | 3 | 0 | 1 |
| lamp | 3 | 6 | #ffd18c | 0.35 | 360 | none | 5 | 5 | 0 | 1 |
| brazier | 3 | 6 | #ff7b29 | 0.45 | 360 | torch | 4 | 6 | 0 | 1 |
| campfire | 4 | 8 | #ff8a2b | 0.45 | 360 | flame | 4 | 6 | 0 | 1 |
| fire | 6 | 12 | #ff6a1f | 0.5 | 360 | flame | 6 | 8 | 0 | 1 |
| magical | 3 | 6 | #8f6bff | 0.5 | 360 | pulse | 3 | 4 | 0 | 1 |
| generic | 4 | 8 | none | 0.5 | 360 | none | 5 | 5 | 0 | 1 |
| daylight | 2 | 4 | #fff4d6 | 0.25 | 120 | none | 5 | 5 | 0 | 0.5 |

`none` is `null` in the data. `torch`, `flame` and `pulse` are keys of Foundry's `CONFIG.Canvas.lightAnimations`
(`FV/client/config.mjs`).

Mood presets. A mood holds every `MOOD_FIELDS` key; a key not listed for a mood takes `MOOD_DEFAULTS`.

`MOOD_DEFAULTS` (Foundry's initial values, `FV/common/documents/scene.mjs:116-133` and `FV/common/data/data.mjs`
LightData): `darknessLevel` 0; `globalLight` `enabled` false, `alpha` 0.5, `bright` false, `color` null,
`luminosity` 0, `saturation` 0, `contrast` 0, `shadows` 0, `darkness.min` 0, `darkness.max` 1; `base` `hue` 0,
`intensity` 0, `luminosity` 0, `saturation` 0, `shadows` 0; `dark` `hue` 0.7139 (257/360 rounded), `intensity` 0,
`luminosity` -0.25, `saturation` 0, `shadows` 0.

Columns `base` and `dark` list hue, intensity, luminosity, saturation, shadows.

| Mood | darknessLevel | globalLight | base | dark |
|---|---|---|---|---|
| dusk | 0.45 | defaults (off) | 0.08, 0.3, 0, 0.1, 0.2 | 0.7139, 0.3, -0.25, 0, 0 |
| night | 0.8 | defaults (off) | defaults | 0.6389, 0.4, -0.3, 0, 0.3 |
| cave | 0.9 | defaults (off) | defaults | 0.0833, 0.1, -0.4, -0.3, 0.5 |
| underdark | 1 | defaults (off) | defaults | 0.75, 0.4, -0.5, -0.2, 0.6 |
| sunny | 0 | enabled true, bright true, the rest defaults | 0.1389, 0.2, 0.1, 0.1, 0.3 | defaults |

These values are a proposal the controller checks under the owner's authority and lists for the owner.

---

# Phase 1: failing tests

Every phase-1 task writes tests (and the helpers and tooling it names) and runs them to show each fails for the
stated reason: the feature is missing (an import that does not resolve, a member that is not a function, a tool not
listed). A test that passes now stops the lane, except a test the task names as pinning tooling or kept behaviour. Each
task ends with `npx eslint <the files it wrote>` clean and a commit in its repository. No phase-1 task writes product
code (`src/`, `lang/`, `skills/`), except T3's one-line `L/src/index.js` and `L/lang/en.json` skeletons that the
build needs.

### T1: Wiretap unit and integration tests for `ctx.core.approveChange`

Context: the owner chose a public Wiretap "ask the GM" call for add-ons (design §6.1, §10 "Stale preset save" and
"Turn grants"). This task writes its unit and integration tests. Load skills `wiretap:wiretap-codebase-core`,
`wiretap:wiretap-write-approval`, `wiretap:wiretap-scripts`, `wiretap:wiretap-build-test`. Read the Interfaces block
"Wiretap" above.

**Files:**
- Create: `W/tests/unit/approveChange.test.js`, `W/tests/integration/approveChange.test.js`
- Modify: `W/tests/unit/scriptCore.test.js`

**Interfaces:**
- Consumes (written in I1): `approveChange(params, { approval, owner })` from
  `W/src/bridge/approvals/approveChange.js`; `scriptCore.approveChange`, `scriptCore.stopIfCancelled`,
  `bindCore(approval, owner)` from `W/src/bridge/scripts/core.js`; `buildContext` from `W/src/bridge/scripts/ctx.js`.
- Existing helpers to copy: `approvalAnswering` (`W/tests/unit/resetFog.test.js:35-48`), `startAgentGm` and
  `choose` (`W/tests/integration/agentApproval.test.js:16-140`, harness `W/tests/integration/mcpHarness.js`).

- [ ] **Step 1: Branch.** In `W`: `git switch -c m26-approve-change` from `main` (leave the two untracked `.bat`
  files alone).
- [ ] **Step 2: Unit tests.** `W/tests/unit/approveChange.test.js`: `globalThis.game` as in resetFog.test.js with
  `settings.get` reading a `stored` object; `ITEMS = [{ label: 'blue glow', type: 'Light preset' }]`;
  `OWNER = 'wiretap-lumen'`. A fake approval for need inspection is `{ uncovered: vi.fn((needs) => needs), ask:
  vi.fn(async () => 'window'), stopIfCancelled: vi.fn() }`.

~~~js
describe('approveChange', () => {
   it('returns at once under Always allow without asking'); // stored.worldChanges 'allow' -> resolves undefined;
   //   request not called
   it('refuses under Always deny with GATE_DENIED naming worldChanges, without asking'); // rejects toMatchObject
   //   { code: GATE_DENIED, message: permissionDenial('world', 'change') }; request not called
   it('asks under World changes with the items as rows, the reason and the detail'); // 'ask', answer once; items
   //   [{ label: 'blue glow', type: 'Light preset' }, { label: 'dusk', type: 'Mood preset' }], reason 'MOCK_REASON',
   //   detail 'New preset: bright=2' -> resolves undefined; request called once; asked.keys ['world.change'];
   //   asked.reason 'MOCK_REASON'; asked.detail 'New preset: bright=2'; asked.rows toEqual [objectContaining({
   //   area: 'world', action: 'change', count: 2, types: ['Light preset', 'Mood preset'],
   //   names: ['blue glow', 'dusk'] })]
   it('builds one need per item named <owner>:<label>'); // fake approval -> uncovered.mock.calls[0][0] toEqual
   //   [{ area: 'world', action: 'change', uuid: 'wiretap-lumen:blue glow', documentName: 'Light preset',
   //   name: 'blue glow', container: null }]
   it('cleans the label and type as document names are cleaned'); // label 'a‮b' -> need name equals
   //   cleanForApproval('a‮b', SUMMARY_TEXT_MAX_BYTES).trim() (imports from W/shared/logText.js and
   //   W/shared/approvalAsk.js)
   it('a deny is APPROVAL_DENIED'); // answer { answer: 'deny', cause: 'denied', route: 'window' }
   it('Approve for this turn covers the next call of the same connection without asking'); // one grant store, two
   //   createCallApproval with CONNECTION; first answers { answer: 'turn', route: 'window' } -> both resolve;
   //   request called once in total
   it('a dry run asks nothing'); // 'ask', dryRun true -> resolves; request not called
   it('a dry run under Always deny is still GATE_DENIED');
   it('refuses Ask when the caller cannot ask: GATE_DENIED'); // approval undefined, 'ask'
   it('a cancelled call is APPROVAL_DENIED'); // aborted signal, 'ask' (as resetFog.test.js 'stops without sending')
   it.each([
      ['an unknown area', { area: 'scenes' }],
      ['an unknown action', { action: 'create' }],
      ['no items', { items: [] }],
      ['items that are not a list', { items: 'blue glow' }],
      ['an empty label', { items: [{ label: '', type: 'Light preset' }] }],
      ['a missing type', { items: [{ label: 'blue glow' }] }],
      ['a reason over 500 characters', { reason: 'x'.repeat(501) }],
      ['a detail that is not text', { detail: 5 }],
      ['a dryRun that is not a boolean', { dryRun: 'yes' }],
   ])('refuses %s with ARGS_INVALID and asks nothing', ...); // base { area: 'world', action: 'change', items: ITEMS }
   //   spread with the case; 'ask'; rejects { code: 'ARGS_INVALID' }; request not called
});
describe('ctx.core.approveChange', () => {
   it('buildContext binds the call approval and the tool module as the owner'); // buildContext({ ...a valid plugin
   //   definition (read W/src/bridge/scripts/ctx.js for the fields it reads), moduleId: 'MOCK-module' }, signal, log,
   //   fakeApproval).core.approveChange({ area: 'world', action: 'change', items: ITEMS }) under 'ask' ->
   //   fakeApproval.uncovered needs[0].uuid 'MOCK-module:blue glow'
   it('a script cannot pass its own approval or owner'); // params also carry approval: otherFake, owner: 'evil' ->
   //   the bound fake is used, uuid still 'MOCK-module:blue glow', otherFake untouched
   it('a definition with no moduleId owns its needs as wiretap'); // uuid 'wiretap:blue glow'
   it('ctx.core.stopIfCancelled calls the call approval\'s stopIfCancelled'); // called once
   it('the unbound scriptCore.approveChange cannot ask: GATE_DENIED under Ask, and resolves under Always allow');
   it('the unbound scriptCore.stopIfCancelled does nothing'); // returns undefined
});
~~~

- [ ] **Step 3: scriptCore.test.js.** The sorted key list (line 69) gains `'approveChange'` and `'stopIfCancelled'`.
  The test at line 128 ("keeps every member that does not write as the original") leaves out these two as well. Add:
  `it('bindCore binds approveChange and stopIfCancelled to the call approval and owner')`:
  `bindCore(fake, 'MOCK-module')`; its `approveChange` under 'ask' gives `fake.uncovered` a need with uuid
  `'MOCK-module:blue glow'`; its `stopIfCancelled()` calls `fake.stopIfCancelled` once; `bindCore(fake)` (no owner)
  gives uuid `'wiretap:blue glow'`.
- [ ] **Step 4: Integration test.** `W/tests/integration/approveChange.test.js` copies agentApproval.test.js's
  setup (the `game` stub returns `'agent'` for `endpointKind` and `'ask'` for `worldChanges`), with the GM's
  answer running `approveChange({ area: 'world', action: 'change', items: [{ label: 'MOCK_PRESET', type: 'Light
  preset' }], reason: 'MOCK_REASON', detail: 'New preset: bright=2' }, { approval, owner: 'wiretap-lumen' })` in place
  of `approveWrite`:

~~~js
it('the agent client question names the item and its type, the detail and the reason'); // 'Approve this request'
//   -> text 'written'; onElicit once; its params.message toContain ': 1 (Light preset): MOCK_PRESET',
//   toContain 'New preset: bright=2', toContain 'MOCK_REASON'
it('Approve for this turn answers the next call with no question'); // two calls 'written', onElicit once
it('Deny refuses with APPROVAL_DENIED and writes nothing'); // 'Deny' -> result text contains 'APPROVAL_DENIED';
//   writes []
~~~

- [ ] **Step 5: Red run.** `npx vitest run tests/unit/approveChange.test.js tests/unit/scriptCore.test.js
  tests/integration/approveChange.test.js` in `W`. Expected: approveChange.test.js and the integration file fail to
  import `~/bridge/approvals/approveChange.js` (or its relative path); scriptCore.test.js fails the key list and the new
  bindCore test; every other scriptCore test passes. Save the summary to `W/debug/dumps/m26-T1-red.txt`.
- [ ] **Step 6: Commit** in `W`: `test: failing tests for ctx.core.approveChange`.

### T2: Wiretap e2e: the core call through the fixture plugin

Context: design §7 "Wiretap: the core call through a plugin fixture tool with Ask". Load skills
`wiretap:wiretap-plugin-api`, `wiretap:wiretap-write-approval`, `wiretap:wiretap-build-test`. Written now, run red
in T10 and green in I1.

**Files:**
- Modify: `W/tests/e2e/plugin-fixture/index.js`, `W/tests/e2e/pluginTools.spec.js`

**Interfaces:**
- Produces: the fixture tool `wiretap-e2e-plugin__approve` (listed as `wiretap-e2e-plugin__approve` to the MCP client):
  `inputSchema { type: 'object', properties: { label: { type: 'string' } }, required: ['label'],
  additionalProperties: false }`, `mutates: true`, `requires: 'api'`, `version: '1.0.0'`, description `'Asks the GM
  to approve a change to a named fixture item, then returns the label.'`; handler:
  `await ctx.core.approveChange({ area: 'world', action: 'change', items: [{ label: args.label, type: 'Fixture item'
  }], reason: 'MOCK_REASON' }); ctx.core.stopIfCancelled(); return { approved: args.label };`. `FixtureState` gains
  `approveOutcome` (what `registerTool` returned for it; null before the hook).
- Consumes: the window selectors of `W/tests/e2e/writeApproval.spec.js` (`.wiretap-write-approval`, rows
  `[data-row="world.change"]`, `.wiretap-approval__count`, buttons `.wiretap-approval__buttons button` nth 0 approve
  this request, nth 2 deny) and its `setPermissions(page, keys, value)` from `W/tests/e2e/gates.js` with the record and
  restore it uses.

- [ ] **Step 1: The fixture tool** as above, registered in the same `wiretap.registerTools` handler after `pixel`.
- [ ] **Step 2: The spec.** The existing assertion on the fixture state (`toEqual`) gains
  `approveOutcome: { ok: true, name: 'wiretap-e2e-plugin__approve' }` (the shape the other outcomes have). New tests
  inside `test.describe('wiretap plugin tools')`, each allowing the fixture (`allowedPluginModules`) as the existing
  call tests do, `setPermissions(page, ['worldChanges'], 'ask')` (restored after the test as writeApproval.spec.js
  restores it), and the human endpoint the window needs:

~~~js
test('approveChange asks the GM under World changes and returns after Approve this request'); // start the call;
//   the window shows [data-row="world.change"] with count 1 and text containing 'MOCK label' and 'Fixture item' and
//   'MOCK_REASON' (timeout POLL_MS); click nth(0); result not an error, JSON { approved: 'MOCK label' }
test('approveChange denied by the GM is APPROVAL_DENIED'); // click nth(2); result isError, text contains
//   'APPROVAL_DENIED'
test('approveChange under Always deny is GATE_DENIED naming worldChanges, with no window'); // setPermissions deny;
//   isError, text contains 'GATE_DENIED' and 'worldChanges'; the window count stays 0
~~~

- [ ] **Step 3: Check.** `npx playwright test --list tests/e2e/pluginTools.spec.js` in `W` lists the three new tests
  (no Foundry needed). `npx vitest run tests/unit/pluginFixtureInstall.test.js` passes (pins kept behaviour).
- [ ] **Step 4: Commit** in `W`: `test: e2e for approveChange through the fixture plugin`.

### T3: Lumen scaffold: tooling, manifest, e2e harness

Context: design §3 "Module scaffold (new repository): plain JavaScript and tooling copied from wiretap-markup". Phase
1 owns it because every lumen test needs it. Load skills `wiretap:wiretap-markup` (its Tests section names every e2e
helper) and `wiretap:wiretap-build-test`. `L` is on branch `m1-lighting` and holds only
`docs/specs/2026-12-05-wiretap-lumen-m1-lighting-design.md` and this plan.

**Files:**
- Create (copied from `M` and adapted as listed): `L/package.json` (name `wiretap-lumen`, version `0.0.1`, description
  `Agent tools that light a scene through Wiretap: presets, window daylight, moods.`, the same scripts and the same
  devDependencies, nothing added), `L/package-lock.json` (by `npm install`), `L/vite.config.mjs`,
  `L/vitest.config.mjs`, `L/eslint.config.js`, `L/playwright.config.mjs`, `L/jsconfig.json`, `L/.gitignore`,
  `L/LICENSE`, `L/.claude/settings.json`, `L/.claude/CLAUDE.md` (markup's with "Wiretap Markup" and the skill name
  changed to Wiretap Lumen and `wiretap:wiretap-lumen`), `L/scripts/check-module-build.mjs`,
  `L/scripts/e2e-foundry-server.mjs`, `L/scripts/lib/moduleBuildCheck.mjs`, `L/scripts/lib/superviseServer.mjs`
- Create: `L/module.json` (markup's with id `wiretap-lumen`, title `Wiretap Lumen`, the description above, version
  `0.0.1`, urls under `https://github.com/Solidor777/wiretap-lumen` and download `wiretap-lumen.zip`, and
  `relationships.requires: [{ "id": "wiretap", "type": "module", "compatibility": { "minimum": "0.0.2" } }]`),
  `L/lang/en.json` (`{ "WIRETAP_LUMEN": {} }`), `L/src/index.js` (one module JSDoc comment and nothing else, so the
  build has an entry)
- Create e2e helpers (copied and adapted): `L/tests/e2e/{fixtures,global-setup,global-teardown,mcp,paths,ports,
  scenes,sidecar,users,worldState}.js` and new `L/tests/e2e/lights.js`
- Create infrastructure tests (copied): `L/tests/unit/{lineWidth,noPermanentDelete,noWallClockBounds,moduleBuildCheck,
  SuperviseServer,e2eMcp,e2eWorldState}.test.js` and new `L/tests/unit/moduleManifest.test.js`

**Interfaces:**
- Produces: `E2E_SCENE_PREFIX = 'Wiretap Lumen E2E '` and `createTestScene(page, { name, width?, height?, gridSize?,
  gridDistance?, padding?, extraLevels? })` → `{ id, uuid, levelIds, sceneX, sceneY }` (markup's without background
  options and without the synthetic map: lumen scenes have no background; `gridDistance` default 5 sets `grid.distance`;
  created with `active: false`), `deleteRecordedScenes`, `sweepPrefixedScenes` (`scenes.js`); `recordWorldState`,
  `restoreWorldState`, `restorePendingWorldState`, `enableModules`, `useAgentEndpoint`, `useHumanEndpoint`, `setSetting`
  (`worldState.js`, `MODULE_IDS = ['wiretap', 'wiretap-lumen']`, `SETTING_IDS` = `wiretap.allowedPluginModules`,
  `wiretap.mapChanges`, `wiretap.mapDeletes`, `wiretap.worldChanges` and `wiretap-lumen.presets`; the endpoint kind is
  handled as markup's `useAgentEndpoint` and `useHumanEndpoint` do); `connectMcp`, `callTool` (`mcp.js`, unchanged); in
  `lights.js`: `readLights(page, sceneId)` → `[{ id, x, y, elevation, levels: string[] (sorted), rotation, hidden,
  config: object (toObject of the light's config), flag: string | undefined }]` in collection order (`flag` =
  `flags['wiretap-lumen']?.preset`), `createWindowWall(page, sceneId, { c, dir, move, light, levels })` →
  `Promise<string>` the wall id (`sight` 20, `sound` 20), `readEnvironment(page, sceneId)` → the scene's `environment`
  as a plain object, `readPresetSetting(page)` → `game.settings.get('wiretap-lumen', 'presets')` as a plain object,
  `approvalWindow(page)` → the locator `.wiretap-write-approval`, `clickApproval(page, index)` (index 0 approve this
  request, 2 deny; timeout 1000 ms).
- `global-setup.js`: builds and `check:build`s Wiretap then lumen, restores pending world state, sweeps prefixed
  scenes; no synthetic map.

- [ ] **Step 1: Copy and adapt** the files above. In copied code replace every `wiretap-markup` id, prefix, path and
  title with lumen's; drop markup-only parts (synthetic map, background, `windowStyle` and `mergeTolerance` settings,
  wall and region readers). Keep every comment true for lumen.
- [ ] **Step 2: `npm install`** in `L` (writes `node_modules/` and `package-lock.json`).
- [ ] **Step 3: moduleManifest.test.js.**

~~~js
it('requires Wiretap 0.0.2 or later, the version that ships ctx.core.approveChange'); // module.json
//   relationships.requires toEqual [{ id: 'wiretap', type: 'module', compatibility: { minimum: '0.0.2' } }]
it('loads dist/index.js and the English texts'); // esmodules ['dist/index.js']; languages[0].path 'lang/en.json'
it('names the same version as package.json'); // module.json version === package.json version === '0.0.1'
~~~

- [ ] **Step 4: Checks.** In `L`: `npm test` passes every test this task wrote (these pin tooling; they are green by
  design); `npm run build && npm run check:release` passes; `npx eslint .` is clean; `npx playwright test --list`
  lists no test and exits without error.
- [ ] **Step 5: Commit** in `L`: `chore: scaffold wiretap-lumen from wiretap-markup's tooling`.

### T4: Lumen tests: errors, fields, shipped presets, store, editor model, editor HTML, settings, target

Context: design §6.2 (presets, editor), G1, G2, G4, §9 "Daylight", "Deleted presets", §10 "Mood fields". Read this
plan's Interfaces (lumen) and "Shipped preset values". Load skill `wiretap:wiretap-markup` for the test patterns lumen
copies (`M/tests/unit/errors.test.js`, `settings.test.js`, `target.test.js`).

**Files:**
- Create: `L/tests/unit/{errors,fields,shipped,store,editorModel,editorApp,settings,target}.test.js`

**Interfaces:**
- Consumes: `L/src/errors.js`, `L/src/constants.js`, `L/src/presets/{fields,shipped,store,editorModel,editorApp}.js`,
  `L/src/settings.js`, `L/src/scene/target.js` (all written in I2 and I3).
- `ANIMATIONS = ['torch', 'flame', 'pulse']` wherever `animationTypes` is needed.

- [ ] **Step 1: errors, fields, shipped.**

~~~js
// errors.test.js
it('LumenError has its code and the message CODE: text'); // new LumenError('FIELD_INVALID', 'x') -> code, message
//   'FIELD_INVALID: x', instanceof Error
it('cuts a long message to 256 UTF-8 bytes'); // text 'é'.repeat(300) -> TextEncoder length <= 256
// fields.test.js
it('the tables hold exactly these keys in this order'); // LIGHT_FIELDS keys, PLACE_FIELDS keys (+ 'rotation'),
//   MOOD_FIELDS keys, each list as in the Interfaces block
it('reads every kind of light field'); // parseFieldList(['bright=4', 'dim=8', 'color=#FF9329', 'alpha=0.4',
//   'angle=90', 'animation.type=torch', 'animation.speed=5', 'animation.intensity=6', 'darkness.min=0',
//   'darkness.max=0.5'], LIGHT_FIELDS, { animationTypes: ANIMATIONS, label: 'lights[0]' }) toEqual { bright: 4,
//   dim: 8, color: '#ff9329', alpha: 0.4, angle: 90, 'animation.type': 'torch', 'animation.speed': 5,
//   'animation.intensity': 6, 'darkness.min': 0, 'darkness.max': 0.5 }
it("'none' clears the colour and the animation"); // ['color=none', 'animation.type=none'] -> nulls
it('undefined and an empty list give no values'); // {} both
it.each(['bright', 'glow=1', 'bright=-1', 'bright=abc', 'alpha=2', 'angle=361', 'animation.speed=2.5',
   'animation.intensity=0', 'color=red', 'animation.type=sparkle', 'rotation=90'])(
   'refuses %s with FIELD_INVALID naming the entry'); // LIGHT_FIELDS; code FIELD_INVALID; message starts
//   'FIELD_INVALID: lights[0]: ' and contains the entry text
it('refuses a key given twice'); // ['dim=1', 'dim=2']
it('reads rotation as a place field'); // PLACE_FIELDS, ['rotation=90'] -> { rotation: 90 }
it('reads every mood field'); // ['darknessLevel=0.9', 'globalLight.enabled=true', 'globalLight.bright=false',
//   'globalLight.color=#ffeecc', 'base.hue=0.5', 'dark.luminosity=-0.5'] -> typed values
it.each(['base.hue=1', 'dark.luminosity=-1.5', 'globalLight.enabled=yes', 'darknessLevel=2'])(
   'refuses the mood entry %s');
it('checkRanges refuses darkness.min above darkness.max and accepts equal ends'); // { 'darkness.min': 0.6,
//   'darkness.max': 0.5 } -> FIELD_INVALID 'FIELD_INVALID: torch: darkness.min is above darkness.max'; 0.5 and
//   0.5 pass; the globalLight pair likewise
// shipped.test.js
it('ships the nine light presets in order'); // names torch, candle, lamp, brazier, campfire, fire, magical,
//   generic, daylight
it('ships the five moods in order'); // dusk, night, cave, underdark, sunny
it('every preset holds every field of its kind and nothing else'); // Object.keys sorted equal the table's sorted
it('the shipped light values are the agreed ones'); // SHIPPED_LIGHTS toEqual the full "Shipped preset values"
//   light table, written out in the test (none as null)
it('the shipped moods are the agreed ones'); // SHIPPED_MOODS toEqual the mood table over MOOD_DEFAULTS
it("MOOD_DEFAULTS are Foundry's initial environment values"); // the "MOOD_DEFAULTS" list
it('every shipped value passes its own field table'); // each preset's fields written back as key=value strings
//   (null as none) and parsed with its table and ANIMATIONS toEqual the fields
it('shippedPresets returns a copy the caller may change'); // mutate a copy; a second call is unchanged
it('isShipped knows the shipped names per kind'); // ('light', 'daylight') true; ('mood', 'torch') false
it('newPresetFields gives a light the generic fields and a mood the defaults');
~~~

- [ ] **Step 2: store, editor model.**

~~~js
// store.test.js (settings fake: { get: vi.fn(() => stored), set: vi.fn(async () => {}) })
it('readPresets returns a deep copy of the stored presets'); // mutate the result; stored unchanged
it('findPreset finds by kind and exact name'); // ('light', 'torch') found; ('mood', 'torch') undefined
it('writePresets stores the whole value under wiretap-lumen.presets'); // set called with ('wiretap-lumen',
//   'presets', value)
it.each(['blue glow', 'a', 'x'.repeat(40), 'lamp-2'])('checkPresetName accepts %s');
it.each(['', ' a', 'a ', 'A', 'none', 'x'.repeat(41), 'a_b', 42, undefined])(
   'checkPresetName refuses %s with PRESET_NAME_INVALID');
// editorModel.test.js (start from shippedPresets())
it('addPreset adds a light preset with the generic fields at the end'); // and a mood with MOOD_DEFAULTS
it('addPreset refuses a taken name with PRESET_NAME_TAKEN'); // 'torch'
it('duplicatePreset copies the fields under the new name');
it('renamePreset renames a GM-added preset and refuses a shipped one with PRESET_SHIPPED');
it('deletePreset deletes a GM-added preset and refuses a shipped one with PRESET_SHIPPED'); // daylight included
it('resetPreset restores a shipped preset and refuses a GM-added one with PRESET_NOT_SHIPPED');
it('updatePresetFields merges values, refuses foreign keys and a broken darkness range'); // FIELD_INVALID
it('a missing name is PRESET_NOT_FOUND'); // for duplicate, rename, delete, reset, update
it('leaves its input untouched'); // deep copy before equals input after, for every function
~~~

- [ ] **Step 3: editor HTML, settings, target.**

~~~js
// editorApp.test.js (localize = (key) => key)
it('lists the light and the mood presets as select buttons'); // 9 [data-kind="light"] and 5 [data-kind="mood"]
//   buttons [data-action="select"]; check by counting occurrences of data-name= in each list's markup
it('shows one input per field of the selected preset, named by the field key'); // selected torch: 10 inputs or
//   selects, one named by each LIGHT_FIELDS key; bright value "4"; the animation select has 'none' first and
//   'torch' selected
it('escapes preset names and the message'); // a GM-added preset named 'a<b' (inserted directly into state) shows
//   'a&lt;b'; message '<x>' shows '&lt;x&gt;'
it('disables rename and delete for a shipped preset and reset for a GM-added one');
it('createPresetEditorClass extends the given base with the editor options and actions'); // class FakeBase
//   { static DEFAULT_OPTIONS = {} }; the result's prototype chain holds FakeBase; DEFAULT_OPTIONS.id
//   'wiretap-lumen-presets'; Object.keys(DEFAULT_OPTIONS.actions).sort() toEqual ['add', 'delete', 'duplicate',
//   'rename', 'reset', 'save', 'select']
// settings.test.js
it('registers the presets world setting with the shipped defaults and the editor menu'); // register called
//   with ('wiretap-lumen', 'presets', objectContaining({ scope: 'world', config: false, type: Object,
//   default: shippedPresets() })); registerMenu with ('wiretap-lumen', 'presetEditor', objectContaining({ type:
//   EditorClass, restricted: true, icon: 'fas fa-lightbulb' }))
// target.test.js (env { game: { scenes: { viewed, get } } }, scene.levels a Map-like with get and values)
it('resolveScene defaults to the viewed scene and refuses an unknown id with SCENE_NOT_FOUND');
it('resolveLevel defaults to the initial level and refuses an unknown id with LEVEL_NOT_FOUND');
it('sceneLevelIds lists the level ids in collection order');
~~~

- [ ] **Step 4: Red run.** `npx vitest run tests/unit/{errors,fields,shipped,store,editorModel,editorApp,settings,
  target}.test.js` in `L`: every file fails to import its module from `~/`. Save the summary to
  `L/debug/dumps/T4-red.txt`.
- [ ] **Step 5: Commit** in `L`: `test: failing tests for lumen presets, editor and settings`.

### T5: Lumen tests: light data, windows, place_lights

Context: design §6.3, §6.4, G4, G5, §9 "Levels", "Coordinates", "Daylight", §10 "Window test", "Bad input". Read this
plan's Interfaces, "Tool definitions", "Tool behaviour" (place_lights) and "Shipped preset values".

**Files:**
- Create: `L/tests/unit/{lightData,window,placeLights}.test.js`

**Interfaces:**
- Consumes: `L/src/lights/{lightData,window}.js`, `L/src/tools/placeLights.js` (`placeLightsTool`,
  `placeLightsHandler`), `shippedPresets`.
- Fakes for placeLights.test.js: `scene = { id: 'SCENE00000000001', uuid: 'Scene.SCENE00000000001', grid: { size:
  100, distance: 5 }, walls: new Map(...), lights: new Map() }`; `level = { id: 'LEVEL0000000001', elevation:
  { base: 0 } }`; `deps = { resolveScene: () => scene, resolveLevel: () => level, readPresets: () =>
  shippedPresets(), animationTypes: () => ['torch', 'flame', 'pulse'] }`; `ctx.core.createDocuments` a `vi.fn`
  returning one row `{ uuid: 'Scene.SCENE00000000001.AmbientLight.LIGHT' + i padded to 16, name: '', type: 'base' }`
  per data item; `ctx.core.viewNumbers` a `vi.fn((scene, level, kind) => kind === 'walls' ? WALL_NUMBERS :
  LIGHT_NUMBERS)` with the created ids as `l1`, `l2`, ...; window walls `{ id, c: [100, 100, 300, 100], dir, move: 20,
  light: 10 }` in `scene.walls` and `WALL_NUMBERS` (`w1`).

- [ ] **Step 1: lightData and window.**

~~~js
// lightData.test.js
it("FOUNDRY_LIGHT_DEFAULTS are Foundry's LightData initial values"); // the list in the Interfaces block
it('lightValues layers defaults, the preset and the overrides, and drops rotation'); // generic preset,
//   { dim: 10, rotation: 90 } -> dim 10, bright 4, no rotation key
it('lightValues checks the darkness range'); // { 'darkness.min': 0.8, 'darkness.max': 0.2 }, label 'lights[3]'
//   -> FIELD_INVALID, message contains 'lights[3]'
it('toConfig scales radii by grid distance and rounds to 2 decimals'); // bright 1.234, dim 2.5, gridDistance 5
//   -> bright 6.17, dim 12.5; torch at gridDistance 1.5 -> bright 6, dim 12; nested animation and darkness objects
it('configPatches gives one set patch per light field present, in table order'); // { dim: 2, color: null } at
//   distance 5 -> [{ path: 'config.dim', value: 10, op: 'set' }, { path: 'config.color', value: null, op: 'set' }]
it('currentValues reads a placed config back in grid spaces'); // config bright 20, dim 40, distance 5 -> 4 and 8
// window.test.js (wall ends a = { x: 100, y: 100 }, b = { x: 300, y: 100 })
it.each([[20, 10, true], [20, 0, true], [20, 30, true], [20, 20, false], [20, 40, false], [0, 10, false]])(
   'isWindowWall with move %i and light %i is %s');
it('dir LEFT of a wall faces +y and dir RIGHT faces -y'); // { x: 0, y: 1 } and { x: 0, y: -1 } (toBeCloseTo)
it('an inside point wins over the wall direction'); // dir 1, inside { x: 200, y: 50 } -> { x: 0, y: -1 }
it('an inside point on the window line is LIGHT_INVALID');
it('no inside point and a two-sided wall is ROOM_SIDE_NEEDED'); // dir 0, label 'lights[0]' in the message
it('windowPlacement puts the light at the middle, facing into the room'); // normal (0, 1), gridSize 100 ->
//   { x: 200, y: 100, rotation: 0, lengthSpaces: 2 }; normal (0, -1) -> rotation 180; a wall (100, 100)-(100, 300)
//   with its left normal (-1, 0) -> rotation 90
it('windowRadii makes dim 1.5 spaces per space of window and keeps the preset ratio'); // (2, { bright: 2, dim: 4 })
//   -> { bright: 1.5, dim: 3 }; (2, { bright: 2, dim: 0 }) -> { bright: 0, dim: 3 }
~~~

- [ ] **Step 2: place_lights.**

~~~js
it('places a torch from its preset with the preset flag'); // { lights: [{ at: [500.4, 399.6], preset: 'torch' }] }
//   -> createDocuments once with { documentName: 'AmbientLight', parentUuid: 'Scene.SCENE00000000001', data: [{
//   x: 500, y: 400, elevation: 0, levels: ['LEVEL0000000001'], rotation: 0, hidden: false, config: { bright: 20,
//   dim: 40, color: '#ff9329', alpha: 0.4, angle: 360, animation: { type: 'torch', speed: 5, intensity: 5 },
//   darkness: { min: 0, max: 1 } }, flags: { 'wiretap-lumen': { preset: 'torch' } } }] }; result
//   { lights: [{ id: <created id>, number: 'l1' }] }
it('fields override the preset'); // torch + ['dim=10', 'color=#00ff00'] -> config dim 50, color '#00ff00'
it('a light with no preset takes Foundry defaults for unset fields and carries no flag'); // ['bright=2', 'dim=3',
//   'color=#3366ff', 'animation.type=pulse'] -> config bright 10, dim 15, alpha 0.5, angle 360, animation { type:
//   'pulse', speed: 5, intensity: 5 }, darkness { min: 0, max: 1 }; no flags key
it('radii scale with the scene grid distance'); // grid.distance 1.5 -> torch config bright 6, dim 12
it('hidden places the light off'); // hidden true -> data hidden true
it('rotation places a cone facing its way'); // preset daylight with at [100, 100], ['rotation=45'] -> rotation 45
it('a window wall named by view number gives a daylight cone facing the room'); // { wall: 'w1' }, wall dir 1 ->
//   x 200, y 100, rotation 0, config bright 7.5, dim 15, angle 120, color '#fff4d6', alpha 0.25, darkness
//   { min: 0, max: 0.5 }, flag 'daylight'
it('a wall named by id works the same');
it('an inside point wins over a one-sided window wall'); // { wall: 'w1', at: [200, 50] } -> rotation 180
it('a segment window needs no wall'); // { window: [100, 100, 300, 100], at: [200, 150] } -> rotation 0, x 200
it('window radii from fields win over the window length'); // { wall: 'w1', fields: ['dim=6'] } -> config dim 30
it('refuses a segment with no inside point with ROOM_SIDE_NEEDED');
it('refuses a wall that is not a window with WALL_NOT_WINDOW'); // move 0; and light 20
it('refuses an unknown wall with WALL_NOT_FOUND'); // 'w9' and an unknown id
it('refuses wall and window together, a plain light without at, and a zero-length window with LIGHT_INVALID');
it('refuses an empty lights list with LIGHT_INVALID');
it('one bad light refuses the whole call and creates nothing'); // lights[1] preset 'nope' -> PRESET_NOT_FOUND,
//   message contains 'lights[1]'; createDocuments not called
it('creates every light in one createDocuments call'); // three lights -> one call with three data items
it('passes a Foundry error from createDocuments through'); // createDocuments rejects
//   Object.assign(new Error('VALIDATION_FAILED: x'), { code: 'VALIDATION_FAILED' }) -> rejects with that code
~~~

- [ ] **Step 3: Red run.** `npx vitest run tests/unit/{lightData,window,placeLights}.test.js` in `L`: each fails to
  import its module. Save to `L/debug/dumps/T5-red.txt`.
- [ ] **Step 4: Commit** in `L`: `test: failing tests for light data, windows and place_lights`.

### T6: Lumen tests: filters, selection and paging, find_lights, edit_lights

Context: design §6.5, §6.6, §9 "Levels", "Filters and hand-placed lights", "Deleted presets", "Mixed edits", §10
"Re-applying a preset". Read this plan's Interfaces, "Tool definitions" and "Tool behaviour" (find_lights,
edit_lights).

**Files:**
- Create: `L/tests/unit/{where,select,findLights,editLights}.test.js`

**Interfaces:**
- Consumes: `L/src/lights/{where,select}.js`, `L/src/tools/{findLights,editLights}.js`.
- Fakes: a light is `{ id, uuid: scene.uuid + '.AmbientLight.' + id, x, y, hidden, levels: new Set(...), config: {
  bright, dim, color, alpha, angle, animation: { type, speed, intensity }, darkness: { min, max } }, flags }`; the scene
  has `lights: new Map()`, `grid: { size: 100, distance: 5 }` and two levels `LEVEL0000000001`, `LEVEL0000000002`;
  `ctx.core.viewNumbers(sceneId, levelId, 'lights')` returns the ids on that level as `l1`... (a light with empty
  `levels` is on both); `ctx.core.updateDocuments` and `deleteDocuments` are `vi.fn` returning a row per uuid
  (`{ uuid, changed: ['hidden'] }` and `{ uuid, name: '', type: 'base' }`).

- [ ] **Step 1: where and select.**

~~~js
// where.test.js
it('reads every filter'); // ['region=0,0,500,400', 'near=100,100,50', 'preset=torch', 'state=off',
//   'animation=none'] -> { region: [0, 0, 500, 400], near: [100, 100, 50], preset: 'torch', state: 'off',
//   animation: null }; 'preset=none' -> preset null
it.each(['region=0,0,0,10', 'region=1,2,3', 'near=1,2,0', 'state=dim', 'colour=red', 'preset', 'preset=', ])(
   'refuses %s with WHERE_INVALID naming it');
it('refuses a filter given twice');
it('matches each filter'); // region edges inclusive; near distance equal to r inside; preset by flag; preset null
//   for no flag; state on = not hidden; animation by type and null for none
// select.test.js
it('numbers lights per level and lists a light on every level once, at its first level');
it('lightRow gives number, id, level, position, preset, on and darkness'); // { number: 'l2', id, level,
//   at: [x, y], preset: 'torch' | null, on: true, darkness: [0, 1] }
it('the cursor round-trips an index'); // decodeCursor(encodeCursor(37)) === 37
it('refuses a cursor it did not issue'); // 'abc', encodeCursor(-1), the base64url text of '{}' and of '[1.5]'
//   (decodeCursor), and pageRows(rows, encodeCursor(rows.length)) -> CURSOR_INVALID
it('pages 200 lights within 4000 B and the cursors cover every row once in order'); // 200 rows; follow nextCursor
//   until absent; each page's UTF-8 JSON length <= 4000; concatenated ids equal all ids in order; total 200 on
//   every page
it('a page holds at least one row'); // one row larger than 4000 B on its own is still returned alone
it('no rows and no cursor give an empty page'); // pageRows([]) toEqual { rows: [], total: 0 }
~~~

- [ ] **Step 2: find_lights.**

~~~js
it('lists every level once without a level, in view number order'); // rows' level and number
it('a level limits the rows to the lights on it'); // a light with empty levels shows on the asked level
it('filters by region, near, preset, state and animation');
it('a preset filter finds lights of a deleted preset by name'); // flag 'old lamp' (no such preset) and
//   where ['preset=old lamp'] -> found
it('refuses a bad filter with WHERE_INVALID before reading the lights'); // viewNumbers not called
it('returns rows, total and nextCursor from pageRows');
~~~

- [ ] **Step 3: edit_lights.**

~~~js
it('switches lights off by view number in one update with the reason'); // { lights: ['l1', 'l2'], turn: 'off',
//   reason: 'MOCK_REASON' } -> updateDocuments once with { updates: [{ uuid: <l1>, patches: [{ path: 'hidden',
//   value: true, op: 'set' }] }, { uuid: <l2>, ... }], reason: 'MOCK_REASON' }; result { matched: 2, changed: 2,
//   deleted: 0, failures: [] }
it('a filter selects the lights it matches across levels'); // where ['state=on'] with no level
it('apply re-applies every preset field and sets the flag, leaving position, levels, elevation and hidden');
//   apply 'torch' on a light with alpha 0.9 and flag 'lamp' -> patches toEqual configPatches(torch values, 5) and
//   { path: 'flags.wiretap-lumen.preset', value: 'torch', op: 'set' }; no patch path is x, y, levels, elevation or
//   hidden
it('apply of a missing preset is PRESET_NOT_FOUND and writes nothing'); // update and delete not called
it('fields set single values in grid spaces over the current light'); // fields ['dim=3'] -> config.dim 15 only
it('fields after apply override the applied preset'); // apply torch + ['dim=10'] -> config.dim 50 in the patches
it('a field change that breaks a light's darkness range is that light's failure'); // fields ['darkness.min=0.6']
//   on a light with max 0.5 and one with max 1 -> failures [{ light: 'l1', code: 'FIELD_INVALID', text: <text> }];
//   the other light updated
it('move moves one light and refuses several with EDIT_INVALID'); // move [250.6, 300] -> patches x 251, y 300
it('delete deletes the selected lights in one call and takes no other change'); // deleteDocuments once with
//   { uuids: [...], reason }; delete + turn -> EDIT_INVALID, nothing called
it('unknown lights are failures and the rest are edited'); // ['l1', 'l9', 'NOTALIGHT000001'] -> failures with
//   LIGHT_NOT_FOUND for l9 and the id; matched 1
it('a light named twice is edited once');
it('refuses both lights and where, or neither, with SELECTION_INVALID');
it('refuses a call with no change with EDIT_INVALID');
it('an approval denial passes through'); // updateDocuments rejects { code: 'APPROVAL_DENIED' } -> rejects with it
~~~

- [ ] **Step 4: Red run.** `npx vitest run tests/unit/{where,select,findLights,editLights}.test.js` in `L`: each
  fails to import its module. Save to `L/debug/dumps/T6-red.txt`.
- [ ] **Step 5: Commit** in `L`: `test: failing tests for find_lights and edit_lights`.

### T7: Lumen tests: set_mood and save_preset

Context: design §6.7, §6.8, G2, G6, §10 "Mood is scene-wide", "Mood fields", "Stale preset save", "The preset
write". Read this plan's Interfaces, "Tool definitions", "Tool behaviour" (set_mood, save_preset) and "Shipped preset
values".

**Files:**
- Create: `L/tests/unit/{setMood,savePreset}.test.js`

**Interfaces:**
- Consumes: `L/src/tools/{setMood,savePreset}.js`, `shippedPresets`, `MOOD_FIELDS`.
- Fakes for savePreset.test.js: one `calls` array; `ctx.core.approveChange = vi.fn(async () => { calls.push('ask');
  })`; `ctx.core.stopIfCancelled = vi.fn(() => { calls.push('stop'); })`; `deps.writePresets = vi.fn(async () => {
  calls.push('write'); })`; `deps.readPresets` returning a copy of a `stored` value each call;
  `deps.animationTypes = () => ['torch', 'flame', 'pulse']`.

- [ ] **Step 1: set_mood.**

~~~js
it('applies a mood: every mood field under environment in one update'); // { scene, mood: 'cave' } ->
//   updateDocuments once; patches are the 21 MOOD_FIELDS keys in order as { path: 'environment.' + key, value,
//   op: 'set' } with cave's values (darknessLevel 0.9, dark.hue 0.0833, ...); result { scene: <id>, changed: <row> }
it('fields override the mood'); // cave + ['darknessLevel=0.7'] -> environment.darknessLevel 0.7
it("globalLight overrides the mood's"); // sunny + globalLight false -> environment.globalLight.enabled false
it('single values without a mood write only those keys'); // ['darknessLevel=0.3'] -> one patch
it('globalLight alone switches the global light'); // one patch environment.globalLight.enabled true
it('refuses an unknown mood with PRESET_NOT_FOUND and a call with nothing to set with NOTHING_TO_SET');
it('refuses a bad mood field with FIELD_INVALID and writes nothing');
it('passes the reason to the update and an approval denial through');
~~~

- [ ] **Step 2: save_preset.**

~~~js
it('a new light preset asks under World changes with its name and fields, then saves'); // { kind: 'light', name:
//   'blue glow', fields: ['bright=2', 'dim=4', 'color=#3366ff'], reason: 'MOCK_REASON' } -> approveChange called
//   once with { area: 'world', action: 'change', items: [{ label: 'blue glow', type: 'Light preset' }],
//   reason: 'MOCK_REASON', detail: 'New preset: bright=2, dim=4, color=#3366ff' }; calls toEqual ['ask', 'stop',
//   'write']; the written light list ends with { name: 'blue glow', fields: generic's fields with bright 2, dim 4,
//   color '#3366ff' }; result { kind: 'light', name: 'blue glow', created: true, changed: ['bright', 'dim', 'color'] }
it('changing a shipped preset lists only the changed fields'); // torch ['dim=9', 'bright=4'] -> detail
//   'Changes: dim=9'; changed ['dim']; written torch dim 9 in place (index 0)
it('a mood preset is asked as a Mood preset'); // kind 'mood', name 'storm' -> items[0].type 'Mood preset'
it('null values show as none in the detail'); // torch ['color=none'] -> 'Changes: color=none'
it('a save that changes nothing asks nothing and writes nothing'); // torch ['bright=4'] -> { kind: 'light',
//   name: 'torch', created: false, changed: [] }; calls []
it('a denied save writes nothing'); // approveChange rejects { code: 'APPROVAL_DENIED' } -> rejects; no write
it('a preset changed while the GM was asked is PRESET_STALE and writes nothing'); // the second readPresets returns
//   torch with dim 7 -> PRESET_STALE; calls ['ask']
it('a preset added under the same name while the GM was asked is PRESET_STALE');
it('a cancelled call writes nothing'); // stopIfCancelled throws { code: 'APPROVAL_DENIED' } -> rejects; no write
it('refuses a bad name or a bad field before asking'); // name 'None!' -> PRESET_NAME_INVALID; field 'alpha=3' ->
//   FIELD_INVALID; approveChange not called
it('refuses a broken darkness range before asking'); // torch ['darkness.min=0.9', 'darkness.max=0.1']
~~~

- [ ] **Step 3: Red run.** `npx vitest run tests/unit/{setMood,savePreset}.test.js` in `L`: each fails to import its
  module. Save to `L/debug/dumps/T7-red.txt`.
- [ ] **Step 4: Commit** in `L`: `test: failing tests for set_mood and save_preset`.

### T8: Lumen tests: registration, listed sizes, guide skill

Context: design §6.9, G3, G8; Wiretap's 800-byte listed-definition guideline and 8,000-byte `read_skill` cap, measured
as Wiretap measures (owner: "Add-on sizes measured as Wiretap lists"). Copy `M/tests/unit/register.test.js`,
`M/tests/unit/definitionSize.test.js` and `M/tests/unit/guideSkill.test.js` and adapt them. Load skills
`wiretap:wiretap-markup` and `wiretap:wiretap-addon-skills`.

**Files:**
- Create: `L/tests/unit/{register,definitionSize,guideSkill}.test.js`

**Interfaces:**
- Consumes: `LUMEN_TOOLS` (`L/src/tools/index.js`), `registerLumen` (`L/src/tools/register.js`),
  `SUPPORTED_API_VERSION`, `SHIPPED_LIGHTS`, `SHIPPED_MOODS`; the files `L/skills/wiretap-lumen/SKILL.md` and
  `reference.md` (written in I8).

- [ ] **Step 1: register.test.js** (markup's cases with lumen's names):

~~~js
it('registers the five tools with the module id and their handlers, then the guide skill'); // registerTool called
//   5 times in order place_lights, find_lights, edit_lights, set_mood, save_preset, each with moduleId
//   'wiretap-lumen' and handler === tool.handler; registerSkill once with { moduleId: 'wiretap-lumen', name: 'lumen',
//   files: ['skills/wiretap-lumen/SKILL.md', 'skills/wiretap-lumen/reference.md'] }
it('warns and registers nothing on another API version'); // apiVersion 2 -> no registerTool; warn text names 2 and 1
it('warns about a refused tool and a refused skill and goes on');
~~~

- [ ] **Step 2: definitionSize.test.js** (markup's `listedNode` mirror unchanged, bounds 800 bytes and 160
  characters):

~~~js
it('lists the five tools in order with mutates false only for find_lights'); // names and mutates
it('each tool lists within 800 bytes'); // it.each over LUMEN_TOOLS
it('every array declares maxItems'); // walk every schema node
it('each description is one line within 160 characters');
it('each input schema is exactly the agreed one'); // toEqual the five schemas of "Tool definitions", written out
it('every tool asks for the api and a 4000-byte result budget, version 1.0.0');
~~~

- [ ] **Step 3: guideSkill.test.js** (markup's `captureSkillEntry` and `servedText` unchanged in method, with
  lumen's names; served bound `SERVED_MAX_BYTES = 7600`, which leaves 400 bytes under Wiretap's 8,000-byte cap):

~~~js
it('has frontmatter with a name and a one-line description and no allowed-tools'); // as markup's
it('serves every registered file within 7600 bytes'); // it.each over ENTRY.files
it('SKILL.md body stays within 120 lines');
it('names every tool by its full MCP name'); // mcp__wiretap__wiretap-lumen__ + place_lights, find_lights,
//   edit_lights, set_mood and save_preset
it('names view_scene with the lights overlay for checking the result'); // 'mcp__wiretap__view_scene' and 'lights'
it('names every shipped light preset and mood'); // each SHIPPED_LIGHTS and SHIPPED_MOODS name appears in SKILL.md
//   or reference.md
it('tells the agent to change an existing preset only when the user asks'); // SKILL.md contains
//   'only when the user asks'
it('explains the key=value fields, the where filters and window inside points'); // reference.md contains
//   'key=value', 'region=', 'near=', 'ROOM_SIDE_NEEDED' and 'inside'
~~~

- [ ] **Step 4: Red run.** `npx vitest run tests/unit/{register,definitionSize,guideSkill}.test.js` in `L`: each fails
  to import `~/tools/index.js` or `~/tools/register.js`. Save to `L/debug/dumps/T8-red.txt`.
- [ ] **Step 5: Commit** in `L`: `test: failing tests for registration, sizes and the guide skill`.

### T9: Lumen e2e specs

Context: design §7 e2e (written in phase 1, run after phase 2): "place each preset and a light with no preset on a
test scene; window daylight from a test window wall and from an agent-given segment; find and switch off lights in an
area with Ask; set a mood; save a new preset and change one with Ask (approved and denied); the preset editor saves
and resets a preset". Load skills `wiretap:wiretap-markup` (e2e section) and `wiretap:wiretap-write-approval`. Copy
the `beforeEach` and `afterEach` shape of `M/tests/e2e/tools.spec.js:14-62` (console lines, login, restore then
record the world state, a check that Foundry knows `wiretap-lumen` with the text `"Foundry started before
wiretap-lumen's module.json existed, or before Wiretap 0.0.2; restart Foundry once"`, enable the modules, allow
`wiretap-lumen` in `allowedPluginModules`, connect, wait for `wiretap-lumen__place_lights` to be listed; after:
close, delete recorded scenes, restore the world state).

**Files:**
- Create: `L/tests/e2e/lights.spec.js`, `L/tests/e2e/presets.spec.js`

**Interfaces:**
- Consumes: the T3 helpers (`createTestScene`, `readLights`, `createWindowWall`, `readEnvironment`,
  `readPresetSetting`, `approvalWindow`, `clickApproval`, `setSetting`, `useAgentEndpoint`, `useHumanEndpoint`,
  `callTool`). A scene per test: `createTestScene(page, { name: E2E_SCENE_PREFIX + '<label>' })` (1000 x 800, grid
  100, distance 5, padding 0.25); `sx`, `sy` its `sceneX`, `sceneY`; `level` its first level id. Ask tests use the
  human endpoint and the window; other tests use the agent endpoint with the permission they need set to `allow`. A
  call that waits for the window is started, the window is answered, then the call is awaited.

- [ ] **Step 1: lights.spec.js.**

~~~js
test('registers the five lumen tools and the guide skill with no registry warning'); // the five full names listed;
//   no console line containing 'registry warning for "wiretap-lumen__'
test('places every shipped preset and a light with no preset'); // place_lights with the nine presets at
//   [sx + 100 * (i + 1), sy + 100] and one light fields ['bright=2', 'dim=3', 'color=#3366ff'] -> json.lights has 10
//   entries numbered l1..l10; readLights: 10 lights; torch's config bright 20, dim 40, color '#ff9329',
//   animation.type 'torch'; flag 'torch'; the last has no flag, config bright 10, dim 15; every light's levels
//   [level] and elevation 0
test('window daylight from a window wall and from a segment'); // createWindowWall c [sx + 100, sy + 300, sx + 300,
//   sy + 300], dir 1, move 20, light 10, levels [level]; place { wall: 'w1' } and { window: [sx + 500, sy + 300,
//   sx + 700, sy + 300], at: [sx + 600, sy + 250] } -> readLights: first x sx + 200, y sy + 300, rotation 0,
//   config angle 120, dim 15, darkness.max 0.5, flag 'daylight'; second rotation 180
test('a window wall that blocks light is refused and creates nothing'); // light 20 -> isError, text
//   'WALL_NOT_WINDOW'; readLights empty
test('finds lights in an area and switches them off with Ask'); // mapChanges allow; place three torches, two in
//   region [sx, sy, 400, 400]; find_lights where ['region=' + sx + ',' + sy + ',400,400'] -> 2 rows; human endpoint,
//   mapChanges ask; edit_lights { where: [same], turn: 'off', reason: 'MOCK_REASON' } -> the window row
//   [data-row="maps.change"] count 2; approve -> json { matched: 2, changed: 2, deleted: 0, failures: [] };
//   readLights: those two hidden, the third not
test('a denied edit changes nothing'); // as above, deny -> isError 'APPROVAL_DENIED'; none hidden
test('sets a mood'); // mapChanges allow; set_mood { scene, mood: 'cave' } -> readEnvironment darknessLevel 0.9,
//   dark.hue 0.0833, dark.shadows 0.5, globalLight.enabled false
~~~

- [ ] **Step 2: presets.spec.js.**

~~~js
test('saves a new preset after the GM approves it and places a light from it'); // human endpoint, worldChanges
//   ask; save_preset { kind: 'light', name: 'e2e glow', fields: ['bright=2', 'dim=4', 'color=#3366ff'], reason:
//   'MOCK_REASON' } -> window row [data-row="world.change"] contains 'e2e glow' and 'Light preset'; approve ->
//   json { kind: 'light', name: 'e2e glow', created: true, changed: ['bright', 'dim', 'color'] };
//   readPresetSetting light list ends with 'e2e glow'; then (agent endpoint, mapChanges allow) place_lights preset
//   'e2e glow' -> flag 'e2e glow', config dim 20
test('a denied change to a shipped preset writes nothing'); // save_preset torch ['dim=9'], deny -> isError
//   'APPROVAL_DENIED'; readPresetSetting torch dim 8
test('the preset editor saves and resets a preset'); // open with page.evaluate(() => new (game.settings.menus
//   .get('wiretap-lumen.presetEditor').type)().render({ force: true })); the window #wiretap-lumen-presets is
//   visible (1000 ms); click [data-action="select"][data-name="torch"]; fill input[name="dim"] with '9'; click
//   [data-action="save"] -> readPresetSetting torch dim 9 (expect.poll 1000 ms); click [data-action="reset"] ->
//   torch dim 8; close the window
~~~

- [ ] **Step 3: Check.** `npx playwright test --list` in `L` lists the ten tests (no Foundry needed);
  `npx eslint tests/e2e` clean.
- [ ] **Step 4: Commit** in `L`: `test: lumen e2e specs`.

### T10: Phase-1 red runs (e2e)

Context: the owner's rule: every test is run and shown to fail before the work. Unit red runs are in T1 and T4 to
T8; this task runs the e2e specs, which need the live Foundry. Load skill `wiretap:wiretap-build-test`.

**Files:**
- Writes only `W/debug/dumps/m26-T10-*.txt` and `L/debug/dumps/T10-*.txt` (not committed).

- [ ] **Step 1: Resources free.** `Get-NetTCPConnection -LocalPort 30000,31416,31417,31418,31419 -State Listen`
  returns nothing and no other e2e run (Wiretap, lumen, markup, titan) is active. Otherwise stop the lane and report.
- [ ] **Step 2: Wiretap.** In `W` on `m26-approve-change`: `npx playwright test tests/e2e/pluginTools.spec.js`.
  Expected: the three new approveChange tests fail (the tool returns an error naming `approveChange` as not a function,
  or the window never opens); the fixture state test fails only on `approveOutcome` if the fixture registers, else
  passes; every other test passes. Any other failure stops the lane.
- [ ] **Step 3: Lumen.** In `L`: `npx playwright test`. Expected: every test fails in `beforeEach`, either at the check
  that Foundry knows `wiretap-lumen` (Foundry was started before `L/module.json` existed, or Foundry does not offer a
  module whose required Wiretap version is not met) or at the wait for `wiretap-lumen__place_lights`. Record which.
- [ ] **Step 4: Cleanup check.** After each run no scene named with the run's prefix is left and the world state
  record is restored (the specs' own teardown); a leftover stops everything.
- [ ] **Step 5:** Report the two summaries (saved to the dump files). No commit.

---

# Phase 2: the work

Every phase-2 task turns named phase-1 tests green and edits no test file. If a named test looks wrong, stop the lane
and report which test, what it asserts and why. Each task ends with its named tests passing, the rest of its
repository's `npm test` unchanged (no test that passed before the task fails after it; phase-1 tests other tasks own
may still fail), `npx eslint <the files it wrote>` clean, and a commit.

### I1: Wiretap core call `ctx.core.approveChange` and version 0.0.2

Context: design §6.1 and §10 ("Stale preset save", "Turn grants", "Older Wiretap"). The owner chose this call ("A").
Implementer `wiretap:foundry-module-dev`. Load skills `wiretap:wiretap-codebase-core`, `wiretap:wiretap-write-approval`,
`wiretap:wiretap-scripts`, `wiretap:wiretap-plugin-api`. Buddy-checked (group G1).

**Files:**
- Create: `W/src/bridge/approvals/approveChange.js`
- Modify: `W/src/bridge/scripts/core.js`, `W/src/bridge/scripts/ctx.js`, `W/module.json`, `W/package.json`,
  `W/package-lock.json`, `W/CHANGELOG.md`, `W/server/mcp.ts` (line 600, the server version text)
- Turns green: `W/tests/unit/approveChange.test.js`, `W/tests/unit/scriptCore.test.js`,
  `W/tests/integration/approveChange.test.js`, `W/tests/e2e/pluginTools.spec.js`.

**Interfaces:**
- Produces: the Wiretap block of the Interfaces section, exactly.
- Consumes: `approveWrite`, `readPermission`, `checkReason` (`W/src/bridge/approvals/callApproval.js`),
  `WRITE_AREAS`, `WRITE_ACTIONS`, `permissionDenial` (`W/shared/writePermissions.js`), `GATE_DENIED`
  (`W/shared/protocol.js`), `cleanForApproval` (`W/shared/logText.js`), `SUMMARY_TEXT_MAX_BYTES`
  (`W/shared/approvalAsk.js`), `ScriptError` (`W/src/bridge/scripts/registry.js`).

- [ ] **Step 1: `approveChange`.** Check the params (ARGS_INVALID texts name the field: `'area must be world, maps or
  compendiums.'`, `'action must be change or delete.'`, `'items must be a list of { label, type } with non-empty
  text.'`, `'detail must be text.'`, `'dryRun must be true or false.'`; the reason through `checkReason`), then
  `approveWrite(approval, { dryRun: dryRun === true, reason, detail }, prepare)` with the prepare of the Interfaces
  block, the same shape as `resetFog`'s (`W/src/bridge/scripts/fog.js`). Resolve undefined. The JSDoc says the call
  writes nothing and the caller calls `stopIfCancelled` right before its own write.
- [ ] **Step 2: `core.js` and `ctx.js`.** `scriptCore` gains `approveChange` (unbound: no approval, owner
  `'wiretap'`) and `stopIfCancelled` (does nothing). `bindCore(approval, owner = 'wiretap')` adds the bound pair; the
  params' own `approval` and `owner` are never read. Update the JSDoc of `scriptCore` and `bindCore` (it names the
  writes it binds). `buildContext` passes `definition.moduleId ?? 'wiretap'`.
- [ ] **Step 3: Version 0.0.2.** `npm version 0.0.2 --no-git-tag-version` in `W` (package.json and lock); the same
  version in `W/module.json` and `W/server/mcp.ts:600`; `W/CHANGELOG.md` gains a `## 0.0.2` section above `## 0.0.1`:
  `- ctx.core.approveChange and ctx.core.stopIfCancelled: a plugin tool asks the GM to approve a change that is not a
  document, under the write permission settings.` Search `W/tests` and `W/server` for `0.0.1` with the Grep tool; a test
  that pins the version text stops the lane (it is a phase-1 test this plan did not list).
- [ ] **Step 4: Unit and integration.** In `W`: `npx vitest run tests/unit/approveChange.test.js
  tests/unit/scriptCore.test.js tests/integration/approveChange.test.js` all pass; `npm test` passes.
- [ ] **Step 5: Build and e2e.** Resources Foundry, dist and Data free (as T10 Step 1). `npm run build`; `npx
  playwright test tests/e2e/pluginTools.spec.js` passes whole; then recycle the e2e chunks as Wiretap's `CLAUDE.md`
  says, `npm run build`, `npm run check:release` passes.
- [ ] **Step 6: Commit** in `W`: `feat: ctx.core.approveChange asks the GM about a change that is not a document` and,
  separately, `chore: version 0.0.2`.

### I2: Lumen foundation: constants, errors, log, fields, presets, store, editor model, light data, target, settings

Context: design §6.2, G1, G2, G4, §9, §10 "Mood fields". Implementer `wiretap:foundry-module-dev`. Read this plan's
Interfaces (lumen), "Shipped preset values" and the Global Constraints. Copy the shape of `M/src/errors.js`,
`M/src/log.js`, `M/src/settings.js` and `M/src/scene/target.js`.

**Files:**
- Create: `L/src/constants.js`, `L/src/errors.js`, `L/src/log.js`, `L/src/settings.js`,
  `L/src/presets/{fields,shipped,store,editorModel}.js`, `L/src/lights/lightData.js`, `L/src/scene/target.js`
- Modify: `L/lang/en.json`: `WIRETAP_LUMEN.Menu.{Name: "Lighting presets", Label: "Edit presets", Hint: "Light and
  mood presets the agent places with. Changing a preset does not change lights already placed."}`,
  `WIRETAP_LUMEN.Editor.{Title: "Wiretap Lumen presets", Lights: "Light presets", Moods: "Mood presets", NewName:
  "New name", Add: "Add", Duplicate: "Duplicate", Rename: "Rename", Delete: "Delete", Reset: "Reset to default",
  Save: "Save", Shipped: "Shipped preset"}`
- Turns green: `L/tests/unit/{errors,fields,shipped,store,editorModel,settings,target,lightData}.test.js`.

- [ ] **Step 1:** Write the modules as the Interfaces block gives them. Cite the Foundry source for every value
  that mirrors Foundry (paths and lines given there). `SHIPPED_LIGHTS`, `SHIPPED_MOODS` and `MOOD_DEFAULTS` hold the
  "Shipped preset values" exactly.
- [ ] **Step 2:** The named tests pass; `npx eslint src lang` clean.
- [ ] **Step 3: Commit** in `L`: `feat: lumen presets, fields and light data`.

### I3: Lumen preset editor window

Context: design §6.2 "Editor window from a settings menu button". Plain ApplicationV2 (no Handlebars, no Svelte, no
styles). Implementer `wiretap:foundry-module-dev`. Load skill `foundry-vtt:foundry-applications` for ApplicationV2
(`_renderHTML`, `_replaceHTML`, `DEFAULT_OPTIONS.actions`; source `FV/client/applications/api/application.mjs`).

**Files:**
- Create: `L/src/presets/editorApp.js`
- Turns green: `L/tests/unit/editorApp.test.js`; its e2e test (`presets.spec.js` "the preset editor saves and
  resets a preset") runs in I9.

- [ ] **Step 1:** `editorHtml(state, localize)` and `createPresetEditorClass(base)` as the Interfaces block. Action
  handlers are static functions with `this` the application (ApplicationV2's `actions` convention); the clicked
  element's `data-kind` and `data-name` name the preset. The state lives on the instance; `readPresets` and
  `writePresets` from `L/src/presets/store.js` are its only storage.
- [ ] **Step 2:** The named test passes; `npx eslint src/presets/editorApp.js` clean.
- [ ] **Step 3: Commit** in `L`: `feat: lumen preset editor`.

### I4: `place_lights` and windows

Context: design §6.3, §6.4, §10 "Window test", "Bad input". Implementer `wiretap:foundry-module-dev`. Read this
plan's Interfaces, "Tool definitions" and "Tool behaviour" (place_lights).

**Files:**
- Create: `L/src/lights/window.js`, `L/src/tools/placeLights.js`
- Turns green: `L/tests/unit/{window,placeLights}.test.js`.

- [ ] **Step 1:** `window.js` as the Interfaces block, citing the Foundry lines it gives.
- [ ] **Step 2:** `placeLightsTool` and `placeLightsHandler(args, ctx, deps = { resolveScene, resolveLevel,
  readPresets, animationTypes })` as "Tool behaviour".
- [ ] **Step 3:** The named tests pass; eslint clean.
- [ ] **Step 4: Commit** in `L`: `feat: place_lights with window daylight`.

### I5: `find_lights` and `edit_lights`

Context: design §6.5, §6.6, §9, §10 "Re-applying a preset". Implementer `wiretap:foundry-module-dev`. Read this
plan's Interfaces, "Tool definitions" and "Tool behaviour" (find_lights, edit_lights).

**Files:**
- Create: `L/src/lights/{where,select}.js`, `L/src/tools/{findLights,editLights}.js`
- Turns green: `L/tests/unit/{where,select,findLights,editLights}.test.js`.

- [ ] **Step 1:** `where.js` and `select.js` as the Interfaces block. Base64url: `btoa` of the JSON text with `+` to
  `-`, `/` to `_` and the `=` padding dropped, and the reverse; any decode error is `CURSOR_INVALID`.
- [ ] **Step 2:** The two tools as "Tool behaviour".
- [ ] **Step 3:** The named tests pass; eslint clean.
- [ ] **Step 4: Commit** in `L`: `feat: find_lights and edit_lights`.

### I6: `set_mood` and `save_preset`

Context: design §6.7, §6.8, G6, §10 "Stale preset save", "The preset write". Implementer `wiretap:foundry-module-dev`.
Read this plan's Interfaces, "Tool definitions" and "Tool behaviour" (set_mood, save_preset).

**Files:**
- Create: `L/src/tools/{setMood,savePreset}.js`
- Turns green: `L/tests/unit/{setMood,savePreset}.test.js`.

- [ ] **Step 1:** The two tools as "Tool behaviour". `save_preset` calls `ctx.core.approveChange` and
  `ctx.core.stopIfCancelled` only (no Wiretap import); the JSDoc says why the preset is written with
  `game.settings.set` and not through `ctx.core` (design §10 "The preset write": a `ctx.core` Setting write is judged
  by the unrelated `allowSettingWrites` gate, and the approval already covers the change).
- [ ] **Step 2:** The named tests pass; eslint clean.
- [ ] **Step 3: Commit** in `L`: `feat: set_mood and save_preset`.

### I7: Lumen registration and module entry

Context: G3; markup's registration (`M/src/tools/register.js`, `M/src/index.js`). Implementer
`wiretap:foundry-module-dev`.

**Files:**
- Create: `L/src/tools/index.js`, `L/src/tools/register.js`
- Modify: `L/src/index.js` (replaces T3's skeleton)
- Turns green: `L/tests/unit/{register,definitionSize}.test.js`.

- [ ] **Step 1:** `LUMEN_TOOLS` and `registerLumen` as the Interfaces block (markup's code with lumen's names; skill
  name `lumen`).
- [ ] **Step 2:** `src/index.js`: `Hooks.once('init', ...)` calls `registerSettings(game.settings,
  createPresetEditorClass(foundry.applications.api.ApplicationV2))`; the Wiretap hook registers through
  `registerLumen(api)` the way `M/src/index.js` does.
- [ ] **Step 3:** The named tests pass; `npm run build && npm run check:release` pass; eslint clean.
- [ ] **Step 4: Commit** in `L`: `feat: register the lumen tools and settings`.

### I8: Lumen guide skill

Context: design §6.9 "The guide skill: view, set the mood, place sources from the art (presets or its own lights), add
window daylight, view again with the lights overlay; preset names and what each looks like; when to save a preset and
when not." G6: change an existing preset only when the user asks. Implementer `wiretap:wiretap-coder`. Copy the
structure of `M/skills/wiretap-markup/{SKILL.md,reference.md}`.

**Files:**
- Create: `L/skills/wiretap-lumen/SKILL.md`, `L/skills/wiretap-lumen/reference.md`
- Turns green: `L/tests/unit/guideSkill.test.js`.

- [ ] **Step 1: SKILL.md** (frontmatter `name: lumen` and a one-line description; no `allowed-tools`): the workflow
  (`mcp__wiretap__view_scene` to see the map; `set_mood`; `place_lights` on the art's sources with a preset or fields
  of its own; window daylight from a window wall or a segment it reads in the art, with an inside point when the wall
  is two-sided; `mcp__wiretap__view_scene` again with the `lights` overlay; `find_lights` and `edit_lights` later),
  every tool by its full MCP name, the nine light presets and five moods each with a few words on how it looks, radii
  in grid spaces, and when to save a preset: a light the user wants again; change an existing preset only when the
  user asks.
- [ ] **Step 2: reference.md**: the `key=value` field list (both tables, value forms, `none`), the `where` filters, the
  window rules (window test, inside point first, then a one-sided wall's `dir`, else `ROOM_SIDE_NEEDED`), paging, the
  result shapes and every error code with what to do.
- [ ] **Step 3:** The named test passes (served bytes measured, not estimated); no line over 120 characters.
- [ ] **Step 4: Commit** in `L`: `docs: lumen guide skill`.

### I9: Every test together

Context: design §7 acceptance: "unit, build check and e2e green in both repositories; Wiretap's suite green with lumen
installed". Implementer `wiretap:wiretap-coder`. Load skill `wiretap:wiretap-build-test`. Fix nothing here: any
failure stops everything and is reported with its output.

**Files:**
- Writes only `W/debug/dumps/m26-I9-*.txt` and `L/debug/dumps/I9-*.txt`.

- [ ] **Step 1: Lumen static checks.** In `L`: `npm test` (every unit test passes), `npx eslint .` clean,
  `npm run build && npm run check:release` pass.
- [ ] **Step 2: Wiretap static checks.** In `W` on `m26-approve-change`: `npm test` (unit and integration), `npm run
  eslint`, `npm run typecheck`, `npm run build && npm run check:release` pass.
- [ ] **Step 3: Resources free** (T10 Step 1). Foundry must start after I1's version bump and after `L/module.json`
  exists: the e2e run starts its own Foundry when none is listening, so no restart is needed when the ports are free.
- [ ] **Step 4: Lumen e2e.** In `L`: `npx playwright test`: all ten tests pass.
- [ ] **Step 5: Wiretap e2e with lumen installed.** In `W`: `npx playwright test` (the whole suite). Then the e2e
  chunk recycling, `npm run build`, `npm run check:release` in `W` (Wiretap's `CLAUDE.md` "Hygiene").
- [ ] **Step 6: Leftovers.** No prefixed scene, light or preset is left in `test-titan` and the world state record
  is restored after each run. Report the counts of passed tests per run.

### I10: Documents, skills and the graph

Context: design §6.9 "README, PROGRESS, TODO, OPEN_BUGS and CLOSED_BUGS in this repository; a new
`wiretap:wiretap-lumen` skill in the plugin and a line in Wiretap's `CLAUDE.md` skills list and the core skill's
subsystem map; the plugin-api and write-approval skills for 6.1; Wiretap's PLAN M26 section and PROGRESS." Wiretap's
rules: `docs/PLAN.md` stays forward-looking (no results, counts, dates or review notes), history goes to
`docs/PROGRESS.md`, the current state of the code to the skills. Implementer `wiretap:wiretap-coder`. Load skills
`wiretap:wiretap-codebase-core` (its skill-maintenance procedure), `wiretap:wiretap-plugin-api`,
`wiretap:wiretap-write-approval`, `wiretap:wiretap-markup` (as the model for the new skill),
`plugin-dev:skill-development`.

**Files:**
- Create: `L/README.md` (headings as `M/README.md`: Requirements (Foundry v14, Wiretap 0.0.2 or later),
  Install, The tools, Presets and the editor, Window daylight, The guide skill, Settings, Permissions (creates are
  free; changes and deletes of lights and the scene ask under Maps; preset saves ask under World changes, and Approve
  for this turn covers world document changes for that turn too), Limits (the 800-byte listing, 4,000-byte results,
  the `fields` and `where` strings), Development, Licence), `L/docs/PROGRESS.md` (an "M1: lighting add-on" section:
  what shipped, the tests and their counts from I9, the controller calls of this plan), `L/docs/TODO.md` (deferred
  work only; header as `M/docs/TODO.md`), `L/docs/OPEN_BUGS.md` (`# Open bugs` then `None.` or the open bugs),
  `L/docs/CLOSED_BUGS.md` (bugs found and fixed during this milestone, or `None.`),
  `SK/wiretap-lumen/SKILL.md` (no `paths:` field; description names every file lumen owns: `src/**`, `skills/**`,
  `tests/**`, `scripts/**`, `lang/**`, `module.json`, `package.json` and the configs; body: architecture, the
  five tools and their rules, presets and the setting, the editor, the window geometry with its Foundry citations,
  codes, tests and e2e helpers, the dependency on `ctx.core.approveChange`)
- Modify: `W/docs/PLAN.md` (the M26 section at about line 1042, today "### M26 — Lighting add-on wiretap-lumen" and
  "Planned.": what M26 delivers and the decisions it rests on, forward-looking, including `ctx.core.approveChange` and
  `stopIfCancelled` as Wiretap's part), `W/docs/PROGRESS.md` (an M26 entry: the core call, the version 0.0.2, the
  lumen add-on, test counts from I9), `W/README.md` ("Plugin tools (for module authors)" section, beside the
  `ctx.core.viewNumbers` paragraph near line 890: a paragraph "Asking the GM about a change that is not a document"
  with the call's params, the three permission outcomes, the turn grant, the dry run, `stopIfCancelled` right before
  the plugin's own write, the codes), `W/.claude/CLAUDE.md` (a skills-list entry for `wiretap:wiretap-lumen` in the
  form of the `wiretap:wiretap-markup` entry, plus `src/bridge/approvals/approveChange.js` in the
  `wiretap:wiretap-write-approval` "Owns" line), `SK/wiretap-plugin-api/SKILL.md`, `SK/wiretap-write-approval/SKILL.md`,
  `SK/wiretap-codebase-core/SKILL.md` (subsystem map line for wiretap-lumen), `SK/wiretap-scripts/SKILL.md` when it
  lists the `ctx.core` members.

- [ ] **Step 1: Lumen documents** as listed. Every bug found in this milestone is in `OPEN_BUGS.md` (open) or
  `CLOSED_BUGS.md` (fixed); owner-facing open questions from "Controller calls and choices" are listed in
  `PROGRESS.md` under "Open for the owner".
- [ ] **Step 2: Wiretap documents** as listed; `W/docs/OPEN_BUGS.md` and `W/docs/TODO.md` gain any bug or deferral
  found in Wiretap during this milestone.
- [ ] **Step 3: Skills.** Write `SK/wiretap-lumen/SKILL.md`; move detail to `SK/wiretap-lumen/references/` files
  if it would pass 20,000 characters. Measure every SKILL.md this step touched with
  `(Get-Item <path>).Length` in PowerShell (ASCII text, so bytes equal characters); each must be under 20,000. A
  SKILL.md that cannot be brought under by moving sections to references stops the lane.
- [ ] **Step 4: Widths.** No line over 120 characters in any changed tracked file of `L` or `W`
  (`npx vitest run tests/unit/lineWidth.test.js` in `L`; the same check in `W` if it has one, else the Grep tool with
  the pattern `^.{121,}` over the changed files).
- [ ] **Step 5: Graph.** `graphify update .` in `W` and in `L`.
- [ ] **Step 6: Commit** in `L` (`docs: lumen README, progress and bug lists`) and in `W` (`docs: M26 in the plan,
  progress, README and skills list`). The plugin skill edits are outside both repositories and are not committed.

---

## Lanes

Phase 1 (T1 to T10) runs first; every phase-1 task lands and passes its group review before any phase-2 task starts.
Within a phase, tasks that share no file and no resource run at once, at most 4 builders at the same time. Test tasks
and work tasks never run at the same time. "phase 1" under "Waits on" means every phase-1 task has landed and its
group passed. Tasks that commit in the same repository land one at a time (one branch per repository). The lane table
is written as a list, one entry per task with the table's columns in order, because the plan file is held to
120-character lines.

Shared resources, named once: **Foundry** = the live Foundry server on :30000 and sidecar ports 31416 to 31419;
**dist-W** = `W/dist/`; **dist-L** = `L/dist/` (lumen's e2e global setup builds both, so a lumen e2e run holds both);
**Data** = the shared Foundry `Data/modules` folder and the `test-titan` world's module configuration.

Per task: writes; shared resources; waits on; review group; review timing; risky.

- **T1 core call tests**: `W/tests/unit/{approveChange,scriptCore}.test.js`,
  `W/tests/integration/approveChange.test.js`; none; none; G1 core call (buddy-checked with I1); phase end; yes.
- **T2 core e2e**: `W/tests/e2e/plugin-fixture/index.js`, `W/tests/e2e/pluginTools.spec.js`; none (`--list` only);
  T1 (same branch, which T1 creates); G1; phase end; yes.
- **T3 lumen scaffold**: `L` tooling and configs, `L/module.json`, `L/lang/en.json`, `L/src/index.js`,
  `L/scripts/`, `L/tests/e2e/` helpers, `L/tests/unit/` infrastructure tests; dist-L; none; G2 scaffold; on landing;
  no.
- **T4 preset tests**: `L/tests/unit/{errors,fields,shipped,store,editorModel,editorApp,settings,target}.test.js`;
  none; T3; G3 presets; phase end; no.
- **T5 place tests**: `L/tests/unit/{lightData,window,placeLights}.test.js`; none; T3; G4 place; phase end; no.
- **T6 find and edit tests**: `L/tests/unit/{where,select,findLights,editLights}.test.js`; none; T3; G5 find and
  edit; phase end; no.
- **T7 mood and save tests**: `L/tests/unit/{setMood,savePreset}.test.js`; none; T3; G6 mood and save; phase end;
  yes (approval ordering).
- **T8 registration tests**: `L/tests/unit/{register,definitionSize,guideSkill}.test.js`; none; T3; G7 registration
  and guide; phase end; no.
- **T9 lumen e2e**: `L/tests/e2e/{lights,presets}.spec.js`; none (`--list` only); T3; G8 e2e; phase end; no.
- **T10 e2e red runs**: dump files only; Foundry, dist-W, dist-L, Data; T2, T9; G8; phase end; no.
- **I1 core call**: `W/src/bridge/approvals/approveChange.js`, `W/src/bridge/scripts/{core,ctx}.js`,
  `W/{module.json,package.json,package-lock.json,CHANGELOG.md}`, `W/server/mcp.ts`; Foundry, dist-W, Data; phase 1;
  G1, buddy check; on landing; yes.
- **I2 foundation**: `L/src/{constants,errors,log,settings}.js`, `L/src/presets/{fields,shipped,store,editorModel}.js`,
  `L/src/lights/lightData.js`, `L/src/scene/target.js`, `L/lang/en.json`; none; phase 1; G3; on landing; no.
- **I3 editor**: `L/src/presets/editorApp.js`; none; I2; G3; on landing; no.
- **I4 place**: `L/src/lights/window.js`, `L/src/tools/placeLights.js`; none; I2; G4; on landing; no.
- **I5 find and edit**: `L/src/lights/{where,select}.js`, `L/src/tools/{findLights,editLights}.js`; none; I2; G5; on
  landing; no.
- **I6 mood and save**: `L/src/tools/{setMood,savePreset}.js`; none; I2; G6; on landing; yes.
- **I7 registration**: `L/src/tools/{index,register}.js`, `L/src/index.js`; dist-L; I3, I4, I5, I6; G7; on landing;
  no.
- **I8 guide skill**: `L/skills/wiretap-lumen/`; none; I7; G7; on landing; no.
- **I9 every test**: dump files only; Foundry, dist-W, dist-L, Data; I1, I8; G8; on landing; no.
- **I10 documents**: `L/README.md`, `L/docs/{PROGRESS,TODO,OPEN_BUGS,CLOSED_BUGS}.md`, `W/docs/{PLAN,PROGRESS}.md`,
  `W/README.md`, `W/.claude/CLAUDE.md`, `SK/`; none; I9; G9 documents; on landing; no.

Notes:
- Every changed folder has a group: `W/src/bridge/` and `W/tests/` G1; `W` root files G1; `L` tooling G2;
  `L/src/presets/` G3 (`editorApp.js` included); `L/src/lights/window.js`, `L/src/tools/placeLights.js` G4;
  `L/src/lights/{where,select}.js` G5; `L/src/scene/`, `L/src/lights/lightData.js` G3; `L/skills/` G7; docs G9.
- A suggested phase-1 start: T1, T3; then T2, T4, T5, T6; then T7, T8, T9; then T10. Phase 2: I1, I2; then I3, I4,
  I5, I6; then I7; then I8; then I9; then I10.

Stops (stop; where; kind):

- Phase gate: no phase-2 task starts until every phase-1 task has landed and its group passed review; T10 to I1;
  **stops everything**.
- A phase-1 test passes before the work, other than the tooling and kept-behaviour tests a task names; T1 Step 5, the
  T4 to T8 red runs, T10; **stops this lane**.
- Live Foundry or a sidecar port is busy, or another e2e run is active; T10 Step 1, I1 Step 5, I9 Step 3; **stops
  this lane**.
- An e2e test fails in T10 for a reason other than the missing feature; T10 Steps 2 and 3; **stops this lane**.
- A prefixed e2e scene, light or preset is left, or the world state is not restored; T10 Step 4, I9 Step 6; **stops
  everything**.
- Foundry does not offer wiretap-lumen in I9 although the ports were free when the run started; I9 Step 4; **stops
  everything**.
- A Wiretap test pins the version text 0.0.1; I1 Step 3; **stops this lane**.
- A phase-2 builder finds a phase-1 test wrong; every I task; **stops this lane**.
- A lumen tool's listed definition passes 800 bytes; I4 to I7 (definitionSize); **stops this lane**.
- A guide file is served over 7,600 bytes and cannot be cut by moving text to reference.md; I8 Step 3; **stops this
  lane**.
- Any test, lint, typecheck or build failure in the full runs; I9; **stops everything**.
- A `SK` SKILL.md cannot be brought under 20,000 characters by moving sections to references; I10 Step 3; **stops
  this lane**.
- The buddy check ends with a disagreement the reviewers did not settle; I1 with T1 and T2; **stops this lane**.
- A third fix round still leaves review findings open; any group; **stops this lane**.
- A new dependency seems needed in lumen, or a task needs a file or helper it does not list; any task; **stops this
  lane**.

---

## Controller calls and choices

Values the design leaves to the builder or the plan, each a **controller call** the owner can see. Items 1, 2 and 15
are the ones most worth the owner's look.

1. **Light and mood fields are passed as `key=value` strings (`fields`), and the find and edit filters as strings
   (`where`).** Design §6.3 and §6.5 name them as arguments. Declared one by one, `place_lights` lists at about
   950 to 1,230 bytes and `edit_lights` at about 1,010 to 1,370 (measured with Wiretap's listed form), over Wiretap's
   800-byte guideline; with strings they list at 749 and 729. Alternatives: declare them and accept the registry
   warning, or split the tools.
2. **The field set is the preset field set of G1 (radii, colour, colour intensity, angle, animation type, speed and
   intensity, darkness range), plus `rotation` when placing or editing.** G4 says "any light field"; §6.3 says "any
   preset field". The preset set is chosen so a light the agent designs can be saved as a preset whole (the success
   scenario saves the "blue glow"); `rotation` is added because a cone light is useless without it. Widening to the
   other LightData fields (luminosity, attenuation, coloration technique, saturation, contrast, shadows, priority,
   negative) means adding rows to `LIGHT_FIELDS` and the presets.
3. **Radii are grid spaces** in arguments, presets and the editor; placed data holds spaces times `grid.distance`,
   rounded to 2 decimals. Reason: a torch looks the same on a 5-foot and a 1.5-metre grid.
4. **A window light's `at` is its inside point**; there is no separate `inside` argument (it put `place_lights` at
   785 to 826 bytes). The light itself goes at the window's centre.
5. **Window cone:** dim radius 1.5 spaces per space of window length, bright in the preset's bright-to-dim ratio
   (daylight: half), angle from the preset (daylight 120 degrees), the light at the window's midpoint rounded to whole
   pixels, facing the room. Agent fields override radii, angle and rotation.
6. **`edit_lights` delete takes no other change**, so one call writes either updates or deletes and Wiretap asks once;
   the "Mixed edits" case of §9 does not arise.
7. **`edit_lights` reports per-light failures** (a light not found, a field change that breaks that light's darkness
   range) and edits the rest; a bad argument, a missing preset or `move` on more than one light refuses the whole call.
   A selection must name lights or give at least one filter: no "every light" by an empty filter.
8. **Elevation of a placed light is the level's base elevation** (`level.elevation.base`, the bottom, or the top
   capped at 0 when the bottom is not finite).
9. **`approveChange`:** a dry run still reads the permission (Always deny refuses), as every Wiretap write's dry run
   does; the owner in each need is the registered tool's module id, never a param; the unbound `scriptCore` member
   uses owner `wiretap` and cannot ask.
10. **Wiretap version 0.0.2** for the core call; lumen's `module.json` requires `compatibility.minimum: "0.0.2"`.
11. **Preset names:** 1 to 40 characters of lower-case letters, digits, spaces and hyphens; `none` is reserved (it is
    the "no preset" filter word). Names are unique per kind.
12. **Editor:** "Reset to default" resets the selected shipped preset (not every preset, which would also delete the
    GM's own); each action saves at once; a new light preset starts as `generic`, a new mood as Foundry's defaults.
13. **`find_lights` without `level`** lists each light once, at its first level in the scene's level order; the cursor
    is a position in that order (base64url of `[index]`), not tied to the filters.
14. **Moods hold** `darknessLevel`, every `globalLight` field except `coloration`, and the `base` and `dark` values;
    `darknessLock` and `cycle` are left alone.
15. **Shipped values**: the "Shipped preset values" tables, for the owner's look.
16. **Turn grants**: approving a preset save "for this turn" grants `world.change` to the connection, which also covers
    world document changes for that turn (design §10, kept as Wiretap's grant model).
17. **Guide skill bound** 7,600 bytes served per file, 400 under Wiretap's 8,000-byte cap.
18. **e2e Ask tests use the human endpoint** (the GM window) so the test answers by clicking, as Wiretap's
    `writeApproval.spec.js` does.

## Self-review

**Spec coverage** (design section → task):

- §1 success scenario: T9 e2e (mood, presets, own light, window daylight, edit by area) and T7/I6 (save preset).
- G1 light presets and editor: T4, I2, I3; e2e T9 "the preset editor saves and resets a preset".
- G2 moods: T4, T7, I2, I6; e2e "sets a mood".
- G3 five tools: T5 to T8, I4 to I7.
- G4 lights of its own design: T5 "a light with no preset ...", I4 (field set: controller call 2).
- G5 window daylight from a wall or a segment, room side order: T5, I4; e2e T9.
- G6 approval for preset saves; change only on the user's word: T7, I6; guide skill T8 and I8.
- G7 Wiretap core call: T1, T2, I1 (buddy-checked); docs I10.
- G8 guide skill: T8, I8.
- §2 anti-goals: edits only touch named or filtered lights (T6); plain light data (T5); Wiretap's window only (T7
  approveChange through `ctx.core`); a preset change leaves lights (save writes only the setting, T7).
- §3 constraints: no Wiretap imports (Global Constraints, I7 registration through the hook), copied tooling (T3).
- §6.1 to §6.9: T1/T2/I1; T4/I2/I3; T5/I4; T5/I4; T6/I5; T6/I5; T7/I6; T7/I6; T8/I8/I10.
- §7 tests: Wiretap unit, integration and e2e (T1, T2); lumen unit (T4 to T8); e2e list (T9), all run red (T10) and
  green (I9).
- §8 left to the builder: preset values (Shipped preset values), the core call's shape (Interfaces), the scaffold (T3).
- §9 and §10 settled calls: levels default (T5 place, T6 find), on and off (T6), coordinates (T5, T6), mixed edits
  (controller call 6), deleted presets (T6 Review Focus 2), daylight preset (T4), mood scene-wide (T7), stale save
  (T7 Review Focus 3), turn grants (T1), older Wiretap (T3 manifest test, I1 version), preset write (I6), re-apply
  (T6), window test (T5), bad input (T5).
- Documentation (Wiretap rule): I10.

**Placeholder scan:** no step says "TBD", "as needed" or "handle errors"; every test step names its tests and their
assertions; every code step names its file, signature and pinned values; every verification names its command and
expected result.

**Type consistency:** `Preset`, `Presets`, `FieldValues`, `FieldSpec`, `Where` and `Numbered` are defined once in the
Interfaces block and used with those shapes in T4 to T9 and I2 to I7; `approveChange(params, { approval, owner })`
and `bindCore(approval, owner)` match between T1, T2 and I1; the result shapes in "Tool behaviour" match the
assertions in T5 to T9.

**Review Focus:** each of the five failure modes has a named test in the task that owns the code (T5, T6, T7).

**Proportion:** 20 tasks for one core call and a five-tool add-on with an editor, a guide skill and e2e in two
repositories; the largest reads are I10 (four skills and four documents) and T3 (markup's tooling, about 60 files),
each within the task-size bound.
