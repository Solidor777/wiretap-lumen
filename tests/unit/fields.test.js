import { describe, it, expect } from 'vitest';
import {
   LIGHT_FIELDS,
   PLACE_FIELDS,
   MOOD_FIELDS,
   parseFieldList,
   checkRanges,
} from '~/presets/fields.js';

/** @type {string[]} The animation types a test passes where Foundry's light animation keys are read. */
const ANIMATIONS = [
   'torch',
   'flame',
   'pulse',
];

/** @type {string[]} The light field keys in table order. */
const LIGHT_KEYS = [
   'bright',
   'dim',
   'color',
   'alpha',
   'angle',
   'animation.type',
   'animation.speed',
   'animation.intensity',
   'darkness.min',
   'darkness.max',
];

/** @type {string[]} The mood field keys in table order. */
const MOOD_KEYS = [
   'darknessLevel',
   'globalLight.enabled',
   'globalLight.alpha',
   'globalLight.bright',
   'globalLight.color',
   'globalLight.luminosity',
   'globalLight.saturation',
   'globalLight.contrast',
   'globalLight.shadows',
   'globalLight.darkness.min',
   'globalLight.darkness.max',
   'base.hue',
   'base.intensity',
   'base.luminosity',
   'base.saturation',
   'base.shadows',
   'dark.hue',
   'dark.intensity',
   'dark.luminosity',
   'dark.saturation',
   'dark.shadows',
];

/**
 * Run a function and return what it throws.
 * @param {Function} fn - The function to run.
 * @returns {any} The thrown value, or undefined when nothing is thrown.
 */
function thrown(fn) {
   try {
      fn();
   } catch (error) {
      return error;
   }
   return undefined;
}

/**
 * Read a list of light entries with the light table, the test animations and the label `lights[0]`.
 * @param {string[]|undefined} list - The `key=value` entries.
 * @returns {object} The values read.
 */
function readLight(list) {
   return parseFieldList(list, LIGHT_FIELDS, {
      animationTypes: ANIMATIONS,
      label: 'lights[0]',
   });
}

/**
 * Read a list of mood entries with the mood table and the label `fields`.
 * @param {string[]} list - The `key=value` entries.
 * @returns {object} The values read.
 */
function readMood(list) {
   return parseFieldList(list, MOOD_FIELDS, { label: 'fields' });
}

describe('field tables', () => {
   it('the tables hold exactly these keys in this order', () => {
      expect(LIGHT_FIELDS.map((spec) => spec.key)).toEqual(LIGHT_KEYS);
      expect(PLACE_FIELDS.map((spec) => spec.key)).toEqual([
         ...LIGHT_KEYS,
         'rotation',
      ]);
      expect(MOOD_FIELDS.map((spec) => spec.key)).toEqual(MOOD_KEYS);
   });
});

describe('parseFieldList', () => {
   it('reads every kind of light field', () => {
      expect(readLight([
         'bright=4',
         'dim=8',
         'color=#FF9329',
         'alpha=0.4',
         'angle=90',
         'animation.type=torch',
         'animation.speed=5',
         'animation.intensity=6',
         'darkness.min=0',
         'darkness.max=0.5',
      ])).toEqual({
         bright: 4,
         dim: 8,
         color: '#ff9329',
         alpha: 0.4,
         angle: 90,
         'animation.type': 'torch',
         'animation.speed': 5,
         'animation.intensity': 6,
         'darkness.min': 0,
         'darkness.max': 0.5,
      });
   });

   it("'none' clears the colour and the animation", () => {
      expect(readLight([
         'color=none',
         'animation.type=none',
      ])).toEqual({
         color: null,
         'animation.type': null,
      });
   });

   it('undefined and an empty list give no values', () => {
      expect(readLight(undefined)).toEqual({});
      expect(readLight([])).toEqual({});
   });

   it.each([
      'bright',
      'glow=1',
      'bright=-1',
      'bright=abc',
      'alpha=2',
      'angle=361',
      'animation.speed=2.5',
      'animation.intensity=0',
      'color=red',
      'animation.type=sparkle',
      'rotation=90',
   ])('refuses %s with FIELD_INVALID naming the entry', (entry) => {
      /** @type {any} The refusal of the one bad entry. */
      const error = thrown(() => readLight([entry]));
      expect(error?.code).toBe('FIELD_INVALID');
      expect(error.message.startsWith('FIELD_INVALID: lights[0]: ')).toBe(true);
      expect(error.message).toContain(entry);
   });

   it('refuses a key given twice', () => {
      /** @type {any} The refusal of the second entry for the same key. */
      const error = thrown(() => readLight([
         'dim=1',
         'dim=2',
      ]));
      expect(error?.code).toBe('FIELD_INVALID');
      expect(error.message.startsWith('FIELD_INVALID: lights[0]: ')).toBe(true);
   });

   it('reads rotation as a place field', () => {
      expect(parseFieldList(['rotation=90'], PLACE_FIELDS, {
         animationTypes: ANIMATIONS,
         label: 'lights[0]',
      })).toEqual({ rotation: 90 });
   });

   it('reads every mood field', () => {
      expect(readMood([
         'darknessLevel=0.9',
         'globalLight.enabled=true',
         'globalLight.bright=false',
         'globalLight.color=#ffeecc',
         'base.hue=0.5',
         'dark.luminosity=-0.5',
      ])).toEqual({
         darknessLevel: 0.9,
         'globalLight.enabled': true,
         'globalLight.bright': false,
         'globalLight.color': '#ffeecc',
         'base.hue': 0.5,
         'dark.luminosity': -0.5,
      });
   });

   it.each([
      'base.hue=1',
      'dark.luminosity=-1.5',
      'globalLight.enabled=yes',
      'darknessLevel=2',
   ])('refuses the mood entry %s', (entry) => {
      /** @type {any} The refusal of the one bad entry. */
      const error = thrown(() => readMood([entry]));
      expect(error?.code).toBe('FIELD_INVALID');
      expect(error.message.startsWith('FIELD_INVALID: fields: ')).toBe(true);
      expect(error.message).toContain(entry);
   });
});

describe('checkRanges', () => {
   it('checkRanges refuses darkness.min above darkness.max and accepts equal ends', () => {
      /** @type {any} The refusal of a light range whose bottom is above its top. */
      const light = thrown(() => checkRanges({
         'darkness.min': 0.6,
         'darkness.max': 0.5,
      }, 'torch'));
      expect(light?.code).toBe('FIELD_INVALID');
      expect(light.message).toBe('FIELD_INVALID: torch: darkness.min is above darkness.max');
      expect(() => checkRanges({
         'darkness.min': 0.5,
         'darkness.max': 0.5,
      }, 'torch')).not.toThrow();

      /** @type {any} The refusal of a global light range whose bottom is above its top. */
      const mood = thrown(() => checkRanges({
         'globalLight.darkness.min': 0.6,
         'globalLight.darkness.max': 0.5,
      }, 'mood'));
      expect(mood?.code).toBe('FIELD_INVALID');
      expect(mood.message).toBe('FIELD_INVALID: mood: globalLight.darkness.min is above globalLight.darkness.max');
      expect(() => checkRanges({
         'globalLight.darkness.min': 0.5,
         'globalLight.darkness.max': 0.5,
      }, 'mood')).not.toThrow();
   });
});
