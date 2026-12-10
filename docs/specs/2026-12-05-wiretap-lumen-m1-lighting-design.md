# Wiretap Lumen milestone 1 — Lighting: design

Date: 2026-12-05, revised 2026-12-10 after the M26 brainstorm. Status: approved by the owner (2026-12-05; the
2026-12-10 revision follows the owner's answers in that brainstorm and the owner's "This looks good"). Fourth of four
milestones agreed in the 2026-12-05 Wiretap brainstorm (Wiretap milestone M26). Repository:
github.com/Solidor777/wiretap-lumen (public), local folder `Data/modules/wiretap-lumen`. Execution method: parallel
(`parallel-subagent-development`) in two phases. Phase 1: agents write every failing test (unit, integration and e2e),
and each is run and shown to fail. Phase 2: agents do all the work. Then every test runs together. Several agents may
run at once, but all in the same phase.

## 1. Intent

The owner wants an agent to light a map: place torches and lamps where the art shows them, or any light it designs
from its own reading of the art; set the scene's darkness and mood; let daylight in through windows, whether the map
has window walls or the agent finds the windows in the art; switch lights on and off; use effect lighting; switch
global illumination; find and edit lights later; and keep a list of presets the GM controls, which the agent may add to
or change only with the GM's approval. Lights are a separate add-on (owner ruling), like wiretap-markup, and lumen works
on its own: it needs no other add-on (owner, 2026-12-10).

Success: on a dungeon map the agent sets a "cave" mood, places torches on the art's sconces with the torch preset and a
blue glow of its own design on a crystal, adds daylight cones at windows it found in the art, checks the result in
`view_scene` with the lights overlay, saves the blue glow as a preset after the GM approves it, and later turns every
torch in the north wing off in one call.

## 2. Goals, non-goals, anti-goals

Goals:

- G1. Light presets: torch, candle, lamp, brazier, campfire, fire, magical, generic (steady, no effect), daylight; each
  with bright and dim radius, colour, colour intensity, angle, animation type, speed and intensity, and the darkness
  range in which it is on. A preset editor in the module settings, per world, with reset to default and GM-added
  presets.
