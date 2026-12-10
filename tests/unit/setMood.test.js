import { describe, it, expect, vi } from 'vitest';
import { MOOD_FIELDS } from '~/presets/fields.js';
import { shippedPresets } from '~/presets/shipped.js';
import { setMoodHandler } from '~/tools/setMood.js';

/** @type {{ id: string, uuid: string }} The scene every call resolves to. */
const SCENE = {
   id: 'S1',
   uuid: 'Scene.S1',
};

/**
 * Find a shipped mood preset's fields by name.
 * @param {string} name - A shipped mood such as 'cave'.
 * @returns {Record<string, number|boolean|string|null>} A copy of every mood field value the mood holds.
 * @throws {Error} When no shipped mood has the name.
 */
function moodFields(name) {
   /** @type {{ name: string, fields: object } | undefined} The mood found. */
   const mood = shippedPresets().mood.find((entry) => entry.name === name);
   if (!mood) {
      throw new Error(`no shipped mood "${name}"`);
   }
   return mood.fields;
}

/**
 * Build the patches a full mood write sends: one per MOOD_FIELDS key, in table order.
 * @param {Record<string, number|boolean|string|null>} values - The value of every mood field.
 * @returns {{ path: string, value: unknown, op: string }[]} One 'set' patch under environment per key.
 */
function moodPatches(values) {
   return MOOD_FIELDS.map((spec) => ({
      path: 'environment.' + spec.key,
      value: values[spec.key],
      op: 'set',
   }));
}

/**
 * Build a fake handler context whose update answers one row per document, listing every patched path as changed.
 * @param {(params: object) => Promise<object[]>} [update] - Replaces the update call.
 * @returns {{ core: { updateDocuments: import('vitest').Mock } }} The context.
 */
function makeCtx(update) {
   return {
      core: {
         updateDocuments: vi.fn(update ?? (async ({ updates }) => updates.map((entry) => ({
            uuid: entry.uuid,
            changed: entry.patches.map((patch) => patch.path),
         })))),
      },
   };
}

/**
 * Build the handler's dependencies over the shipped presets.
 * @returns {{ resolveScene: import('vitest').Mock, readPresets: () => object }} The dependencies.
 */
function makeDeps() {
   return {
      resolveScene: vi.fn(() => SCENE),
      readPresets: () => shippedPresets(),
   };
}

/**
 * Read the patches of the one update a call sent.
 * @param {{ core: { updateDocuments: import('vitest').Mock } }} ctx - The context the call used.
 * @returns {{ path: string, value: unknown, op: string }[]} The patches of the scene's update.
 */
function sentPatches(ctx) {
   expect(ctx.core.updateDocuments).toHaveBeenCalledTimes(1);
   /** @type {{ updates: { uuid: string, patches: object[] }[] }} The update parameters. */
   const params = ctx.core.updateDocuments.mock.calls[0][0];
   expect(params.updates).toHaveLength(1);
   expect(params.updates[0].uuid).toBe(SCENE.uuid);
   return params.updates[0].patches;
}

