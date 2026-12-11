# Wiretap Lumen

A Foundry VTT v14 add-on for [Wiretap](https://github.com/Solidor777/wiretap). It gives an AI agent five tools to light
a scene: place lights from presets or its own fields, add daylight through windows, find and change the lights of a
scene, set the scene's mood, and save presets with the GM's approval. The GM edits the presets in a settings window.

Every tool runs in the GM's browser through Wiretap's plugin API. Nothing runs on a server of its own. It works on its
own: Wiretap Markup is not needed.

## Requirements

- Foundry VTT v14.
- The Wiretap module 0.0.2 or later, enabled in the world (0.0.2 adds the call lumen uses to ask the GM about a preset
  save).
- A GM user signed in to the world: the tools run in the GM's browser and are not offered without one.
- `wiretap-lumen` listed in Wiretap's **Risk gate: plugin modules** setting (id `allowedPluginModules`). Until it is
  listed, Wiretap hides this module's tools and its guide skill from agents.

## Install

1. In Foundry, open **Add-on Modules**, choose **Install Module** and paste the manifest URL:
   `https://github.com/Solidor777/wiretap-lumen/releases/latest/download/module.json`.
   Or copy this folder into `Data/modules/wiretap-lumen`.
2. Enable **Wiretap** and **Wiretap Lumen** in the world.
3. Add `wiretap-lumen` to Wiretap's **Risk gate: plugin modules** setting (id `allowedPluginModules`).

## The tools

Wiretap lists each tool as `wiretap-lumen__<name>` (Claude Code shows `mcp__wiretap__wiretap-lumen__<name>`). Every
tool but `save_preset` takes an optional `scene` (a scene id; default the viewed scene); `place_lights`, `find_lights`
and `edit_lights` also take `level` (a level id; default the scene's initial level).

- `place_lights`: arguments `lights` (1 to 100), each with `at` ([x, y]), `preset`, `fields`, `hidden`, and for a
  window light `wall` or `window` (below). Creates lights only, never changes one. Result: `{ lights: [{ id, number }]
  }` in the order given, `number` being the light's view number (`l4`) on the level.
- `find_lights`: arguments `where` (filters) and `cursor`. Without `level` it lists every level, each light once.
  Result: `{ rows, total, nextCursor? }`, each row `{ number, id, level, at, preset, on, darkness }`.
- `edit_lights`: arguments `lights` (ids or view numbers, at most 500) or `where` (filters), and the changes `turn`
  (`on` or `off`), `apply` (a preset), `move` ([x, y], one light only), `fields`, or `delete` (with no other change),
  plus `reason`. Result: `{ matched, changed, deleted, failures }`; a light not found, or one whose fields would invert
  its darkness range, is a failure row and the others are still changed.
- `set_mood`: arguments `mood` (a mood preset), `fields`, `globalLight` (true or false) and `reason`. Sets the scene's
  darkness and environment. Result: `{ scene, changed }`.
- `save_preset`: arguments `kind` (`light` or `mood`), `name`, `fields` and `reason`. Adds or changes a preset after
  the GM approves it. Result: `{ kind, name, created, changed }`; a save that changes nothing in an existing preset
  asks nothing.

Fields are `key=value` strings such as `["bright=3", "color=#ffcc88", "animation.type=none"]`; filters too, such as
`["preset=torch", "state=on"]` (`region`, `near`, `preset`, `state`, `animation`). Positions are Foundry scene
pixels: the canvas including its padding, the numbers `view_scene` labels. Radii are grid spaces everywhere: a torch is
4 bright and 8 dim spaces on every scene, and the light data holds spaces times the scene's grid distance. Every
refusal is an error whose text starts with a code, such as `PRESET_NOT_FOUND: no mood preset "storm"`.

Every placed light is plain Foundry light data that the GM edits as usual. A light placed from a preset carries
`flags['wiretap-lumen'].preset` with the preset's name, which `find_lights` and `where` read. Lights the GM placed by
hand are changed only by a call that names them (ids, view numbers or a filter the agent passes).

## Presets and the editor

Lumen ships nine light presets (`torch`, `candle`, `lamp`, `brazier`, `campfire`, `fire`, `magical`, `generic` and
`daylight`) and five moods (`dusk`, `night`, `cave`, `underdark` and `sunny`). A light preset holds the radii, colour,
colour intensity, angle, animation type, speed and intensity and the darkness range; a mood holds the darkness level,
the global light and the tints of the lit and dark scene.

The GM opens the editor from **Configure Settings**, **Wiretap Lumen**, **Edit presets**. It lists both kinds; select a
preset to edit its fields and **Save**. **Add**, **Duplicate** and **Rename** take the name typed in **New name**.
Shipped presets cannot be renamed or deleted, and **Reset to default** restores the selected shipped preset. A new light
preset starts as `generic`, a new mood as Foundry's defaults. Every action is stored at once. When the preset changed
after the window showed it (an agent's save, say), **Save** is refused with `PRESET_STALE` and the stored fields are
shown; type the change again.

Preset names are 1 to 40 characters of a-z, 0-9, space and `-`, unique per kind; `none` is reserved. Changing or
deleting a preset never changes a placed light: re-apply it with `edit_lights` `apply` to update lights. Lights placed
from a deleted preset keep its name, so `where` `preset=<name>` still finds them.

## Window daylight

A window light is a cone of daylight from a window into the room. The agent names the window by `wall` (a wall's view
number such as `w12`, or its id) or by `window` (`[x1, y1, x2, y2]`, the two ends it reads in the map art when no wall
marks it). A window wall blocks movement and lets light through (its light setting is none, limited or proximity).

The room side is the point `at` when given; it always wins. Without `at`, a one-sided wall's direction picks the side
it lets sight through from. A two-sided wall or a `window` with no `at` is refused with `ROOM_SIDE_NEEDED`.

The light sits at the window's middle facing into the room. Its dim radius is 1.5 spaces per space of window length and
its bright radius keeps the preset's bright-to-dim ratio; `fields` `bright`, `dim` and `rotation` override them. The
preset defaults to `daylight`, a pale 120-degree cone shown only up to darkness 0.5, so it fades out at night.

## The guide skill

The module registers the skill `wiretap-lumen__lumen`. An agent reads it with Wiretap's `read_skill` tool, and a
`claude` started from Wiretap's terminal finds it in the skill folder. It covers the order of work (see the map, set the
mood, place the sources in the art, add window daylight, check with the lights overlay), the presets and moods, the
window rules, the fields and filters, the results, paging and the codes.

## Settings

**Lighting presets** (GM only): the **Edit presets** button opens the preset editor. The presets are kept in a world
setting that is not shown in the settings list and starts as the shipped presets.

## Permissions

The tools write through Wiretap, so Wiretap's permission settings apply to them:

- Creating lights never asks: Wiretap's write permissions never ask for a create.
- Changing lights and the scene's mood falls under **Map changes**, and deleting lights under **Map deletes** (Ask by
  default). Wiretap asks once for a whole `edit_lights` call. `edit_lights` and `set_mood` pass a `reason` that the
  approval window shows.
- A preset save (`save_preset`) falls under **World changes**: the window names the preset, its kind, the changed fields
  and the reason. **Approve for this turn** on a preset save covers only this add-on's later preset saves in that turn,
  not world document changes; and a turn grant for world document changes does not cover a preset save.
- When the GM edits a preset in the editor while a save is waiting for approval, the save is refused with
  `PRESET_STALE` and nothing is written.
- The preset editor writes as the GM directly and asks nothing.

## Limits

- Each tool's listed definition is under Wiretap's 800-byte guideline. To stay there, the light and mood fields are
  passed as `key=value` strings in `fields` (at most 24) and the filters as strings in `where` (at most 5), not as
  separate arguments.
- Every result is at most 4,000 bytes; `find_lights` pages longer lists with `cursor`.
- The fields are the preset fields plus `rotation`; other Foundry light fields (luminosity, attenuation, coloration,
  priority and the like) are left at Foundry's values and edited in Foundry.
- View numbers belong to one level: pass the level a number came from, or ids.
- Preset saves made in two GM browsers at the same time are not ordered; within one browser they are. When two GMs
  save presets in the same instant from different browsers, one change can be lost.
- A preset save that has not finished after 10 seconds fails with `PRESET_SAVE_TIMEOUT` and the next save starts; the
  late write may still be stored.
- The editor's **Save** button is disabled while a save runs.
- There is no automatic light finder: the agent reads the map art.

## Development

```
npm install
npm test               unit tests (vitest)
npm run eslint
npm run build          writes dist/index.js and dist/index.js.map
npm run check:release  fails when dist/ holds any other file
npm run test:e2e       Playwright against a live Foundry
```

The e2e run builds Wiretap and this module (production builds), starts Wiretap's sidecar and works in a live Foundry
world. It needs Wiretap checked out at `../wiretap` or at the folder in `WIRETAP_ROOT`. Run one e2e run at a time:
Foundry on port 30000 and the sidecar ports 31416 to 31419 are shared with Wiretap's own e2e. The scenes it creates are
named with the prefix `Wiretap Lumen E2E ` and are removed at the end of each test.

## Licence

MIT, see `LICENSE`.
