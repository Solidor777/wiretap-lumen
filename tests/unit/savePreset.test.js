import { describe, it, expect, vi } from 'vitest';
import { MOOD_DEFAULTS, shippedPresets } from '~/presets/shipped.js';
import { savePresetHandler } from '~/tools/savePreset.js';

/**
 * @typedef {object} Harness
 * @property {string[]} calls - The order of the ask, stop and write calls.
 * @property {object} ctx - The handler context: core.approveChange and core.stopIfCancelled log their calls.
 * @property {object} deps - The handler dependencies: readPresets, writePresets (logs its call) and animationTypes.
 */

/**
 * Build the fakes of one call: every read returns a copy of the stored presets, or of the next entry of `reads`.
 * @param {object[]} [reads] - Stored values the reads return in turn; the shipped presets when empty.
 * @returns {Harness} The calls log, the context and the dependencies.
 */
function makeHarness(reads = []) {
   /** @type {string[]} The order of the ask, stop and write calls. */
   const calls = [];
   /** @type {object} The stored value a read returns once `reads` is used up. */
   const stored = shippedPresets();
   /** @type {number} How many reads have run. */
   let readCount = 0;
   return {
      calls,
      ctx: {
         core: {
            approveChange: vi.fn(async () => {
               calls.push('ask');
            }),
            stopIfCancelled: vi.fn(() => {
               calls.push('stop');
            }),
         },
      },
      deps: {
         readPresets: vi.fn(() => {
            /** @type {object} The value this read returns. */
            const value = reads[readCount] ?? stored;
            readCount += 1;
            return structuredClone(value);
         }),
         writePresets: vi.fn(async () => {
            calls.push('write');
         }),
         animationTypes: () => [
            'torch',
            'flame',
            'pulse',
         ],
      },
   };
}

/**
 * Find a shipped preset's fields by kind and name.
 * @param {'light'|'mood'} kind - The preset kind.
 * @param {string} name - The preset name.
 * @returns {Record<string, number|boolean|string|null>} The preset's fields.
 * @throws {Error} When no shipped preset of the kind has the name.
 */
function shippedFields(kind, name) {
   /** @type {{ name: string, fields: object } | undefined} The preset found. */
   const preset = shippedPresets()[kind].find((entry) => entry.name === name);
   if (!preset) {
      throw new Error(`no shipped ${kind} preset "${name}"`);
   }
   return preset.fields;
}

/**
 * Build a copy of the shipped presets with the torch's dim radius set.
 * @param {number} dim - The torch's dim radius in grid spaces.
 * @returns {object} A copy of the shipped presets whose torch has the given dim radius.
 */
function torchWithDim(dim) {
   /** @type {object} A copy of the shipped presets to change. */
   const presets = shippedPresets();
   presets.light[0].fields.dim = dim;
   return presets;
}

