# Wiretap Lumen milestone 1 — Lighting: design

Date: 2026-12-05. Status: draft for owner approval. Fourth of four milestones agreed in the 2026-12-05 Wiretap
brainstorm. Repository: github.com/Solidor777/wiretap-lumen (public), local folder `Data/modules/wiretap-lumen`
(cloned empty). Depends on Wiretap's milestone 1 (`view_scene` lights overlay and add-on drawing layer). Execution
method: parallel (`parallel-subagent-development`) in two phases. Phase 1: agents write every failing test (unit and
e2e), and each is run and shown to fail. Phase 2: agents do all the work. Then every test runs together. Several agents
may run at once, but all in the same phase.

## 1. Intent

The owner wants an agent to light a map: place torches and lamps where the art shows them, set the scene's darkness
and mood, let daylight in through windows, switch lights on and off, use effect lighting, switch global illumination,
and find and edit lights later. Lights are a separate add-on (owner ruling), like wiretap-markup.

Success: on a dungeon map the agent sets a "cave" mood, places torches on the art's sconces with the torch preset,
adds daylight cones at the windows, checks the result in `view_scene` with the lights overlay, and later turns every
torch in the north wing off in one call.

## 2. Goals, non-goals, anti-goals

Goals:

- G1. Light presets: torch, candle, lamp, brazier, campfire, fire, magical, generic (steady, no effect); each with
  bright and dim radius, colour, colour intensity, animation type, speed and intensity, and the darkness range in which
  it is on. A preset editor in the module settings, per world, with reset to default and user-added presets.
- G2. Mood presets: dusk, night, cave, underdark, sunny (darkness level and the scene's environment tint values), with
  the same editor.
- G3. Tools `place_lights`, `find_lights`, `edit_lights`, `set_mood`.
- G4. Window daylight from windows already on the map (walls whose settings make them windows), whoever placed them.
- G5. A guide skill.

Non-goals: an automatic light finder (owner: not needed); fog reset (Wiretap core, milestone 1); markup changes.

Anti-goals: changing or deleting lights the GM placed by hand without a call that names them; a preset system that
hides what the light actually is (every placed light is plain Foundry light data).

## 3. Constraints

- Same public-surface rule as wiretap-markup: no imports from Wiretap; the plugin API, `ctx.core` and add-on skills
  only. Wiretap's project rules (style, comments, recycle bin, no dynamic imports, headless e2e, 1,000 ms waits).
- Foundry data (READ): `AmbientLight` has `x`, `y`, `elevation`, `levels`, `rotation`, `walls`,
  `vision`, `config` (light data: radii, colour, angle, animation, darkness range), `hidden`
  (`common/documents/ambient-light.mjs:35-47`); the scene's `environment` holds `darknessLevel`, `globalLight`,
  and `base`/`dark` ambience (`common/documents/scene.mjs:116-133`).
- Creating lights is free; changes and deletes ask under `mapChanges` and `mapDeletes`.
- Module scaffold (new repository): plain JavaScript like wiretap-markup unless the preset editor needs Svelte; that
  choice is the builder's to propose with the plan (a dependency is an owner consent item).

## 4. Approaches considered

- Placement by eye with `view_scene` (chosen) versus an automatic finder of flame-like bright spots (owner: not
  needed).
- Lumen tools for finding and editing (chosen: area, preset and level aware, with view numbers) versus core
  `search_documents` and `update_matching` alone (they work on lights but know nothing of areas or presets; they
  still work and are not removed).
- Fog reset in core (chosen) versus lumen.

## 5. Decided by the owner

- The eight presets above, editable in the module's own settings so the GM can customise them.
- Must be able to search a scene for lights and edit them.
- No automatic finder.

## 6. The design

### 6.1 Presets and the editor

- Stored in a world setting (GM only) as a list of named presets; the shipped defaults are code constants, so "reset
  to default" restores them. Each placed light carries a flag naming its preset (`flags.wiretap-lumen.preset`).
- Editor window from a settings menu button: a list of presets, the fields of the selected one, add, duplicate,
  delete (user presets only), reset to default. A matching window section for mood presets.
- Changing a preset does not change lights already placed; `edit_lights` can re-apply a preset.

### 6.2 `place_lights`

- Arguments: `scene`, `level`, `lights` (one or more): `preset`, `at` (a point), optional overrides (any preset
  field), `hidden` (off), or `window` (a wall id or view number of a window) for a daylight cone.
- Window daylight: a light at the window's centre, rotated to face into the room (the side the markup `inside` point
  or, without it, the side that is enclosed), angle and radius from the window's length and a "daylight" preset, on
  only below a darkness threshold.
