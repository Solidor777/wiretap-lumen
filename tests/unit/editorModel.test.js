import { describe, it, expect } from 'vitest';
import {
   addPreset,
   duplicatePreset,
   renamePreset,
   deletePreset,
   resetPreset,
   updatePresetFields,
} from '~/presets/editorModel.js';
import { shippedPresets, SHIPPED_LIGHTS, MOOD_DEFAULTS } from '~/presets/shipped.js';

/**
 * Run a function and return the code of what it throws.
 * @param {Function} fn - The function to run.
 * @returns {string|undefined} The code of the thrown value, or undefined when nothing is thrown.
 */
function codeOf(fn) {
   try {
      fn();
   } catch (error) {
      return error.code;
   }
   return undefined;
}

/**
 * Build the shipped presets plus one GM-added light preset named `blue glow` with the generic fields.
 * @returns {object} The presets.
 */
function withAdded() {
   /** @type {object} The shipped presets, extended below. */
   const presets = shippedPresets();
   presets.light.push({
      name: 'blue glow',
      fields: { ...presets.light[7].fields },
   });
   return presets;
}

describe('editor model', () => {
   it('addPreset adds a light preset with the generic fields at the end', () => {
      /** @type {object} The presets with a new light preset. */
      const lights = addPreset(shippedPresets(), 'light', 'blue glow');
      expect(lights.light).toHaveLength(10);
      expect(lights.light[9]).toEqual({
         name: 'blue glow',
         fields: SHIPPED_LIGHTS[7].fields,
      });
      /** @type {object} The presets with a new mood. */
      const moods = addPreset(shippedPresets(), 'mood', 'storm');
      expect(moods.mood).toHaveLength(6);
      expect(moods.mood[5]).toEqual({
         name: 'storm',
         fields: MOOD_DEFAULTS,
      });
   });

   it('addPreset refuses a taken name with PRESET_NAME_TAKEN', () => {
      expect(codeOf(() => addPreset(shippedPresets(), 'light', 'torch'))).toBe('PRESET_NAME_TAKEN');
   });

   it('duplicatePreset copies the fields under the new name', () => {
      /** @type {object} The presets with a copy of torch. */
      const result = duplicatePreset(shippedPresets(), 'light', 'torch', 'torch-2');
      expect(result.light).toHaveLength(10);
      expect(result.light[0]).toEqual(SHIPPED_LIGHTS[0]);
      expect(result.light[9]).toEqual({
         name: 'torch-2',
         fields: SHIPPED_LIGHTS[0].fields,
      });
      expect(codeOf(() => duplicatePreset(shippedPresets(), 'light', 'torch', 'candle'))).toBe('PRESET_NAME_TAKEN');
   });

   it('renamePreset renames a GM-added preset and refuses a shipped one with PRESET_SHIPPED', () => {
      /** @type {object} The presets with the GM-added preset renamed. */
      const result = renamePreset(withAdded(), 'light', 'blue glow', 'red glow');
      expect(result.light.map((preset) => preset.name)).toEqual([
         ...SHIPPED_LIGHTS.map((preset) => preset.name),
         'red glow',
      ]);
      expect(result.light[9].fields).toEqual(SHIPPED_LIGHTS[7].fields);
      expect(codeOf(() => renamePreset(withAdded(), 'light', 'torch', 'torch-2'))).toBe('PRESET_SHIPPED');
   });

   it('deletePreset deletes a GM-added preset and refuses a shipped one with PRESET_SHIPPED', () => {
      expect(deletePreset(withAdded(), 'light', 'blue glow')).toEqual(shippedPresets());
      expect(codeOf(() => deletePreset(withAdded(), 'light', 'torch'))).toBe('PRESET_SHIPPED');
      expect(codeOf(() => deletePreset(withAdded(), 'light', 'daylight'))).toBe('PRESET_SHIPPED');
      expect(codeOf(() => deletePreset(withAdded(), 'mood', 'dusk'))).toBe('PRESET_SHIPPED');
   });

   it('resetPreset restores a shipped preset and refuses a GM-added one with PRESET_NOT_SHIPPED', () => {
      /** @type {object} The presets with a changed torch. */
      const changed = withAdded();
      changed.light[0].fields.bright = 9;
      changed.light[0].fields.color = null;
      /** @type {object} The presets after the reset. */
      const result = resetPreset(changed, 'light', 'torch');
      expect(result.light[0]).toEqual(SHIPPED_LIGHTS[0]);
      expect(result.light).toHaveLength(10);
      expect(codeOf(() => resetPreset(withAdded(), 'light', 'blue glow'))).toBe('PRESET_NOT_SHIPPED');
   });

   it('updatePresetFields merges values, refuses foreign keys and a broken darkness range', () => {
      /** @type {object} The presets with torch's bright radius and colour changed. */
      const result = updatePresetFields(shippedPresets(), 'light', 'torch', {
         bright: 6,
         color: null,
      });
      expect(result.light[0]).toEqual({
         name: 'torch',
         fields: {
            ...SHIPPED_LIGHTS[0].fields,
            bright: 6,
            color: null,
         },
      });
      expect(codeOf(() => updatePresetFields(shippedPresets(), 'light', 'torch', { rotation: 90 })))
         .toBe('FIELD_INVALID');
      expect(codeOf(() => updatePresetFields(shippedPresets(), 'light', 'torch', { darknessLevel: 1 })))
         .toBe('FIELD_INVALID');
      expect(codeOf(() => updatePresetFields(shippedPresets(), 'light', 'daylight', { 'darkness.min': 0.6 })))
         .toBe('FIELD_INVALID');
   });

   it('a missing name is PRESET_NOT_FOUND', () => {
      expect(codeOf(() => duplicatePreset(shippedPresets(), 'light', 'nope', 'nope-2'))).toBe('PRESET_NOT_FOUND');
      expect(codeOf(() => renamePreset(shippedPresets(), 'light', 'nope', 'nope-2'))).toBe('PRESET_NOT_FOUND');
      expect(codeOf(() => deletePreset(shippedPresets(), 'light', 'nope'))).toBe('PRESET_NOT_FOUND');
      expect(codeOf(() => resetPreset(shippedPresets(), 'mood', 'nope'))).toBe('PRESET_NOT_FOUND');
      expect(codeOf(() => updatePresetFields(shippedPresets(), 'light', 'nope', { bright: 1 })))
         .toBe('PRESET_NOT_FOUND');
   });

   it('leaves its input untouched', () => {
      /**
       * One successful call of every function on the presets it is given.
       * @type {Array<Function>}
       */
      const calls = [
         (presets) => addPreset(presets, 'light', 'green glow'),
         (presets) => duplicatePreset(presets, 'light', 'torch', 'torch-2'),
         (presets) => renamePreset(presets, 'light', 'blue glow', 'red glow'),
         (presets) => deletePreset(presets, 'light', 'blue glow'),
         (presets) => resetPreset(presets, 'light', 'torch'),
         (presets) => updatePresetFields(presets, 'light', 'blue glow', { bright: 2 }),
      ];
      for (const call of calls) {
         /** @type {object} The input, with a changed torch so the reset has work to do. */
         const input = withAdded();
         input.light[0].fields.bright = 9;
         /** @type {object} A deep copy of the input taken before the call. */
         const before = structuredClone(input);
         call(input);
         expect(input).toEqual(before);
      }
   });
});