describe('save_preset', () => {
   it('a new light preset asks under World changes with its name and fields, then saves', async () => {
      /** @type {Harness} The fakes. */
      const { calls, ctx, deps } = makeHarness();
      /** @type {object} The tool result. */
      const result = await savePresetHandler({
         kind: 'light',
         name: 'blue glow',
         fields: [
            'bright=2',
            'dim=4',
            'color=#3366ff',
         ],
         reason: 'MOCK_REASON',
      }, ctx, deps);
      expect(ctx.core.approveChange).toHaveBeenCalledTimes(1);
      expect(ctx.core.approveChange).toHaveBeenCalledWith({
         area: 'world',
         action: 'change',
         items: [
            {
               label: 'blue glow',
               type: 'Light preset',
            },
         ],
         reason: 'MOCK_REASON',
         detail: 'New preset: bright=2, dim=4, color=#3366ff',
      });
      expect(calls).toEqual([
         'ask',
         'stop',
         'write',
      ]);
      /** @type {object} The presets written. */
      const written = deps.writePresets.mock.calls[0][0];
      expect(written).toEqual({
         light: [
            ...shippedPresets().light,
            {
               name: 'blue glow',
               fields: {
                  ...shippedFields('light', 'generic'),
                  bright: 2,
                  dim: 4,
                  color: '#3366ff',
               },
            },
         ],
         mood: shippedPresets().mood,
      });
      expect(result).toEqual({
         kind: 'light',
         name: 'blue glow',
         created: true,
         changed: [
            'bright',
            'dim',
            'color',
         ],
      });
   });

   it('changing a shipped preset lists only the changed fields', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      /** @type {object} The tool result. */
      const result = await savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: [
            'dim=9',
            'bright=4',
         ],
      }, ctx, deps);
      expect(ctx.core.approveChange.mock.calls[0][0].detail).toBe('Changes: dim=9');
      expect(result).toEqual({
         kind: 'light',
         name: 'torch',
         created: false,
         changed: ['dim'],
      });
      /** @type {{ light: object[], mood: object[] }} The presets written. */
      const written = deps.writePresets.mock.calls[0][0];
      expect(written.light).toHaveLength(shippedPresets().light.length);
      expect(written.light[0]).toEqual({
         name: 'torch',
         fields: {
            ...shippedFields('light', 'torch'),
            dim: 9,
         },
      });
      expect(written.light.slice(1)).toEqual(shippedPresets().light.slice(1));
   });

   it('a mood preset is asked as a Mood preset', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      await savePresetHandler({
         kind: 'mood',
         name: 'storm',
         fields: ['darknessLevel=0.6'],
      }, ctx, deps);
      expect(ctx.core.approveChange.mock.calls[0][0].items).toEqual([
         {
            label: 'storm',
            type: 'Mood preset',
         },
      ]);
      /** @type {{ light: object[], mood: object[] }} The presets written. */
      const written = deps.writePresets.mock.calls[0][0];
      expect(written.mood.at(-1)).toEqual({
         name: 'storm',
         fields: {
            ...MOOD_DEFAULTS,
            darknessLevel: 0.6,
         },
      });
   });

   it('null values show as none in the detail', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      await savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['color=none'],
      }, ctx, deps);
      expect(ctx.core.approveChange.mock.calls[0][0].detail).toBe('Changes: color=none');
      expect(deps.writePresets.mock.calls[0][0].light[0].fields.color).toBeNull();
   });

   it('a save that changes nothing asks nothing and writes nothing', async () => {
      /** @type {Harness} The fakes. */
      const { calls, ctx, deps } = makeHarness();
      /** @type {object} The tool result. */
      const result = await savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['bright=4'],
      }, ctx, deps);
      expect(result).toEqual({
         kind: 'light',
         name: 'torch',
         created: false,
         changed: [],
      });
      expect(calls).toEqual([]);
   });

   it('a denied save writes nothing', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      /** @type {Error & { code: string }} The denial Wiretap throws. */
      const denial = Object.assign(new Error('APPROVAL_DENIED: denied'), { code: 'APPROVAL_DENIED' });
      ctx.core.approveChange.mockRejectedValueOnce(denial);
      await expect(savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['dim=9'],
      }, ctx, deps)).rejects.toBe(denial);
      expect(deps.writePresets).not.toHaveBeenCalled();
   });

   it('a preset changed while the GM was asked is PRESET_STALE and writes nothing', async () => {
      /** @type {Harness} The fakes. */
      const { calls, ctx, deps } = makeHarness([
         shippedPresets(),
         torchWithDim(7),
      ]);
      await expect(savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['dim=9'],
      }, ctx, deps)).rejects.toMatchObject({ code: 'PRESET_STALE' });
      expect(calls).toEqual(['ask']);
      expect(deps.writePresets).not.toHaveBeenCalled();
   });

   it('a preset added under the same name while the GM was asked is PRESET_STALE', async () => {
      /** @type {object} The presets after the GM added "blue glow" in the editor. */
      const added = shippedPresets();
      added.light.push({
         name: 'blue glow',
         fields: shippedFields('light', 'generic'),
      });
      /** @type {Harness} The fakes. */
      const { calls, ctx, deps } = makeHarness([
         shippedPresets(),
         added,
      ]);
      await expect(savePresetHandler({
         kind: 'light',
         name: 'blue glow',
         fields: ['bright=2'],
      }, ctx, deps)).rejects.toMatchObject({ code: 'PRESET_STALE' });
      expect(calls).toEqual(['ask']);
      expect(deps.writePresets).not.toHaveBeenCalled();
   });

   it('a save while the GM changed a different preset keeps the GM\'s change', async () => {
      /** @type {object} The presets after the GM changed the candle's dim radius in the editor. */
      const candleChanged = shippedPresets();
      candleChanged.light[1].fields.dim = 3;
      /** @type {Harness} The fakes. */
      const { calls, ctx, deps } = makeHarness([
         shippedPresets(),
         candleChanged,
      ]);
      /** @type {object} The tool result. */
      const result = await savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['dim=9'],
      }, ctx, deps);
      expect(result).toEqual({
         kind: 'light',
         name: 'torch',
         created: false,
         changed: ['dim'],
      });
      expect(calls).toEqual([
         'ask',
         'stop',
         'write',
      ]);
      /** @type {object} The presets the save should write: the GM's candle change and the agent's torch change. */
      const expected = structuredClone(candleChanged);
      expected.light[0].fields.dim = 9;
      expect(deps.writePresets.mock.calls[0][0]).toEqual(expected);
   });

   it('a cancelled call writes nothing', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      /** @type {Error & { code: string }} The error a cancelled call throws. */
      const cancelled = Object.assign(new Error('APPROVAL_DENIED: cancelled'), { code: 'APPROVAL_DENIED' });
      ctx.core.stopIfCancelled.mockImplementationOnce(() => {
         throw cancelled;
      });
      await expect(savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['dim=9'],
      }, ctx, deps)).rejects.toBe(cancelled);
      expect(deps.writePresets).not.toHaveBeenCalled();
   });

   it('refuses a bad name or a bad field before asking', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      await expect(savePresetHandler({
         kind: 'light',
         name: 'None!',
         fields: ['dim=9'],
      }, ctx, deps)).rejects.toMatchObject({ code: 'PRESET_NAME_INVALID' });
      await expect(savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: ['alpha=3'],
      }, ctx, deps)).rejects.toMatchObject({ code: 'FIELD_INVALID' });
      expect(ctx.core.approveChange).not.toHaveBeenCalled();
      expect(deps.writePresets).not.toHaveBeenCalled();
   });

   it('refuses a broken darkness range before asking', async () => {
      /** @type {Harness} The fakes. */
      const { ctx, deps } = makeHarness();
      await expect(savePresetHandler({
         kind: 'light',
         name: 'torch',
         fields: [
            'darkness.min=0.9',
            'darkness.max=0.1',
         ],
      }, ctx, deps)).rejects.toMatchObject({ code: 'FIELD_INVALID' });
      expect(ctx.core.approveChange).not.toHaveBeenCalled();
      expect(deps.writePresets).not.toHaveBeenCalled();
   });
});

