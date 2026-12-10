import { LIGHT_FIELDS, MOOD_FIELDS } from '~/presets/fields.js';
import { LIGHT_KIND } from '~/constants.js';

/**
 * @typedef {object} Preset
 * @property {string} name - The preset name.
 * @property {import('~/presets/fields.js').FieldValues} fields - Every key of the kind's field table, no other key.
 */

/**
 * @typedef {object} Presets
 * @property {Preset[]} light - The light presets, in list order.
 * @property {Preset[]} mood - The mood presets, in list order.
 */

/**
 * Freeze a value and everything inside it.
 * @param {any} value - The value to freeze.
 * @returns {any} The same value, frozen.
 */
function deepFreeze(value) {
   if (value !== null && typeof value === 'object') {
      for (const inner of Object.values(value)) {
         deepFreeze(inner);
      }
      Object.freeze(value);
   }
   return value;
}

/**
 * Build a light preset from a row of values in light field table order.
 * @param {string} name - The name the preset is shipped under.
 * @param {Array<number|string|null>} row - One value per light field, in table order.
 * @returns {Preset} The preset, its fields keyed by the light field keys.
 */
function lightPreset(name, row) {
   return {
      name,
      fields: Object.fromEntries(LIGHT_FIELDS.map((spec, index) => [
         spec.key,
         row[index],
      ])),
   };
}

/**
 * Foundry's initial environment values of a scene (FV/common/documents/scene.mjs:116-133 and the global light's
 * LightData fields, FV/common/data/data.mjs line 42). The dark hue is Foundry's 257/360 rounded to four places.
 * @type {Readonly<import('~/presets/fields.js').FieldValues>}
 */
export const MOOD_DEFAULTS = deepFreeze({
   darknessLevel: 0,
   'globalLight.enabled': false,
   'globalLight.alpha': 0.5,
   'globalLight.bright': false,
   'globalLight.color': null,
   'globalLight.luminosity': 0,
   'globalLight.saturation': 0,
   'globalLight.contrast': 0,
   'globalLight.shadows': 0,
   'globalLight.darkness.min': 0,
   'globalLight.darkness.max': 1,
   'base.hue': 0,
   'base.intensity': 0,
   'base.luminosity': 0,
   'base.saturation': 0,
   'base.shadows': 0,
   'dark.hue': 0.7139,
   'dark.intensity': 0,
   'dark.luminosity': -0.25,
   'dark.saturation': 0,
   'dark.shadows': 0,
});

/**
 * Build a mood preset: every mood field from the defaults, then the given changes.
 * @param {string} name - The name the preset is shipped under.
 * @param {import('~/presets/fields.js').FieldValues} changes - The fields that differ from the defaults.
 * @returns {Preset} The preset with every mood field, in table order.
 */
function moodPreset(name, changes) {
   return {
      name,
      fields: Object.fromEntries(MOOD_FIELDS.map((spec) => [
         spec.key,
         spec.key in changes ? changes[spec.key] : MOOD_DEFAULTS[spec.key],
      ])),
   };
}

/**
 * Key the five tone values of one side of a scene's environment.
 * @param {string} side - `base` or `dark`.
 * @param {number[]} values - Hue, intensity, luminosity, saturation and shadows.
 * @returns {import('~/presets/fields.js').FieldValues} The values keyed `<side>.<tone>`.
 */
function tones(side, values) {
   /** @type {string[]} The tone names in table order. */
   const names = [
      'hue',
      'intensity',
      'luminosity',
      'saturation',
      'shadows',
   ];
   return Object.fromEntries(names.map((tone, index) => [
      `${side}.${tone}`,
      values[index],
   ]));
}

/**
 * The shipped light presets. Radii are grid spaces. Rows follow the light field table: bright, dim, color, alpha,
 * angle, animation type, speed and intensity, darkness min and max. The animation types are keys of Foundry's
 * `CONFIG.Canvas.lightAnimations` (FV/client/config.mjs:832). Daylight is on only up to darkness 0.5.
 * @type {readonly Preset[]}
 */
