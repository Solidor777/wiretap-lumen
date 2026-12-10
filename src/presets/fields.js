import { LumenError } from '~/errors.js';
import { NONE } from '~/constants.js';

/** @typedef {'number'|'integer'|'boolean'|'color'|'animation'} FieldKind - How a field's value is written. */

/**
 * @typedef {object} FieldSpec
 * @property {string} key - The flat dotted key, such as `animation.type`.
 * @property {FieldKind} kind - How the value is written.
 * @property {number} [min] - The smallest allowed value of a number or integer field.
 * @property {number} [max] - The largest allowed value of a number or integer field.
 * @property {number} [below] - A bound the value of a number field stays under.
 * @property {true} [radius] - Marks a radius in grid spaces, stored in Foundry's distance units.
 */

/** @typedef {Record<string, number|boolean|string|null>} FieldValues - Values keyed by flat dotted field keys. */

/**
 * The light fields, in table order. The bounds mirror Foundry's LightData schema
 * (FV/common/data/data.mjs, class LightData at line 42).
 * @type {readonly FieldSpec[]}
 */
export const LIGHT_FIELDS = Object.freeze([
   {
      key: 'bright',
      kind: 'number',
      min: 0,
      radius: true,
   },
   {
      key: 'dim',
      kind: 'number',
      min: 0,
      radius: true,
   },
   {
      key: 'color',
      kind: 'color',
   },
   range('alpha', 0, 1),
   range('angle', 0, 360),
   {
      key: 'animation.type',
      kind: 'animation',
   },
   {
      key: 'animation.speed',
      kind: 'integer',
      min: 0,
      max: 10,
   },
   {
      key: 'animation.intensity',
      kind: 'integer',
      min: 1,
      max: 10,
   },
   range('darkness.min', 0, 1),
   range('darkness.max', 0, 1),
].map((spec) => Object.freeze(spec)));

/** @type {readonly FieldSpec[]} The fields a placed light takes: the light fields, then its rotation in degrees. */
export const PLACE_FIELDS = Object.freeze([
   ...LIGHT_FIELDS,
   Object.freeze(range('rotation', 0, 360)),
]);

/**
 * The mood fields, in table order: a scene's `environment` values. The bounds mirror Foundry's Scene schema
 * (FV/common/documents/scene.mjs:116-133, its tone schema at :54-60, and FV/common/data/fields.mjs:3844, where
 * HueField keeps a hue at least 0 and below 1).
 * @type {readonly FieldSpec[]}
 */
export const MOOD_FIELDS = Object.freeze([
   range('darknessLevel', 0, 1),
   {
      key: 'globalLight.enabled',
      kind: 'boolean',
   },
   range('globalLight.alpha', 0, 1),
   {
      key: 'globalLight.bright',
      kind: 'boolean',
   },
   {
      key: 'globalLight.color',
      kind: 'color',
   },
   range('globalLight.luminosity', 0, 1),
   range('globalLight.saturation', -1, 1),
   range('globalLight.contrast', -1, 1),
   range('globalLight.shadows', 0, 1),
   range('globalLight.darkness.min', 0, 1),
   range('globalLight.darkness.max', 0, 1),
   ...toneFields('base'),
   ...toneFields('dark'),
].map((spec) => Object.freeze(spec)));

/** @type {RegExp} A colour as `#rrggbb`, in any case. */
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

/** @type {Array<[string, string]>} The darkness range pairs whose bottom may not be above their top. */
const RANGE_PAIRS = [
   [
      'darkness.min',
      'darkness.max',
   ],
   [
      'globalLight.darkness.min',
      'globalLight.darkness.max',
   ],
];

/**
 * Build the spec of a number field with both bounds.
 * @param {string} key - The field key.
 * @param {number} min - The smallest allowed value.
 * @param {number} max - The largest allowed value.
 * @returns {FieldSpec} The spec.
 */
function range(key, min, max) {
   return {
      key,
      kind: 'number',
      min,
      max,
   };
}

/**
 * Build the five tone fields of one side of a scene's environment.
 * @param {string} side - `base` or `dark`.
 * @returns {FieldSpec[]} Hue, intensity, luminosity, saturation and shadows, in that order.
 */
function toneFields(side) {
   return [
      {
         key: `${side}.hue`,
         kind: 'number',
         min: 0,
         below: 1,
      },
      range(`${side}.intensity`, 0, 1),
      range(`${side}.luminosity`, -1, 1),
      range(`${side}.saturation`, -1, 1),
      range(`${side}.shadows`, 0, 1),
   ];
}

