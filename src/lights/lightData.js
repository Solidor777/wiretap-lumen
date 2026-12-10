import { LIGHT_FIELDS, checkRanges } from '~/presets/fields.js';

/** @typedef {import('~/presets/fields.js').FieldValues} FieldValues */

/**
 * Foundry's initial values of the light fields lumen sets (FV/common/data/data.mjs, class LightData at line 42).
 * Radii are in grid spaces, as every lumen value is.
 * @type {Readonly<FieldValues>}
 */
export const FOUNDRY_LIGHT_DEFAULTS = Object.freeze({
   bright: 0,
   dim: 0,
   color: null,
   alpha: 0.5,
   angle: 360,
   'animation.type': null,
   'animation.speed': 5,
   'animation.intensity': 5,
   'darkness.min': 0,
   'darkness.max': 1,
});

/** @type {readonly string[]} The light field keys that hold a radius. */
const RADIUS_KEYS = Object.freeze(LIGHT_FIELDS.filter((spec) => spec.radius).map((spec) => spec.key));

/**
 * Round a number to two decimal places, the step of Foundry's light radii (FV/common/data/data.mjs, LightData).
 * @param {number} value - The number.
 * @returns {number} The number rounded to two places.
 */
export function round2(value) {
   return Math.round(value * 100) / 100;
}

/**
 * Layer Foundry's defaults, a preset's fields and overrides into the values of one light. Rotation is not a light
 * field and is dropped.
 * @param {{ fields: FieldValues } | undefined} preset - The preset, or undefined for none.
 * @param {FieldValues} overrides - The values given with the call.
 * @param {string} label - What the light is, the start of a refusal message.
 * @returns {FieldValues} The merged light values.
 * @throws {LumenError} FIELD_INVALID when the merged darkness range has its bottom above its top.
 */
export function lightValues(preset, overrides, label) {
   /** @type {FieldValues} The merged values. */
   const values = {
      ...FOUNDRY_LIGHT_DEFAULTS,
      ...preset?.fields,
      ...overrides,
   };
   delete values.rotation;
   checkRanges(values, label);
   return values;
}

/**
 * Read a placed light's config back as light values in grid spaces.
 * @param {object} config - The light's `config`, Foundry LightData.
 * @param {number} gridDistance - The scene's distance units per grid space.
 * @returns {FieldValues} Every light field value; the colour as `#rrggbb` or null.
 */
export function currentValues(config, gridDistance) {
   /** @type {FieldValues} The values read. */
   const values = {};
   for (const { key, radius } of LIGHT_FIELDS) {
      /** @type {any} The value at the key's dotted path. */
      const value = key.split('.').reduce((inner, part) => inner?.[part], config);
      values[key] = radius ? round2(value / gridDistance) : value;
   }
   // Foundry hands a ColorField value as a Color, whose toString gives "#rrggbb" (FV/common/utils/color.mjs:180).
   values.color = values.color === null || values.color === undefined ? null : String(values.color);
   return values;
}

/**
 * Convert one light value to Foundry's data: a radius in spaces becomes distance units rounded to two places.
 * @param {string} key - The light field key.
 * @param {number|boolean|string|null} value - The value in lumen's units.
 * @param {number} gridDistance - The scene's distance units per grid space.
 * @returns {number|boolean|string|null} The value in Foundry's units.
 */
function foundryValue(key, value, gridDistance) {
   return RADIUS_KEYS.includes(key) ? round2(value * gridDistance) : value;
}

/**
 * Build a light's Foundry `config` from full light values.
 * @param {FieldValues} values - Every light field value, radii in grid spaces.
 * @param {number} gridDistance - The scene's distance units per grid space.
 * @returns {object} The config: bright, dim, color, alpha, angle, animation and darkness.
 */
export function toConfig(values, gridDistance) {
   return {
      bright: foundryValue('bright', values.bright, gridDistance),
      dim: foundryValue('dim', values.dim, gridDistance),
      color: values.color,
      alpha: values.alpha,
      angle: values.angle,
      animation: {
         type: values['animation.type'],
         speed: values['animation.speed'],
         intensity: values['animation.intensity'],
      },
      darkness: {
         min: values['darkness.min'],
         max: values['darkness.max'],
      },
   };
}

/**
 * Build one set patch per light field present in the values, in table order, radii converted as `toConfig` does.
 * @param {FieldValues} values - The light values to write, radii in grid spaces.
 * @param {number} gridDistance - The scene's distance units per grid space.
 * @returns {Array<{ path: string, value: number|boolean|string|null, op: 'set' }>} One patch per field present.
 */
export function configPatches(values, gridDistance) {
   return LIGHT_FIELDS.filter(({ key }) => key in values).map(({ key }) => ({
      path: `config.${key}`,
      value: foundryValue(key, values[key], gridDistance),
      op: 'set',
   }));
}
