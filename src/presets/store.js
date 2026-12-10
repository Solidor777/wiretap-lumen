import { LumenError } from '~/errors.js';
import { MODULE_ID, NONE, PRESETS_SETTING, PRESET_NAME_MAX_CHARS } from '~/constants.js';

/** @typedef {import('~/presets/shipped.js').Preset} Preset */
/** @typedef {import('~/presets/shipped.js').Presets} Presets */

/** @type {RegExp} The characters a preset name may hold: a-z, 0-9, space and `-`. */
const NAME_PATTERN = /^[a-z0-9 -]+$/;

/**
 * Read the stored presets.
 * @param {{ get: Function }} [settings] - The settings store; Foundry's `game.settings` by default.
 * @returns {Presets} A deep copy of the stored presets the caller may change.
 */
export function readPresets(settings = game.settings) {
   return structuredClone(settings.get(MODULE_ID, PRESETS_SETTING));
}

/**
 * Find a preset by kind and exact name.
 * @param {Presets} presets - The presets to search.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The preset name, compared exactly.
 * @returns {Preset | undefined} The preset, or undefined when the kind has none of that name.
 */
export function findPreset(presets, kind, name) {
   return presets[kind].find((preset) => preset.name === name);
}

/**
 * Store the whole presets value.
 * @param {Presets} presets - The presets to store.
 * @param {{ set: Function }} [settings] - The settings store; Foundry's `game.settings` by default.
 * @returns {Promise<void>} Resolves once the setting is stored.
 */
export async function writePresets(presets, settings = game.settings) {
   await settings.set(MODULE_ID, PRESETS_SETTING, presets);
}

/**
 * Check a preset name: 1 to 40 characters from a-z, 0-9, space and `-`, not starting or ending with a space and
 * not the word for no preset.
 * @param {unknown} name - The name to check.
 * @returns {string} The checked name, unchanged.
 * @throws {LumenError} PRESET_NAME_INVALID when the name breaks the rule.
 */
export function checkPresetName(name) {
   /** @type {boolean} Whether the name follows the rule. */
   const valid = typeof name === 'string'
      && name.length >= 1
      && name.length <= PRESET_NAME_MAX_CHARS
      && NAME_PATTERN.test(name)
      && name.trim() === name
      && name !== NONE;
   if (!valid) {
      throw new LumenError(
         'PRESET_NAME_INVALID',
         `a preset name is 1 to ${PRESET_NAME_MAX_CHARS} characters from a-z, 0-9, space and "-", not starting or `
            + `ending with a space, and not "${NONE}"`,
      );
   }
   return name;
}
