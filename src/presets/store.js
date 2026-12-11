import { LumenError } from '~/errors.js';
import { MODULE_ID, NONE, PRESETS_SETTING, PRESET_CHANGE_TIMEOUT_MS, PRESET_NAME_MAX_CHARS } from '~/constants.js';

/** @typedef {import('~/presets/shipped.js').Preset} Preset */
/** @typedef {import('~/presets/shipped.js').Presets} Presets */

/** @type {RegExp} The characters a preset name may hold: a-z, 0-9, space and `-`. */
const NAME_PATTERN = /^[a-z0-9 -]+$/;

/** @type {Promise<void>} Settles when the last preset change queued in this browser has ended. */
let changeQueue = Promise.resolve();

/**
 * Run a change and fail it when it has not ended within `PRESET_CHANGE_TIMEOUT_MS`, so a settings write the server
 * never answers does not hold the queue. The change itself is not stopped: its write may still be stored later.
 * @template T
 * @param {() => Promise<T>} change - Reads the presets, writes them and resolves once the write is stored.
 * @returns {Promise<T>} What the change resolves to, or its rejection, or the timeout.
 * @throws {LumenError} PRESET_SAVE_TIMEOUT when the change has not ended in time.
 */
function runWithTimeout(change) {
   /** @type {number | undefined} The timer that fails the change. */
   let timer;
   /** @type {Promise<never>} Rejects once the time is up. */
   const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => {
         reject(new LumenError(
            'PRESET_SAVE_TIMEOUT',
            `the preset change did not finish within ${PRESET_CHANGE_TIMEOUT_MS / 1000} seconds; it may still be `
               + 'stored later',
         ));
      }, PRESET_CHANGE_TIMEOUT_MS);
   });
   return Promise.race([
      change(),
      timeout,
   ]).finally(() => {
      clearTimeout(timer);
   });
}

/**
 * Run a change that reads the stored presets and writes them back after every change queued before it in this
 * browser has ended, whether it succeeded, failed or timed out. Foundry updates the stored value only once the server
 * answers a write, so two changes that ran together would read the same value and the later write would drop the
 * earlier change. A change still running after `PRESET_CHANGE_TIMEOUT_MS` fails with PRESET_SAVE_TIMEOUT and the
 * next change starts. Changes made in another browser are not ordered by this queue.
 * @template T
 * @param {() => Promise<T>} change - Reads the presets, writes them and resolves once the write is stored.
 * @returns {Promise<T>} What the change resolves to, or its rejection.
 * @throws {LumenError} PRESET_SAVE_TIMEOUT when the change has not ended in time.
 */
export function queuePresetChange(change) {
   /** @type {Promise<T>} The change, started once the queue before it has settled. */
   const run = changeQueue.then(() => runWithTimeout(change));
   changeQueue = run.then(
      () => {},
      () => {},
   );
   return run;
}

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