/**
 * Describe the allowed values of a number or integer field.
 * @param {FieldSpec} spec - The field spec.
 * @returns {string} The bounds as words, such as `outside 0 to 1`.
 */
function boundsText(spec) {
   if (spec.below !== undefined) {
      return `outside ${spec.min} to below ${spec.below}`;
   }
   if (spec.max === undefined) {
      return `below ${spec.min}`;
   }
   return `outside ${spec.min} to ${spec.max}`;
}

/**
 * Read one value of a field.
 * @param {FieldSpec} spec - The field spec.
 * @param {string} text - The written value.
 * @param {string[]} animationTypes - The light animation types Foundry knows.
 * @returns {{ value?: number|boolean|string|null, problem?: string }} The value read, or the reason it is refused.
 */
function readValue(spec, text, animationTypes) {
   if (spec.kind === 'boolean') {
      if (text === 'true' || text === 'false') {
         return { value: text === 'true' };
      }
      return { problem: 'is not true or false' };
   }
   if (spec.kind === 'color') {
      if (text === NONE) {
         return { value: null };
      }
      if (COLOR_PATTERN.test(text)) {
         return { value: text.toLowerCase() };
      }
      return { problem: `is not a colour #rrggbb or ${NONE}` };
   }
   if (spec.kind === 'animation') {
      if (text === NONE) {
         return { value: null };
      }
      if (animationTypes.includes(text)) {
         return { value: text };
      }
      return { problem: 'is not a light animation of this world' };
   }
   /** @type {number} The written value as a number; an empty value is not a number. */
   const value = text === '' ? NaN : Number(text);
   if (!Number.isFinite(value)) {
      return { problem: 'is not a number' };
   }
   if (spec.kind === 'integer' && !Number.isInteger(value)) {
      return { problem: 'is not a whole number' };
   }
   /** @type {boolean} Whether the value is inside the field's bounds. */
   const inside = value >= spec.min
      && (spec.max === undefined || value <= spec.max)
      && (spec.below === undefined || value < spec.below);
   if (!inside) {
      return { problem: `is ${boundsText(spec)}` };
   }
   return { value };
}

/**
 * Read a list of `key=value` entries against a field table.
 * @param {string[]} [list] - The entries; undefined or empty gives no values.
 * @param {readonly FieldSpec[]} table - The fields the entries may set.
 * @param {object} options - How to read the entries.
 * @param {string[]} [options.animationTypes] - The light animation types Foundry knows.
 * @param {string} options.label - What the entries belong to, the start of every refusal message.
 * @returns {FieldValues} The values read, keyed by field key.
 * @throws {LumenError} FIELD_INVALID naming the entry: no `=`, an unknown key, a bad value or a key given twice.
 */
export function parseFieldList(list, table, { animationTypes = [], label }) {
   /** @type {FieldValues} The values read so far. */
   const values = {};
   for (const entry of list ?? []) {
      /** @type {number} Where the first `=` of the entry is. */
      const split = entry.indexOf('=');
      if (split < 0) {
         throw new LumenError('FIELD_INVALID', `${label}: "${entry}" has no "="`);
      }
      /** @type {string} The field key the entry names. */
      const key = entry.slice(0, split);
      /** @type {FieldSpec | undefined} The spec of that field. */
      const spec = table.find((candidate) => candidate.key === key);
      if (!spec) {
         throw new LumenError('FIELD_INVALID', `${label}: "${entry}" names no field`);
      }
      if (key in values) {
         throw new LumenError('FIELD_INVALID', `${label}: "${entry}" gives ${key} twice`);
      }
      /** @type {{ value?: number|boolean|string|null, problem?: string }} The value read, or the refusal reason. */
      const read = readValue(spec, entry.slice(split + 1), animationTypes);
      if (read.problem) {
         throw new LumenError('FIELD_INVALID', `${label}: "${entry}" ${read.problem}`);
      }
      values[key] = read.value;
   }
   return values;
}

/**
 * Check that no darkness range has its bottom above its top. A pair with an end missing is not checked.
 * @param {FieldValues} values - The values to check.
 * @param {string} label - What the values belong to, the start of the refusal message.
 * @returns {void}
 * @throws {LumenError} FIELD_INVALID when a range's bottom is above its top.
 */
export function checkRanges(values, label) {
   for (const [min, max] of RANGE_PAIRS) {
      if (min in values && max in values && values[min] > values[max]) {
         throw new LumenError('FIELD_INVALID', `${label}: ${min} is above ${max}`);
      }
   }
}
