# Reference

## Fields (`key=value`)

Every `fields` list is strings `key=value` (at most 24), each key once. Value forms: a number is a decimal; an
integer a whole number; a boolean `true` or `false`; a colour `#rrggbb` or `none` (no colour); an animation is a
light animation of the world (`torch`, `flame`, `pulse` and more) or `none`. A bad entry is `FIELD_INVALID`
naming it.

Light fields (`place_lights`, `edit_lights`, light presets):

| Key | Value |
|---|---|
| `bright`, `dim` | number 0 or more, grid spaces |
| `color` | colour or `none` |
| `alpha` | number 0 to 1: colour strength |
| `angle` | number 0 to 360: cone width in degrees (360 is a full circle) |
| `animation.type` | animation or `none` |
| `animation.speed` | integer 0 to 10 |
| `animation.intensity` | integer 1 to 10 |
| `darkness.min`, `darkness.max` | number 0 to 1: the scene darkness range the light shows in; min not above max |
| `rotation` | number 0 to 360 (lights only, not presets): which way the cone faces |

Mood fields (`set_mood`, mood presets):

| Key | Value |
|---|---|
| `darknessLevel` | number 0 to 1 |
| `globalLight.enabled`, `globalLight.bright` | boolean |
| `globalLight.color` | colour or `none` |
| `globalLight.alpha`, `globalLight.luminosity`, `globalLight.shadows` | number 0 to 1 |
| `globalLight.saturation`, `globalLight.contrast` | number -1 to 1 |
| `globalLight.darkness.min`, `globalLight.darkness.max` | number 0 to 1; min not above max |
| `base.hue`, `dark.hue` | number 0 to below 1: the tint's hue as a fraction of the colour wheel |
| `base.intensity`, `base.shadows`, `dark.intensity`, `dark.shadows` | number 0 to 1 |
| `base.luminosity`, `base.saturation`, `dark.luminosity`, `dark.saturation` | number -1 to 1 |

`base.*` tints the lit scene, `dark.*` the scene in darkness. A light preset holds every light field but
`rotation`; a mood preset every mood field. A new preset starts from `generic` (light) or Foundry's defaults (mood).

## where filters

`where` (`find_lights`, `edit_lights`) is a list of `key=value` strings (at most 5), each key once; a light must
match all of them. A bad entry is `WHERE_INVALID`.

- `region=x,y,w,h`: the light's position is inside the rectangle (w and h above 0).
- `near=x,y,r`: the light is within r pixels of x,y (r above 0).
- `preset=<name>` or `preset=none`: the preset the light was placed or last re-applied with. A preset deleted since
  still matches by name.
- `state=on` or `state=off`: off is a hidden light.
- `animation=<type>` or `animation=none`.

`edit_lights` with `where` and no `level` looks at every level of the scene; with `level`, that level only.

## Windows

1. Window test (a `wall`): the wall blocks movement and its light setting is none, limited or proximity, else
   `WALL_NOT_WINDOW`. A wall number (`w3`) or a wall id must name a wall on the chosen level, else
   `WALL_NOT_FOUND`. A `window` segment needs four finite numbers and two different ends (`LIGHT_INVALID`).
2. The room side: the inside point `at` first (a point on the window line is `LIGHT_INVALID`); then a one-sided
   wall's direction (the side sight passes from); else `ROOM_SIDE_NEEDED`.
3. The light sits at the window's middle, its cone facing into the room; `dim` is 1.5 spaces per space of window
   length, `bright` keeps the preset's bright-to-dim ratio. `fields` `bright`, `dim` or `rotation` override them.

`wall` and `window` together are `LIGHT_INVALID`. A light with neither needs `at` [x, y].

## Paging

`find_lights` returns `{ rows, total, nextCursor? }` within 4,000 bytes. Pass `nextCursor` back as `cursor` with the
same arguments for the next page; no `nextCursor` means the last page. A cursor not from `find_lights`, or past the
end, is `CURSOR_INVALID`: call again without it.

## Results

- `place_lights`: `{ lights: [{ id, number }] }` in the order given; `number` is the view number (`l4`).
- `find_lights` row: `{ number, id, level, at: [x, y], preset, on, darkness: [min, max] }`; `preset` null for none;
  `number` is that light's view number on the row's `level` only.
- `edit_lights`: `{ matched, changed, deleted, failures }`; a failure row is `{ light, code, text }` with code
  `LIGHT_NOT_FOUND` (no such id or number) or `FIELD_INVALID` (the fields leave that light's darkness range
  inverted). The other lights are still changed.
- `set_mood`: `{ scene, changed }`, the environment keys that changed.
- `save_preset`: `{ kind, name, created, changed }`; nothing changed asks nothing and saves nothing.

## edit_lights rules

Exactly one of `lights` and `where` (`SELECTION_INVALID`). At least one change; `delete` with no other change;
`move` names one light (`EDIT_INVALID`). `apply` writes every field of the preset, then `fields` over it; without
`apply`, `fields` change only their keys. A light named twice counts once. View numbers in `lights` are read on
`level` (the initial level when not given); each level numbers its lights apart, so `l3` from another level's row
or view can name a different light there. Pass that row's `level` with its numbers, or pass ids.

## Codes

| Code | What to do |
|---|---|
| `SCENE_NOT_FOUND`, `LEVEL_NOT_FOUND` | Pass a scene or level id that exists |
| `LIGHT_INVALID` | Fix the light the message names (`at`, `wall`, `window`) |
| `FIELD_INVALID` | Fix the `key=value` entry named: key, value form or range |
| `PRESET_NOT_FOUND` | Use a preset that exists; the GM may have renamed or deleted it |
| `PRESET_NAME_INVALID` | Use a name of a-z, 0-9, space and "-", 1 to 40 characters, not `none` |
| `PRESET_STALE` | The GM edited the preset while asked; call again |
| `PRESET_SAVE_TIMEOUT` | Over 10 seconds; it may still land. Wait, call again: `changed: []` means it landed |
| `WALL_NOT_FOUND`, `WALL_NOT_WINDOW` | View the walls again; use a window wall or a `window` segment |
| `ROOM_SIDE_NEEDED` | Call again with `at`, a point inside the room |
| `SELECTION_INVALID`, `EDIT_INVALID` | Fix the arguments as the message says |
| `WHERE_INVALID` | Fix the filter entry named |
| `CURSOR_INVALID` | Call `find_lights` again without `cursor` |
| `NOTHING_TO_SET` | Give `mood`, `fields` or `globalLight` |
| `APPROVAL_DENIED` | The GM said no: tell the user, do not retry |
| `APPROVAL_STALE` | The world changed while the GM was asked: call again |
| `GATE_DENIED` | A setting forbids it (Always deny): tell the user which |
| `ARGS_INVALID` | An argument does not fit the tool's schema |