- Creates only; no approval. Result: light ids and view numbers.

### 6.3 `find_lights`

- Arguments: `scene`, `level`, optional `region` or `near` (a point and a radius), `preset` (a name or
  `none` for lights with no preset), `state` (on, off), `animation`.
- Result rows: view number, id, position, preset, on or off; paged within 4,000 B.

### 6.4 `edit_lights`

- Which lights: ids or view numbers, or the `find_lights` filters.
- Changes: on or off, `preset` (re-apply), move, single field overrides, delete.
- One approval for the call (changes under `mapChanges`, deletes under `mapDeletes`). Result: counts and failures.

### 6.5 `set_mood`

- Arguments: `scene`, `mood` (a preset name) or single values (darkness level, tint), `globalLight` on or off.
- A change to the scene: one approval under `mapChanges`.

### 6.6 Guide skill and docs

- The guide skill: view, set the mood, place sources from the art, add window daylight, view again with the lights
  overlay. Preset names and what each looks like.
- README, PROGRESS, TODO, OPEN_BUGS and CLOSED_BUGS in this repository; a new `wiretap:wiretap-lumen` skill in the
  plugin and a line in Wiretap's `CLAUDE.md` skills list and the core skill's subsystem map.

## 7. Tests and acceptance

- Unit: preset storage, defaults and reset; each tool's arguments and results; window cone geometry; `find_lights`
  filters and paging; approval wiring through a mocked `ctx.core`.
- e2e (written in phase 1, run after phase 2): place each preset on a test scene; window daylight from a test window;
  find and switch off lights in an area with Ask; set a mood; the preset editor saves and resets a preset.
- Acceptance: unit, build check and e2e green; Wiretap's suite green with lumen installed.

## 8. Left to the builder

- The default values of every preset (proposed in the plan for the owner to check), the daylight threshold.
- The scaffold (tooling copied from wiretap-markup), and whether the editor uses Svelte (consent item).
- Session calls the owner should check: presets are per world, not per user; changing a preset leaves placed lights
  as they are; mood presets get the same editor.

## 9. Settled after the builder check

- **Milestone order.** Wiretap's milestone 1 lands first; this plan codes against `ctx.core.viewScene`,
  `ctx.core.viewNumbers` and the writes of `ctx.core`, whose approvals are Wiretap's.
- **On and off (call).** "Off" is Foundry's `hidden` on the light. The darkness range is a separate "on at night"
  setting. `find_lights` reports both.
- **Windows (call).** A window is a wall that blocks movement and lets light through (light restriction none,
  limited or proximity). The room side comes from wiretap-markup's `inside` point when the wall carries it (read from
  the wall's flags, no import), else from an `inside` point the agent gives; without either the light is refused
  with a code that asks for one.
- **Levels (call).** `level` defaults to the scene's initial level; placing sets `levels` to that one level;
  `find_lights` without `level` searches every level.
- **Coordinates.** Scene coordinates, as `view_scene` and markup; `region` is `[x, y, w, h]`, `near` is a point and
  a radius in pixels.
- **Mixed edits.** One approval for the call; its rows carry changes and deletes, as Wiretap's approval already does.
- **Filters and hand-placed lights.** A filter the agent passes names the lights it matches; the approval shows them.
- **Daylight (call).** A ninth shipped preset, `daylight`, editable like the others and not deletable.
- **Deleted presets (call).** Lights keep the name; re-applying a missing preset is `PRESET_NOT_FOUND`; user presets
  can be renamed; names are unique.
- **Paging.** A cursor in the style of `search_documents`, ordered by view number.
- **Editor (call).** Plain ApplicationV2 with no new dependency, like wiretap-markup.
