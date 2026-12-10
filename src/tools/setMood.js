import { FIELDS_MAX, MOOD_KIND, RESULT_BUDGET_BYTES } from '~/constants.js';
import { LumenError } from '~/errors.js';
import { MOOD_FIELDS, checkRanges, parseFieldList } from '~/presets/fields.js';
import { findPreset, readPresets } from '~/presets/store.js';
import { resolveScene } from '~/scene/target.js';

/**
 * @typedef {object} SetMoodDeps
 * @property {typeof resolveScene} resolveScene - Resolves the scene by id, or the viewed scene.
 * @property {typeof readPresets} readPresets - Reads the stored presets.
 */

/** @type {{ definition: object, handler: Function }} The `set_mood` tool; its handler is set below. */
export const setMoodTool = {
   definition: {
      name: 'set_mood',
      version: '1.0.0',
      description: "Sets a scene's darkness and environment from a mood preset or single values, and switches the "
         + 'global light.',
      requires: 'api',
      mutates: true,
      result: { budgetBytes: RESULT_BUDGET_BYTES },
      inputSchema: {
         type: 'object',
         properties: {
            scene: { type: 'string' },
            mood: { type: 'string' },
            fields: {
               type: 'array',
               items: { type: 'string' },
               maxItems: FIELDS_MAX,
            },
            globalLight: { type: 'boolean' },
            reason: { type: 'string' },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Set a scene's environment in one update: the mood preset's fields, then the given fields over them, then the
 * global light switch. Without a mood only the given keys are written.
 * @param {{ scene?: string, mood?: string, fields?: string[], globalLight?: boolean, reason?: string }} args - The
 * tool arguments.
 * @param {{ core: { updateDocuments: Function } }} ctx - The Wiretap handler context.
 * @param {SetMoodDeps} [deps] - The scene resolver and the preset reader.
 * @returns {Promise<{ scene: string, changed: string[] }>} The scene id and the paths the update changed.
 * @throws {LumenError} SCENE_NOT_FOUND, NOTHING_TO_SET when no mood, field or global light switch is given,
 * PRESET_NOT_FOUND for an unknown mood, FIELD_INVALID for a bad field or a broken darkness range. Errors of
 * `ctx.core.updateDocuments` pass through unchanged.
 */
export async function setMoodHandler(
   args,
   ctx,
   deps = {
      resolveScene,
      readPresets,
   },
) {
   /** @type {object} The scene whose environment is set. */
   const scene = deps.resolveScene(args.scene);
   if (args.mood === undefined && !(args.fields?.length > 0) && args.globalLight === undefined) {
      throw new LumenError('NOTHING_TO_SET', 'give a mood, fields or globalLight');
   }
   /** @type {import('~/presets/fields.js').FieldValues} The environment values to write, keyed by field key. */
   let values = {};
   if (args.mood !== undefined) {
      /** @type {import('~/presets/shipped.js').Preset | undefined} The named mood preset. */
      const mood = findPreset(deps.readPresets(), MOOD_KIND, args.mood);
      if (!mood) {
         throw new LumenError('PRESET_NOT_FOUND', `no mood preset "${args.mood}"`);
      }
      values = { ...mood.fields };
   }
   values = {
      ...values,
      ...parseFieldList(args.fields, MOOD_FIELDS, { label: 'fields' }),
   };
   if (args.globalLight !== undefined) {
      values['globalLight.enabled'] = args.globalLight;
   }
   checkRanges(values, 'mood');
   /** @type {{ path: string, value: unknown, op: string }[]} One patch per value, in field table order. */
   const patches = MOOD_FIELDS
      .filter((spec) => spec.key in values)
      .map((spec) => ({
         path: 'environment.' + spec.key,
         value: values[spec.key],
         op: 'set',
      }));
   /** @type {{ changed: string[] }[]} The one row of the scene's update. */
   const rows = await ctx.core.updateDocuments({
      updates: [
         {
            uuid: scene.uuid,
            patches,
         },
      ],
      reason: args.reason,
   });
   return {
      scene: scene.id,
      changed: rows[0].changed,
   };
}

setMoodTool.handler = setMoodHandler;
