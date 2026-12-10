import { describe, it, expect } from 'vitest';
import { LIGHT_FIELDS, MOOD_FIELDS, parseFieldList } from '~/presets/fields.js';
import {
   SHIPPED_LIGHTS,
   SHIPPED_MOODS,
   MOOD_DEFAULTS,
   shippedPresets,
   isShipped,
   newPresetFields,
} from '~/presets/shipped.js';

/** @type {string[]} The animation types a test passes where Foundry's light animation keys are read. */
const ANIMATIONS = [
   'torch',
   'flame',
   'pulse',
];

/** @type {string[]} The five tone keys of an environment's base and dark sides, in table order. */
const TONE_KEYS = [
   'hue',
   'intensity',
   'luminosity',
   'saturation',
   'shadows',
];

/**
 * Build a light preset from one row of the agreed table.
 * @param {string} name - The preset name.
 * @param {Array<number|string|null>} row - The table row, in the order of the light field table.
 * @returns {object} The preset with its fields keyed by the light field keys.
 */
function light(name, row) {
   return {
      name,
      fields: {
         bright: row[0],
         dim: row[1],
         color: row[2],
         alpha: row[3],
         angle: row[4],
         'animation.type': row[5],
         'animation.speed': row[6],
         'animation.intensity': row[7],
         'darkness.min': row[8],
         'darkness.max': row[9],
      },
   };
}

/**
 * Key five tone values of one side of the environment.
 * @param {string} side - `base` or `dark`.
 * @param {number[]} values - Hue, intensity, luminosity, saturation and shadows.
 * @returns {object} The values keyed `<side>.<tone>`.
 */
function tones(side, values) {
   return Object.fromEntries(TONE_KEYS.map((key, index) => [
      `${side}.${key}`,
      values[index],
   ]));
}

/** @type {object} Foundry's initial environment values, written out here independently of the module. */
const EXPECTED_MOOD_DEFAULTS = {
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
   ...tones('base', [
      0,
      0,
      0,
      0,
      0,
   ]),
   ...tones('dark', [
      0.7139,
      0,
      -0.25,
      0,
      0,
   ]),
};

/**
 * Build a mood preset over the expected defaults.
 * @param {string} name - The name the mood is shipped under.
 * @param {object} changes - The fields that differ from the defaults.
 * @returns {object} The mood with every mood field.
 */
function mood(name, changes) {
   return {
      name,
      fields: {
         ...EXPECTED_MOOD_DEFAULTS,
         ...changes,
      },
   };
}

/** @type {object[]} The agreed light presets in order. */
const EXPECTED_LIGHTS = [
   light('torch', [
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
   light('candle', [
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
   light('lamp', [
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
   light('brazier', [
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
   light('campfire', [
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
   light('fire', [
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
   light('magical', [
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
   light('generic', [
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
   light('daylight', [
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
];

/** @type {object[]} The agreed moods in order. */
const EXPECTED_MOODS = [
   mood('dusk', {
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
   mood('night', {
      darknessLevel: 0.8,
      ...tones('dark', [
         0.6389,
         0.4,
         -0.3,
         0,
         0.3,
      ]),
   }),
   mood('cave', {
      darknessLevel: 0.9,
      ...tones('dark', [
         0.0833,
         0.1,
         -0.4,
         -0.3,
         0.5,
      ]),
   }),
   mood('underdark', {
      darknessLevel: 1,
      ...tones('dark', [
         0.75,
         0.4,
         -0.5,
         -0.2,
         0.6,
      ]),
   }),
   mood('sunny', {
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
];

/**
 * Write preset fields back as `key=value` entries, null as `none`.
 * @param {object} fields - The preset fields.
 * @returns {string[]} One entry per field.
 */
function entriesOf(fields) {
   return Object.entries(fields).map(([key, value]) => `${key}=${value ?? 'none'}`);
}

describe('shipped presets', () => {
   it('ships the nine light presets in order', () => {
      expect(SHIPPED_LIGHTS.map((preset) => preset.name)).toEqual([
         'torch',
         'candle',
         'lamp',
         'brazier',
         'campfire',
         'fire',
         'magical',
         'generic',
         'daylight',
      ]);
   });

   it('ships the five moods in order', () => {
      expect(SHIPPED_MOODS.map((preset) => preset.name)).toEqual([
         'dusk',
         'night',
         'cave',
         'underdark',
         'sunny',
      ]);
   });

   it('every preset holds every field of its kind and nothing else', () => {
      /** @type {string[]} The light field keys, sorted. */
      const lightKeys = LIGHT_FIELDS.map((spec) => spec.key).sort();
      /** @type {string[]} The mood field keys, sorted. */
      const moodKeys = MOOD_FIELDS.map((spec) => spec.key).sort();
      for (const preset of SHIPPED_LIGHTS) {
         expect(Object.keys(preset.fields).sort(), preset.name).toEqual(lightKeys);
      }
      for (const preset of SHIPPED_MOODS) {
         expect(Object.keys(preset.fields).sort(), preset.name).toEqual(moodKeys);
      }
   });

   it('the shipped light values are the agreed ones', () => {
      expect(SHIPPED_LIGHTS).toEqual(EXPECTED_LIGHTS);
   });

   it('the shipped moods are the agreed ones', () => {
      expect(SHIPPED_MOODS).toEqual(EXPECTED_MOODS);
   });

   it("MOOD_DEFAULTS are Foundry's initial environment values", () => {
      expect(MOOD_DEFAULTS).toEqual(EXPECTED_MOOD_DEFAULTS);
   });

   it('every shipped value passes its own field table', () => {
      for (const preset of SHIPPED_LIGHTS) {
         expect(parseFieldList(entriesOf(preset.fields), LIGHT_FIELDS, {
            animationTypes: ANIMATIONS,
            label: preset.name,
         }), preset.name).toEqual(preset.fields);
      }
      for (const preset of SHIPPED_MOODS) {
         expect(parseFieldList(entriesOf(preset.fields), MOOD_FIELDS, {
            animationTypes: ANIMATIONS,
            label: preset.name,
         }), preset.name).toEqual(preset.fields);
      }
   });

   it('shippedPresets returns a copy the caller may change', () => {
      /** @type {object} A copy changed by the caller. */
      const copy = shippedPresets();
      expect(copy).toEqual({
         light: EXPECTED_LIGHTS,
         mood: EXPECTED_MOODS,
      });
      copy.light[0].fields.bright = 99;
      copy.mood.pop();
      expect(shippedPresets()).toEqual({
         light: EXPECTED_LIGHTS,
         mood: EXPECTED_MOODS,
      });
   });

   it('isShipped knows the shipped names per kind', () => {
      expect(isShipped('light', 'daylight')).toBe(true);
      expect(isShipped('mood', 'sunny')).toBe(true);
      expect(isShipped('mood', 'torch')).toBe(false);
      expect(isShipped('light', 'blue glow')).toBe(false);
   });

   it('newPresetFields gives a light the generic fields and a mood the defaults', () => {
      /** @type {object} The fields of a new light preset, changed by the caller. */
      const lightFields = newPresetFields('light');
      expect(lightFields).toEqual(EXPECTED_LIGHTS[7].fields);
      expect(newPresetFields('mood')).toEqual(EXPECTED_MOOD_DEFAULTS);
      lightFields.bright = 99;
      expect(newPresetFields('light')).toEqual(EXPECTED_LIGHTS[7].fields);
   });
});
