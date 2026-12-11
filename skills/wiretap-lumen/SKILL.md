---
name: wiretap-lumen
description: Use when the user wants a Foundry VTT scene lit through Wiretap: lights, window daylight, mood, presets.
---
# Lighting a scene

Tools (all but `save_preset` take optional `scene`, default the viewed scene; `place_lights`, `find_lights` and
`edit_lights` also take `level`, default the scene's initial level; `save_preset` takes neither):

- `mcp__wiretap__wiretap-lumen__place_lights`: creates lights from a preset, your own fields, or as daylight
  through a window. Never changes an existing light.
- `mcp__wiretap__wiretap-lumen__find_lights`: lists lights with their view numbers, preset, on or off and darkness
  range; `where` filters; pages with `cursor`. Without `level`, every level.
- `mcp__wiretap__wiretap-lumen__edit_lights`: changes the lights you name (`lights`: ids or view numbers `l3`) or
  filter (`where`): `turn` on or off, `apply` a preset, `move` one light, `fields`, or `delete`. A view number
  belongs to one level and is read on `level` (the initial level if none): pass the `level` of the `find_lights` row
  or view the number came from, or pass ids.
- `mcp__wiretap__wiretap-lumen__set_mood`: sets the scene's darkness and environment from a `mood` preset or
  `fields`; `globalLight` true or false switches the global light.
- `mcp__wiretap__wiretap-lumen__save_preset`: adds or changes a light or mood preset; the GM may be asked to approve it.

Positions are scene pixels, the numbers in the view's margin labels (the canvas including its padding). Radii
(`bright`, `dim`) are grid spaces on every scene: a torch is 4 bright and 8 dim. Fields are `key=value` strings,
such as `["bright=3", "color=#ffcc88", "animation.type=none"]`; the full list is in reference.md.

## Order of work

1. See the map: `mcp__wiretap__view_scene` of the whole level. Read where the light comes from in the art: torches,
   braziers, fireplaces, lamps, campfires, glowing runes, windows.
2. Set the mood: `set_mood` with a mood preset, then single `fields` if the user wants it darker or warmer.
3. Place the art's sources: `place_lights` with `at` on each source and a `preset`, or `fields` of your own
   for a light no preset fits. Several lights per call (up to 100). Never invent sources the art does not show
   unless the user asks.
4. Add window daylight (below).
5. Check: `mcp__wiretap__view_scene` again with `overlays: ['lights']`. Each light is drawn with its number.
   Fix with `edit_lights`.
6. Later: `find_lights` to see what is there (a `where` filter such as `preset=torch`), then `edit_lights`.

Lights placed by hand by the GM are only changed when the user asks and your call names them (ids, numbers, or a
filter you pass). Every light is plain Foundry light data: the GM can edit it in Foundry as usual.

## Window daylight

A window light is a cone of daylight from the window into the room. Give one of:

- `wall`: a window wall on the chosen level, by its view number from `overlays: ['walls']` (`w12`) or its id. A
  window wall blocks movement and lets light through.
- `window`: [x1, y1, x2, y2], the two ends of a window you read in the art, when no wall marks it.

Then which side is the room: `at` is a point inside the room, and always wins. Without `at`, a one-sided wall's
direction picks the side. A two-sided wall or a `window` segment with no `at` is `ROOM_SIDE_NEEDED`: call again with
`at`. The preset defaults to `daylight`; the cone's depth grows with the window's length (1.5 spaces of dim light
per space of window) unless you give `bright` or `dim`. `daylight` shows only up to darkness 0.5, so it fades out
at night by itself.

## Light presets

- `torch`: orange, flickering, 4/8 spaces. Wall sconces, carried torches.
- `candle`: small soft warm glow with a gentle flame, 1/2.
- `lamp`: steady warm yellow, 3/6, no animation. Oil lamps, lanterns.
- `brazier`: deep orange flicker, 3/6.
- `campfire`: orange flame, 4/8.
- `fire`: big bright red-orange flame, 6/12. Bonfires, burning buildings.
- `magical`: violet, slowly pulsing, 3/6. Runes, crystals, portals.
- `generic`: plain white light, 4/8, no colour and no animation.
- `daylight`: pale warm sunlight in a 120 degree cone, 2/4, seen only up to darkness 0.5.

The GM may have added presets or changed these; `find_lights` shows the names in use, and `PRESET_NOT_FOUND` means
the name does not exist (now).

## Moods

- `dusk`: half dark (0.45), warm orange tint, a soft purple shade in the dark.
- `night`: dark (0.8), cool blue shadows.
- `cave`: very dark (0.9), murky brown, drained colour.
- `underdark`: fully dark (1), deep purple, heavy shadows.
- `sunny`: no darkness, the global light on and bright, a warm golden tint.

Turn the global light off for interiors lit only by their sources: `set_mood` with `globalLight: false`.

## Presets

- Save a preset (`save_preset`, `kind` `light` or `mood`, a new `name`, its `fields`) when the user wants a
  light or mood again, such as "use this green glow for every crystal". Not for a one-off light: place it with
  `fields`.
- Change an existing preset only when the user asks. Changing a preset never changes lights already placed; re-apply
  it with `edit_lights` `apply` when the user wants them updated.
- Names: 1 to 40 characters from a-z, 0-9, space and "-".
- The GM may be asked to approve a save (World changes permission). Pass a `reason` the GM will read.

## Approvals

Lights and the scene mood are map changes under Wiretap's Map changes and Map deletes permissions; the GM may be
asked. `APPROVAL_DENIED` means the GM said no: tell the user, do not retry the same call. `GATE_DENIED` means the
setting is Always deny: tell the user which setting to change. Pass a `reason` with `edit_lights` and `set_mood`.

Codes, fields, filters, results and paging: reference.md.
