import { describe, it, expect, vi, afterEach } from 'vitest';
import { readPresets, findPreset, writePresets, checkPresetName, queuePresetChange } from '~/presets/store.js';
import { shippedPresets } from '~/presets/shipped.js';

/**
 * Build a settings fake that stores one presets value.
 * @param {object} stored - The stored presets value.
 * @returns {{ get: Function, set: Function }} The fake with recording get and set.
 */
function makeSettings(stored) {
   return {
      get: vi.fn(() => stored),
      set: vi.fn(async () => {}),
   };
}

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

describe('preset store', () => {
   it('readPresets returns a deep copy of the stored presets', () => {
      /** @type {object} The stored presets. */
      const stored = shippedPresets();
      /** @type {{ get: Function, set: Function }} The settings fake holding them. */
      const settings = makeSettings(stored);
      /** @type {object} The presets read, changed by the caller. */
      const read = readPresets(settings);
      expect(read).toEqual(stored);
      expect(settings.get).toHaveBeenCalledWith('wiretap-lumen', 'presets');
      read.light[0].fields.bright = 99;
      read.mood.pop();
      expect(stored).toEqual(shippedPresets());
   });

   it('findPreset finds by kind and exact name', () => {
      /** @type {object} The shipped presets. */
      const presets = shippedPresets();
      expect(findPreset(presets, 'light', 'torch')).toEqual(presets.light[0]);
      expect(findPreset(presets, 'mood', 'torch')).toBeUndefined();
      expect(findPreset(presets, 'light', 'Torch')).toBeUndefined();
   });

   it('writePresets stores the whole value under wiretap-lumen.presets', async () => {
      /** @type {object} The presets to store. */
      const value = shippedPresets();
      /** @type {{ get: Function, set: Function }} The settings fake. */
      const settings = makeSettings(undefined);
      await writePresets(value, settings);
      expect(settings.set).toHaveBeenCalledWith('wiretap-lumen', 'presets', value);
   });

   it.each([
      'blue glow',
      'a',
      'x'.repeat(40),
      'lamp-2',
   ])('checkPresetName accepts %s', (name) => {
      expect(checkPresetName(name)).toBe(name);
   });

   it.each([
      '',
      ' a',
      'a ',
      'A',
      'none',
      'x'.repeat(41),
      'a_b',
      42,
      undefined,
   ])('checkPresetName refuses %s with PRESET_NAME_INVALID', (name) => {
      /** @type {any} The refusal of the name. */
      const error = thrown(() => checkPresetName(name));
      expect(error?.code).toBe('PRESET_NAME_INVALID');
      expect(error.message.startsWith('PRESET_NAME_INVALID: ')).toBe(true);
   });
});

describe('queuePresetChange', () => {
   afterEach(() => {
      vi.useRealTimers();
   });

   it('fails a change still running after 10 seconds with PRESET_SAVE_TIMEOUT and runs the next change', async () => {
      vi.useFakeTimers();
      /** @type {Promise<never>} A change whose settings write never settles. */
      const hung = queuePresetChange(() => new Promise(() => {}));
      /** @type {Error & { code?: string } | undefined} The failure of the hung change, once it fails. */
      let failure;
      hung.catch((error) => {
         failure = error;
      });
      /** @type {Function} The next change, recording that it ran. */
      const next = vi.fn(async () => 'stored');
      /** @type {Promise<string>} The next change, queued behind the hung one. */
      const queued = queuePresetChange(next);
      await vi.advanceTimersByTimeAsync(9999);
      expect(failure).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(failure?.code).toBe('PRESET_SAVE_TIMEOUT');
      expect(failure.message.startsWith('PRESET_SAVE_TIMEOUT: ')).toBe(true);
      expect(await queued).toBe('stored');
      expect(next).toHaveBeenCalledTimes(1);
   });

   it('passes on what a change that ends in time resolves to', async () => {
      vi.useFakeTimers();
      expect(await queuePresetChange(async () => 'done')).toBe('done');
      expect(vi.getTimerCount()).toBe(0);
   });
});
