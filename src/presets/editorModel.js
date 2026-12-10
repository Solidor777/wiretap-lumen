import { LumenError } from '~/errors.js';
import { LIGHT_KIND } from '~/constants.js';
import { LIGHT_FIELDS, MOOD_FIELDS, checkRanges } from '~/presets/fields.js';
import { SHIPPED_LIGHTS, SHIPPED_MOODS, isShipped, newPresetFields } from '~/presets/shipped.js';
import { checkPresetName, findPreset } from '~/presets/store.js';

/** @typedef {import('~/presets/shipped.js').Preset} Preset */
/** @typedef {import('~/presets/shipped.js').Presets} Presets */

/**
 * Find a preset that must exist.
 * @param {Presets} presets - The presets to search.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The name to look up, compared exactly.
 * @returns {Preset} The preset of that name, from the given presets.
 * @throws {LumenError} PRESET_NOT_FOUND when the kind has no preset of that name.
 */
function requirePreset(presets, kind, name) {
   /** @type {Preset | undefined} The preset found. */
   const preset = findPreset(presets, kind, name);
   if (!preset) {
      throw new LumenError('PRESET_NOT_FOUND', `no ${kind} preset "${name}"`);
   }
   return preset;
}

/**
 * Check a new preset name and that no preset of the kind holds it.
 * @param {Presets} presets - The presets the name joins.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {unknown} name - The new name.
 * @returns {string} The checked name, unchanged.
 * @throws {LumenError} PRESET_NAME_INVALID for a name that breaks the rule; PRESET_NAME_TAKEN for a name in use.
 */
function freeName(presets, kind, name) {
   checkPresetName(name);
   if (findPreset(presets, kind, name)) {
      throw new LumenError('PRESET_NAME_TAKEN', `a ${kind} preset "${name}" already exists`);
   }
   return name;
}

/**
 * Refuse a change that only a preset the GM added may take.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The name of the preset to be renamed or deleted.
 * @returns {void}
 * @throws {LumenError} PRESET_SHIPPED when the preset is shipped.
 */
function refuseShipped(kind, name) {
   if (isShipped(kind, name)) {
      throw new LumenError('PRESET_SHIPPED', `"${name}" is a shipped preset; it cannot be renamed or deleted`);
   }
}

/**
 * Add a preset with the starting fields of its kind at the end of its kind's list.
 * @param {Presets} presets - The current presets, left untouched.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The new preset's name.
 * @returns {Presets} The new presets.
 * @throws {LumenError} PRESET_NAME_INVALID or PRESET_NAME_TAKEN.
 */
export function addPreset(presets, kind, name) {
   /** @type {Presets} The copy that takes the change. */
   const next = structuredClone(presets);
   next[kind].push({
      name: freeName(next, kind, name),
      fields: newPresetFields(kind),
   });
   return next;
}

/**
 * Copy a preset's fields under a new name at the end of its kind's list.
 * @param {Presets} presets - The current presets, left untouched.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The preset to copy.
 * @param {string} newName - The copy's name.
 * @returns {Presets} The new presets.
 * @throws {LumenError} PRESET_NOT_FOUND, PRESET_NAME_INVALID or PRESET_NAME_TAKEN.
 */
export function duplicatePreset(presets, kind, name, newName) {
   /** @type {Presets} The copy that takes the change. */
   const next = structuredClone(presets);
   /** @type {Preset} The preset copied. */
   const source = requirePreset(next, kind, name);
   next[kind].push({
      name: freeName(next, kind, newName),
      fields: { ...source.fields },
   });
   return next;
}

/**
 * Rename a preset the GM added, keeping its place in the list.
 * @param {Presets} presets - The current presets, left untouched.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The preset to rename.
 * @param {string} newName - Its new name.
 * @returns {Presets} The new presets.
 * @throws {LumenError} PRESET_NOT_FOUND, PRESET_SHIPPED, PRESET_NAME_INVALID or PRESET_NAME_TAKEN.
 */
export function renamePreset(presets, kind, name, newName) {
   /** @type {Presets} The copy that takes the change. */
   const next = structuredClone(presets);
   /** @type {Preset} The preset renamed. */
   const preset = requirePreset(next, kind, name);
   refuseShipped(kind, name);
   preset.name = freeName(next, kind, newName);
   return next;
}

/**
 * Delete a preset the GM added. Lights placed from it keep its name in their flag.
 * @param {Presets} presets - The current presets, left untouched.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The preset to delete.
 * @returns {Presets} The new presets.
 * @throws {LumenError} PRESET_NOT_FOUND or PRESET_SHIPPED.
 */
export function deletePreset(presets, kind, name) {
   /** @type {Presets} The copy that takes the change. */
   const next = structuredClone(presets);
   requirePreset(next, kind, name);
   refuseShipped(kind, name);
   next[kind] = next[kind].filter((preset) => preset.name !== name);
   return next;
}

/**
 * Restore a shipped preset's shipped fields.
 * @param {Presets} presets - The current presets, left untouched.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The preset to reset.
 * @returns {Presets} The new presets.
 * @throws {LumenError} PRESET_NOT_FOUND, or PRESET_NOT_SHIPPED for a preset the GM added.
 */
export function resetPreset(presets, kind, name) {
   /** @type {Presets} The copy that takes the change. */
   const next = structuredClone(presets);
   /** @type {Preset} The preset reset. */
   const preset = requirePreset(next, kind, name);
   if (!isShipped(kind, name)) {
      throw new LumenError('PRESET_NOT_SHIPPED', `"${name}" is not a shipped preset; there is nothing to reset to`);
   }
   /** @type {readonly Preset[]} The shipped presets of the kind. */
   const shipped = kind === LIGHT_KIND ? SHIPPED_LIGHTS : SHIPPED_MOODS;
   preset.fields = structuredClone(shipped.find((entry) => entry.name === name).fields);
   return next;
}

/**
 * Merge values over a preset's fields and check the darkness ranges of the result.
 * @param {Presets} presets - The current presets, left untouched.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The preset to change.
 * @param {import('~/presets/fields.js').FieldValues} values - The values to merge, keyed by field key.
 * @returns {Presets} The new presets.
 * @throws {LumenError} PRESET_NOT_FOUND; FIELD_INVALID for a key outside the kind's table or a broken range.
 */
export function updatePresetFields(presets, kind, name, values) {
   /** @type {Presets} The copy that takes the change. */
   const next = structuredClone(presets);
   /** @type {Preset} The preset changed. */
   const preset = requirePreset(next, kind, name);
   /** @type {string[]} The keys the kind's presets hold. */
   const keys = (kind === LIGHT_KIND ? LIGHT_FIELDS : MOOD_FIELDS).map((spec) => spec.key);
   for (const key of Object.keys(values)) {
      if (!keys.includes(key)) {
         throw new LumenError('FIELD_INVALID', `${name}: ${key} is not a field of a ${kind} preset`);
      }
   }
   /** @type {import('~/presets/fields.js').FieldValues} The merged fields. */
   const merged = {
      ...preset.fields,
      ...values,
   };
   checkRanges(merged, name);
   preset.fields = merged;
   return next;
}