export const SHIPPED_LIGHTS = deepFreeze([
   lightPreset('torch', [
      4,
      8,
      '#ff9329',
      0.4,
      360,
      'torch',
      5,
      5,
      0,
      1,
   ]),
   lightPreset('candle', [
      1,
      2,
      '#ffb46b',
      0.3,
      360,
      'flame',
      3,
      3,
      0,
      1,
   ]),
   lightPreset('lamp', [
      3,
      6,
      '#ffd18c',
      0.35,
      360,
      null,
      5,
      5,
      0,
      1,
   ]),
   lightPreset('brazier', [
      3,
      6,
      '#ff7b29',
      0.45,
      360,
      'torch',
      4,
      6,
      0,
      1,
   ]),
   lightPreset('campfire', [
      4,
      8,
      '#ff8a2b',
      0.45,
      360,
      'flame',
      4,
      6,
      0,
      1,
   ]),
   lightPreset('fire', [
      6,
      12,
      '#ff6a1f',
      0.5,
      360,
      'flame',
      6,
      8,
      0,
      1,
   ]),
   lightPreset('magical', [
      3,
      6,
      '#8f6bff',
      0.5,
      360,
      'pulse',
      3,
      4,
      0,
      1,
   ]),
   lightPreset('generic', [
      4,
      8,
      null,
      0.5,
      360,
      null,
      5,
      5,
      0,
      1,
   ]),
   lightPreset('daylight', [
      2,
      4,
      '#fff4d6',
      0.25,
      120,
      null,
      5,
      5,
      0,
      0.5,
   ]),
]);

/**
 * The shipped mood presets. Each changes only the fields it names; the rest are `MOOD_DEFAULTS`.
 * @type {readonly Preset[]}
 */
export const SHIPPED_MOODS = deepFreeze([
   moodPreset('dusk', {
      darknessLevel: 0.45,
      ...tones('base', [
         0.08,
         0.3,
         0,
         0.1,
         0.2,
      ]),
      ...tones('dark', [
         0.7139,
         0.3,
         -0.25,
         0,
         0,
      ]),
   }),
   moodPreset('night', {
      darknessLevel: 0.8,
      ...tones('dark', [
         0.6389,
         0.4,
         -0.3,
         0,
         0.3,
      ]),
   }),
   moodPreset('cave', {
      darknessLevel: 0.9,
      ...tones('dark', [
         0.0833,
         0.1,
         -0.4,
         -0.3,
         0.5,
      ]),
   }),
   moodPreset('underdark', {
      darknessLevel: 1,
      ...tones('dark', [
         0.75,
         0.4,
         -0.5,
         -0.2,
         0.6,
      ]),
   }),
   moodPreset('sunny', {
      darknessLevel: 0,
      'globalLight.enabled': true,
      'globalLight.bright': true,
      ...tones('base', [
         0.1389,
         0.2,
         0.1,
         0.1,
         0.3,
      ]),
   }),
]);

/**
 * Copy the shipped presets.
 * @returns {Presets} A deep copy the caller may change.
 */
export function shippedPresets() {
   return {
      light: structuredClone(SHIPPED_LIGHTS),
      mood: structuredClone(SHIPPED_MOODS),
   };
}

/**
 * Tell whether a preset name is one this module ships for a kind.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @param {string} name - The name to look for, compared exactly.
 * @returns {boolean} True for a shipped name of that kind.
 */
export function isShipped(kind, name) {
   return (kind === LIGHT_KIND ? SHIPPED_LIGHTS : SHIPPED_MOODS).some((preset) => preset.name === name);
}

/**
 * Give the fields a new preset of a kind starts with.
 * @param {'light'|'mood'} kind - Which list the preset is in.
 * @returns {import('~/presets/fields.js').FieldValues} A copy: the generic light's fields, or the mood defaults.
 */
export function newPresetFields(kind) {
   if (kind === LIGHT_KIND) {
      return { ...SHIPPED_LIGHTS.find((preset) => preset.name === 'generic').fields };
   }
   return { ...MOOD_DEFAULTS };
}