describe('save_preset saves that overlap', () => {
   it('two saves of different presets started together both stay stored', async () => {
      /** @type {object} The stored presets; a write replaces them once it resolves. */
      let stored = shippedPresets();
      /** @type {object} The handler context; every question is answered at once. */
      const ctx = {
         core: {
            approveChange: vi.fn(async () => {}),
            stopIfCancelled: vi.fn(),
         },
      };
      /** @type {object} Fakes whose write stores the value only after a timer turn, as a server answer would. */
      const deps = {
         readPresets: () => structuredClone(stored),
         writePresets: async (presets) => {
            await new Promise((resolve) => {
               setTimeout(resolve, 0);
            });
            stored = structuredClone(presets);
         },
         animationTypes: () => ['torch'],
      };
      /** @type {object[]} The two tool results. */
      const results = await Promise.all([
         savePresetHandler({
            kind: 'light',
            name: 'torch',
            fields: ['dim=9'],
         }, ctx, deps),
         savePresetHandler({
            kind: 'light',
            name: 'candle',
            fields: ['dim=5'],
         }, ctx, deps),
      ]);
      expect(results.map((result) => result.changed)).toEqual([
         ['dim'],
         ['dim'],
      ]);
      expect(stored.light.find((preset) => preset.name === 'torch').fields.dim).toBe(9);
      expect(stored.light.find((preset) => preset.name === 'candle').fields.dim).toBe(5);
   });
});
