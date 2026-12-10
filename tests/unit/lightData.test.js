import { describe, it, expect } from 'vitest';
import {
   FOUNDRY_LIGHT_DEFAULTS,
   configPatches,
   currentValues,
   lightValues,
   toConfig,
} from '~/lights/lightData.js';
import { shippedPresets } from '~/presets/shipped.js';

/**
 * Find a shipped light preset by name.
 * @param {string} name - The preset name.
 * @returns {{ name: string, fields: object }} The preset.
 * @throws {Error} When no shipped light preset has the name.
 */
function shippedLight(name) {
   /** @type {{ name: string, fields: object } | undefined} The preset found. */
   const preset = shippedPresets().light.find((entry) => entry.name === name);
   if (!preset) {
      throw new Error(`no shipped light preset "${name}"`);
   }
   return preset;
}

/**
 * Run a function that is expected to throw and return what it threw.
 * @param {() => unknown} fn - The function to run.
 * @returns {Error & { code?: string }} The thrown error.
 * @throws {Error} When the function returns without throwing.
 */
function thrown(fn) {
   try {
      fn();
   } catch (error) {
      return error;
   }
   throw new Error('expected a throw');
}

describe('lightData', () => {
   it("FOUNDRY_LIGHT_DEFAULTS are Foundry's LightData initial values", () => {
      expect(FOUNDRY_LIGHT_DEFAULTS).toEqual({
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
   });

   it('lightValues layers defaults, the preset and the overrides, and drops rotation', () => {
      /** @type {object} The merged values. */
      const values = lightValues(shippedLight('generic'), {
         dim: 10,
         rotation: 90,
      }, 'lights[0]');
      expect(values).toEqual({
         bright: 4,
         dim: 10,
         color: null,
         alpha: 0.5,
         angle: 360,
         'animation.type': null,
         'animation.speed': 5,
         'animation.intensity': 5,
         'darkness.min': 0,
         'darkness.max': 1,
      });
      expect('rotation' in values).toBe(false);
   });

   it('lightValues checks the darkness range', () => {
      /** @type {Error & { code?: string }} The refusal. */
      const error = thrown(() => lightValues(undefined, {
         'darkness.min': 0.8,
         'darkness.max': 0.2,
      }, 'lights[3]'));
      expect(error.code).toBe('FIELD_INVALID');
      expect(error.message).toContain('lights[3]');
   });

   it('toConfig scales radii by grid distance and rounds to 2 decimals', () => {
      /** @type {object} A config from odd radii on a 5-unit grid. */
      const config = toConfig({
         ...FOUNDRY_LIGHT_DEFAULTS,
         bright: 1.234,
         dim: 2.5,
      }, 5);
      expect(config.bright).toBe(6.17);
      expect(config.dim).toBe(12.5);
      expect(toConfig(shippedLight('torch').fields, 1.5)).toEqual({
         bright: 6,
         dim: 12,
         color: '#ff9329',
         alpha: 0.4,
         angle: 360,
         animation: {
            type: 'torch',
            speed: 5,
            intensity: 5,
         },
         darkness: {
            min: 0,
            max: 1,
         },
      });
   });

   it('configPatches gives one set patch per light field present, in table order', () => {
      expect(configPatches({
         color: null,
         dim: 2,
      }, 5)).toEqual([
         {
            path: 'config.dim',
            value: 10,
            op: 'set',
         },
         {
            path: 'config.color',
            value: null,
            op: 'set',
         },
      ]);
   });

   it('currentValues reads a placed config back in grid spaces', () => {
      expect(currentValues({
         bright: 20,
         dim: 40,
         color: '#ff9329',
         alpha: 0.4,
         angle: 360,
         animation: {
            type: 'torch',
            speed: 5,
            intensity: 5,
            reverse: false,
         },
         darkness: {
            min: 0,
            max: 1,
         },
      }, 5)).toEqual({
         bright: 4,
         dim: 8,
         color: '#ff9329',
         alpha: 0.4,
         angle: 360,
         'animation.type': 'torch',
         'animation.speed': 5,
         'animation.intensity': 5,
         'darkness.min': 0,
         'darkness.max': 1,
      });
   });
});
