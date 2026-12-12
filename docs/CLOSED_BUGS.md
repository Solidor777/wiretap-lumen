# Closed bugs

## Closed with the owner's answers (2026-12-10)

- [place_lights] A `wall` given as an id was looked up on the whole scene, so a window wall on another level could be
  used. Fixed: a wall id, like a view number, must name a wall on the chosen level, else `WALL_NOT_FOUND`.
- [Preset editor] A Save clicked while an Add or a Duplicate was still queued stored the newly selected preset's shown
  fields and dropped the GM's edits. Fixed: Save reads the selection, the shown preset and the field inputs at the
  click (`5b9a893`).

## Closed in M1: lighting (2026-12-10)

- [edit_lights] With `where`, `level` was ignored, so an edit could change lights on every level of the scene. Fixed:
  `where` with `level` selects that level's lights only (`ebbcb42`).
- [place_lights] A window light given only `dim` got a wrong bright radius. Fixed: the bright radius keeps the preset's
  bright-to-dim ratio of the given dim (`6335803`).
- [Presets] Two preset saves at once, or a `save_preset` beside an editor save, could drop one approved change. Fixed:
  every preset change of one browser runs through one queue (`queuePresetChange`, `3cf5940`).
- [Preset editor] Save could undo a preset change made after the window opened. Fixed: Save refuses with
  `PRESET_STALE` and shows the stored fields (`3cf5940`).
- [Preset editor] Save on a preset that no longer exists threw a TypeError. Fixed: it shows `PRESET_NOT_FOUND`
  (`3cf5940`).
- [Guide skill] The guide did not say view numbers belong to one level, so an edit by number could hit a light on
  another level (fixed in `f173671`); and it said a `where` edit looks at every level even with `level` given (fixed
  in `ae8da12`).
- [Wording and refusals] `edit_lights` `move` with fewer than two numbers was not refused; the `WALL_NOT_FOUND` text
  said "on this level" for a wall id, which is looked up on the whole scene; the guide said every tool takes `scene`
  and `level` and that every preset save asks the GM; the editor class did not cite the ApplicationV2 rules it relies
  on. Fixed: `move` needs two numbers (`EDIT_INVALID`), the text names both lookups, the guide names which tools take
  `scene` and `level` and says a save may ask, and the class comment cites `client/applications/api/application.mjs`
  (`351a9ed`, `7bfd57f`).