describe('set_mood', () => {
   it('applies a mood: every mood field under environment in one update', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      /** @type {ReturnType<typeof makeDeps>} The dependencies. */
      const deps = makeDeps();
      /** @type {object} The tool result. */
      const result = await setMoodHandler({
         scene: 'S1',
         mood: 'cave',
      }, ctx, deps);
      expect(deps.resolveScene).toHaveBeenCalledWith('S1');
      /** @type {{ path: string, value: unknown, op: string }[]} The patches sent. */
      const patches = sentPatches(ctx);
      expect(patches).toHaveLength(21);
      expect(patches).toEqual(moodPatches(moodFields('cave')));
      expect(patches).toContainEqual({
         path: 'environment.darknessLevel',
         value: 0.9,
         op: 'set',
      });
      expect(patches).toContainEqual({
         path: 'environment.dark.hue',
         value: 0.0833,
         op: 'set',
      });
      expect(result).toEqual({
         scene: 'S1',
         changed: patches.map((patch) => patch.path),
      });
   });

   it('fields override the mood', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      await setMoodHandler({
         mood: 'cave',
         fields: ['darknessLevel=0.7'],
      }, ctx, makeDeps());
      expect(sentPatches(ctx)).toEqual(moodPatches({
         ...moodFields('cave'),
         darknessLevel: 0.7,
      }));
   });

   it("globalLight overrides the mood's", async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      await setMoodHandler({
         mood: 'sunny',
         globalLight: false,
      }, ctx, makeDeps());
      expect(moodFields('sunny')['globalLight.enabled']).toBe(true);
      expect(sentPatches(ctx)).toEqual(moodPatches({
         ...moodFields('sunny'),
         'globalLight.enabled': false,
      }));
   });

   it('single values without a mood write only those keys', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      /** @type {object} The tool result. */
      const result = await setMoodHandler({ fields: ['darknessLevel=0.3'] }, ctx, makeDeps());
      expect(sentPatches(ctx)).toEqual([
         {
            path: 'environment.darknessLevel',
            value: 0.3,
            op: 'set',
         },
      ]);
      expect(result).toEqual({
         scene: 'S1',
         changed: ['environment.darknessLevel'],
      });
   });

   it('globalLight alone switches the global light', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      await setMoodHandler({ globalLight: true }, ctx, makeDeps());
      expect(sentPatches(ctx)).toEqual([
         {
            path: 'environment.globalLight.enabled',
            value: true,
            op: 'set',
         },
      ]);
   });

   it('refuses an unknown mood with PRESET_NOT_FOUND and a call with nothing to set with NOTHING_TO_SET', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      await expect(setMoodHandler({ mood: 'storm' }, ctx, makeDeps()))
         .rejects.toMatchObject({ code: 'PRESET_NOT_FOUND' });
      await expect(setMoodHandler({}, ctx, makeDeps()))
         .rejects.toMatchObject({ code: 'NOTHING_TO_SET' });
      await expect(setMoodHandler({ fields: [] }, ctx, makeDeps()))
         .rejects.toMatchObject({ code: 'NOTHING_TO_SET' });
      expect(ctx.core.updateDocuments).not.toHaveBeenCalled();
   });

   it('refuses a bad mood field with FIELD_INVALID and writes nothing', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      await expect(setMoodHandler({ fields: ['darknessLevel=2'] }, ctx, makeDeps()))
         .rejects.toMatchObject({ code: 'FIELD_INVALID' });
      await expect(setMoodHandler({ fields: ['bright=2'] }, ctx, makeDeps()))
         .rejects.toMatchObject({ code: 'FIELD_INVALID' });
      await expect(setMoodHandler({
         mood: 'night',
         fields: [
            'globalLight.darkness.min=0.9',
            'globalLight.darkness.max=0.1',
         ],
      }, ctx, makeDeps())).rejects.toMatchObject({ code: 'FIELD_INVALID' });
      expect(ctx.core.updateDocuments).not.toHaveBeenCalled();
   });

   it('passes the reason to the update and an approval denial through', async () => {
      /** @type {ReturnType<typeof makeCtx>} The context. */
      const ctx = makeCtx();
      await setMoodHandler({
         globalLight: true,
         reason: 'MOCK_REASON',
      }, ctx, makeDeps());
      expect(ctx.core.updateDocuments.mock.calls[0][0].reason).toBe('MOCK_REASON');

      /** @type {Error & { code: string }} The denial Wiretap throws. */
      const denial = Object.assign(new Error('APPROVAL_DENIED: the GM denied the change'), { code: 'APPROVAL_DENIED' });
      /** @type {ReturnType<typeof makeCtx>} A context whose update is denied. */
      const deniedCtx = makeCtx(async () => {
         throw denial;
      });
      await expect(setMoodHandler({ mood: 'dusk' }, deniedCtx, makeDeps())).rejects.toBe(denial);
   });
});