- G2. Mood presets: dusk, night, cave, underdark, sunny (darkness level and the scene's environment values), in the
  same editor.
- G3. Tools `place_lights`, `find_lights`, `edit_lights`, `set_mood`, `save_preset`.
- G4. Lights the agent designs itself: any light field, with or without a preset (owner, 2026-12-10).
- G5. Window daylight from a window wall already on the map, whoever placed it, or from a window the agent finds in the
  art, with the room side given by the agent or read from a one-sided wall (owner, 2026-12-10).
- G6. The agent saves a new preset or changes an existing one only with the GM's approval; it changes an existing one
  only on the user's instruction (owner, 2026-12-10).
- G7. Wiretap core: one public "ask the GM" call for add-ons (owner chose this, 2026-12-10), so an approval for a
  change that is not a document uses the same window, permission setting and turn grants as every write.
- G8. A guide skill.

Non-goals: an automatic light finder (owner: not needed); fog reset (Wiretap core, done); markup changes; reading
anything wiretap-markup stores; deleting presets through a tool (the editor deletes GM-added presets).

Anti-goals: changing or deleting lights the GM placed by hand without a call that names them; a preset system that
hides what the light actually is (every placed light is plain Foundry light data); a second approval window beside
Wiretap's; any change to a placed light when a preset changes.

## 3. Constraints

- Same public-surface rule as wiretap-markup: no imports from Wiretap; the plugin API, `ctx.core` and add-on skills
  only. Wiretap's project rules (style, comments, recycle bin, no dynamic imports, headless e2e, 1,000 ms waits).
- Foundry data (READ): `AmbientLight` has `x`, `y`, `elevation`, `levels`, `rotation`, `walls`, `vision`,
  `config` (light data: radii, colour, angle, animation, darkness range), `hidden`
  (`common/documents/ambient-light.mjs`); the scene's `environment` holds `darknessLevel`, `globalLight` and
  `base`/`dark` ambience (`common/documents/scene.mjs`). The builder re-reads both files for v14's exact field
  names before writing the schemas.
- Creating lights is free; changes and deletes of lights and the scene ask under `mapChanges` and `mapDeletes`
  through `ctx.core`'s writes. Preset saves ask under `worldChanges` through G7.
- Module scaffold (new repository): plain JavaScript and tooling copied from wiretap-markup; the editor is a plain
  ApplicationV2 with no new dependency.

## 4. Approaches considered

- Placement by the agent's own reading of `view_scene` (chosen) versus an automatic finder of flame-like bright spots
  (owner: not needed).
- Lumen tools for finding and editing (chosen: area, preset and level aware, with view numbers) versus core
  `search_documents` and `update_matching` alone (they know nothing of areas or presets; they still work).
- Window room side: the agent's inside point, else a one-sided wall's direction, else refused (chosen, owner
  2026-12-10: lumen works without markup) versus reading a markup-stored inside point (markup stores none; it would tie
  lumen to markup).
- Approval of a preset save: a Wiretap core "ask the GM" call for add-ons (chosen by the owner) versus a lumen pop-up of
  its own (a second window that ignores the permission settings and grants) versus presets stored as a hidden world
  document so the normal write approval applies (an odd store the GM could delete by accident).
- Fog reset in core (done) versus lumen.

## 5. Decided by the owner

- The presets above, editable in the module's own settings so the GM can customise them; presets per world.
- Changing a preset leaves placed lights as they are; `edit_lights` can re-apply a preset (2026-12-10).
- Must be able to search a scene for lights and edit them. No automatic finder.
- Lumen works without wiretap-markup (2026-12-10).
- The agent may place lights of its own design and may find windows and the enclosed side by its own analysis
  (2026-12-10).
- The agent may save a preset with the GM's approval, and edit presets on the user's instruction (2026-12-10).
- Approval through a new public Wiretap call for add-ons, judged under World changes (2026-12-10).

## 6. The design

### 6.1 Wiretap core: the "ask the GM" call (G7)

- A new member of `ctx.core`, bound to the call's approval by `bindCore` like the ten writes, so a plugin tool can
  ask one approval for a change Wiretap does not make itself. Proposed shape:
  `ctx.core.approveChange({ area, action, items, reason, detail, dryRun })`: `area` one of world, maps, compendiums,
  `action` change or delete, `items` the named things that change (a label and a type each; lumen passes the preset
  names), `reason` and `detail` as for the writes. It reads the matching permission setting: Always allow returns at
  once, Always deny is `GATE_DENIED` naming the setting, Ask opens the usual window (or the agent client's question)
  with the rows, the detail and the reason; a deny is `APPROVAL_DENIED`; Approve for this turn grants the area and
  action key to the connection as any write does. It returns after the answer and writes nothing; the caller writes and
  calls `stopIfCancelled` (exposed with it) right before its own write, so a cancelled call writes nothing.
- The need of an item that is not a document carries the module id and label in place of a uuid, so the call's
  approved set, the signature and the summary rows work unchanged; the summary row names the items.
- A dry run asks nothing. Without a bound approval (a caller that cannot ask) it is `GATE_DENIED`, as `approveWrite`.
- Covered by unit, integration (agent client) and e2e tests; a two-reviewer check (buddy check) because it is an
  approval boundary. Documented in the README's plugin section and the plugin-api and write-approval skills. Wiretap's
  plan names this piece in its M26 section.

### 6.2 Presets and the editor

- Stored in a world setting (GM only) as a list of named presets; the shipped defaults are code constants, so "reset
  to default" restores them. Each placed light from a preset carries a flag naming it (`flags.wiretap-lumen.preset`);
  a light without a preset carries none.
- Editor window from a settings menu button: a list of light presets and mood presets, the fields of the selected one,
  add, duplicate, rename (GM-added only), delete (GM-added only), reset to default. Names are unique.
- Changing a preset does not change lights already placed.

### 6.3 `place_lights`

- Arguments: `scene`, `level`, `lights` (one or more). Each light: `at` (a point), optional `preset`, optional
  light fields (any preset field; with a preset they override it, without one they are the whole light and an unset
  field takes Foundry's default), `hidden` (off); or `window` for a daylight cone (6.4).
- Creates only; no approval. Result: light ids and view numbers.

### 6.4 Window daylight

- A window is either a wall (its id or view number) that blocks movement and lets light through (light restriction
  none, limited or proximity), or a segment the agent gives (two end points) from its own reading of the art; no wall is
  needed for a segment.
- The room side, in order: an `inside` point the agent gives; else, for a wall, the side a one-sided wall (`dir`) lets
  sight through from; else refused with a code that asks for an `inside` point. Lumen never guesses the enclosed side.
- The light: at the window's centre, rotated to face into the room, angle and radius from the window's length and the
  `daylight` preset (or the agent's fields), on only below the preset's darkness threshold. Plain Foundry light data.

### 6.5 `find_lights`

- Arguments: `scene`, `level`, optional `region` or `near` (a point and a radius), `preset` (a name or `none`),
  `state` (on, off), `animation`.
- Result rows: view number, id, position, preset, on or off and the darkness range; paged within 4,000 B with a cursor
  in the style of `search_documents`, ordered by view number.

### 6.6 `edit_lights`

- Which lights: ids or view numbers, or the `find_lights` filters.
- Changes: on or off, `preset` (re-apply; a missing preset is `PRESET_NOT_FOUND`), move, single field overrides,
  delete.
- One approval for the call (changes under `mapChanges`, deletes under `mapDeletes`). Result: counts and failures.

### 6.7 `set_mood`

- Arguments: `scene`, `mood` (a preset name) or single values (darkness level, environment values), `globalLight`
  on or off. A change to the scene: one approval under `mapChanges`.

### 6.8 `save_preset`

- Arguments: `kind` (light or mood), `name`, the preset's fields, `reason`. A new name adds a preset; an existing
  name (shipped or GM-added) changes it. Every save asks through 6.1 under World changes, listing the preset name and
  the changed fields, even a new preset (owner: "with your approval"). The guide skill tells the agent to change an
  existing preset only when the user asks. Placed lights are not changed.

### 6.9 Guide skill and docs

- The guide skill: view, set the mood, place sources from the art (presets or its own lights), add window daylight,
  view again with the lights overlay; preset names and what each looks like; when to save a preset and when not.
- README, PROGRESS, TODO, OPEN_BUGS and CLOSED_BUGS in this repository; a new `wiretap:wiretap-lumen` skill in the
  plugin and a line in Wiretap's `CLAUDE.md` skills list and the core skill's subsystem map; the plugin-api and
  write-approval skills for 6.1; Wiretap's PLAN M26 section and PROGRESS.

## 7. Tests and acceptance

- Wiretap unit and integration: the core call's allow, ask, deny, turn grant, dry run, cancel and missing-approval
  cases; its rows in the window and the agent client's question.
- Lumen unit: preset storage, defaults and reset; each tool's arguments and results; window cone geometry and the room
  side order; lights with no preset; `find_lights` filters and paging; approval wiring through a mocked `ctx.core`.
- e2e (written in phase 1, run after phase 2): place each preset and a light with no preset on a test scene; window
  daylight from a test window wall and from an agent-given segment; find and switch off lights in an area with Ask;
  set a mood; save a new preset and change one with Ask (approved and denied); the preset editor saves and resets a
  preset. Wiretap: the core call through a plugin fixture tool with Ask.
- Acceptance: unit, build check and e2e green in both repositories; Wiretap's suite green with lumen installed.

## 8. Left to the builder

- The default values of every preset and the daylight threshold (proposed in the plan; the controller checks them
  under the owner's authority and lists them for the owner).
- The exact name and argument shape of the core call, within 6.1.
- The scaffold (tooling copied from wiretap-markup).

## 9. Settled earlier

- **Milestone order.** Wiretap's find-and-see milestone landed first; lumen codes against `ctx.core.viewScene`,
  `ctx.core.viewNumbers` and the writes of `ctx.core`, whose approvals are Wiretap's. The core call of 6.1 lands
  before lumen's tools use it.
- **On and off.** "Off" is Foundry's `hidden` on the light. The darkness range is a separate "on at night" setting.
  `find_lights` reports both.
- **Levels.** `level` defaults to the scene's initial level; placing sets `levels` to that one level; `find_lights`
  without `level` searches every level.
- **Coordinates.** Scene coordinates, as `view_scene`; `region` is `[x, y, w, h]`, `near` is a point and a radius in
  pixels.
- **Mixed edits.** One approval for the call; its rows carry changes and deletes.
- **Filters and hand-placed lights.** A filter the agent passes names the lights it matches; the approval shows them.
- **Daylight.** A ninth shipped preset, `daylight`, editable like the others and not deletable.
- **Deleted presets.** Lights keep the name; re-applying a missing preset is `PRESET_NOT_FOUND`; GM-added presets can
  be renamed; names are unique.

## 10. Settled after the 2026-12-10 builder check (controller calls under the owner's authority)

- **Mood is scene-wide.** A v14 Level has no darkness or environment fields (READ `common/documents/level.mjs`: name,
  elevation, background, foreground, fog, textures, visibility, sort, flags); `set_mood` writes the Scene's
  `environment` and takes no `level`.
- **Mood fields.** A mood preset holds `darknessLevel`, `globalLight` (on or off and its fields) and the `base` and
  `dark` ambience values of `environment` (`common/documents/scene.mjs:116-133`). A `globalLight` argument to
  `set_mood` overrides the mood's.
- **Stale preset save.** The core call takes the items as labels (`<moduleId>:<item>`) in place of uuids, so need keys,
  signatures and summary rows work unchanged. `save_preset` reads the stored preset before asking and again after the
  answer; if it changed meanwhile (the GM edited it in the editor), the save is refused with a stale code asking the
  agent to call again, and nothing is written.
- **Turn grants.** Approve for this turn grants the `world.change` key to the connection, as every write's turn grant
  does today: approving a preset save for the turn also covers world document changes for that turn, exactly as
  approving a world document change does. Kept consistent with Wiretap's grant model; noted for the owner.
- **Older Wiretap.** No compatibility path (the project keeps none until release): lumen's `module.json` requires
  Wiretap at the version that ships the core call; `apiVersion` stays 1 (an added member).
- **The preset write.** After the approval, lumen writes its own world setting with `game.settings.set`, then
  `stopIfCancelled` is checked right before it. Its own setting is not a Wiretap gate or a `wiretap.*` key, and a
  `ctx.core` Setting write would be judged by the unrelated `allowSettingWrites` gate instead of the approval.
- **Re-applying a preset.** Every preset field of the light is overwritten from the preset, earlier single-field
  overrides are dropped; position, `levels`, `elevation` and `hidden` are kept; the preset flag is set.
- **Window test.** A wall is a window when it blocks movement (`move` not none) and light passes (`light` none,
  limited or proximity); a named wall that fails the test is refused with its own code. An agent's `inside` point wins
  over a one-sided wall's direction (the agent's call comes first).
- **Bad input.** Each call checks every light's arguments before any write; one bad light refuses the whole call,
  naming its index, and nothing is created. Foundry's own validation through `ctx.core.createDocuments` is the last
  check.
