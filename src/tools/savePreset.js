import { FIELDS_MAX, LIGHT_KIND, MOOD_KIND, NONE, RESULT_BUDGET_BYTES } from '~/constants.js';
import { LumenError } from '~/errors.js';
import { LIGHT_FIELDS, MOOD_FIELDS, checkRanges, parseFieldList } from '~/presets/fields.js';
import { newPresetFields } from '~/presets/shipped.js';
import { checkPresetName, findPreset, queuePresetChange, readPresets, writePresets } from '~/presets/store.js';

/**
 * @typedef {object} SavePresetDeps
 * @property {typeof readPresets} readPresets - Reads the stored presets.
 * @property {typeof writePresets} writePresets - Stores the whole presets value.
 * @property {() => string[]} animationTypes - The light animation types Foundry knows.
 */

/** @type {{ definition: object, handler: Function }} The `save_preset` tool; its handler is set below. */
export const savePresetTool = {
   definition: {
      name: 'save_preset',
      version: '1.0.0',
      description: 'Adds or changes a light or mood preset after the GM approves it. Change an existing preset only '
         + 'when the user asks.',
      requires: 'api',
      mutates: true,
      result: { budgetBytes: RESULT_BUDGET_BYTES },
      inputSchema: {
         type: 'object',
         properties: {
            kind: {
               type: 'string',
               enum: [
                  LIGHT_KIND,
                  MOOD_KIND,
               ],
            },
            name: { type: 'string' },
            fields: {
               type: 'array',
               items: { type: 'string' },
               maxItems: FIELDS_MAX,
            },
            reason: { type: 'string' },
         },
         required: [
            'kind',
            'name',
         ],
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Build the text the GM reads with the question: the changed fields as `key=value` pairs, a null value shown as
 * the word for no value.
 * @param {boolean} created - Whether the save adds a new preset.
 * @param {string[]} changed - The changed field keys, in table order.
 * @param {import('~/presets/fields.js').FieldValues} merged - The preset's fields after the save.
 * @returns {string} The text shown with the question, such as `Changes: dim=9`.
 */
function detailText(created, changed, merged) {
   if (created && changed.length === 0) {
      return 'New preset with default fields';
   }
   /** @type {string} The changed fields as `key=value` pairs. */
   const pairs = changed.map((key) => `${key}=${merged[key] === null ? NONE : merged[key]}`).join(', ');
   return (created ? 'New preset: ' : 'Changes: ') + pairs;
}

/**
 * Add or change a light or mood preset after the GM approves it under World changes.
 *
 * The preset is written with `game.settings.set` (through `writePresets`), not through `ctx.core`: a `ctx.core`
 * write of a Setting document is judged by Wiretap's `allowSettingWrites` gate, which is about agents changing
 * Foundry settings and has nothing to do with presets, and `ctx.core.approveChange` has already asked the GM about
 * this exact change. The stored presets are read again after the question, so a change the GM made to the same
 * preset in the editor meanwhile refuses the save and one made to another preset is kept. That read, the check and
 * the write run in the preset change queue, so a save_preset call or an editor change running at the same time in
 * this browser cannot write over the saved preset.
 * @param {{ kind: 'light'|'mood', name: string, fields?: string[], reason?: string }} args - The tool arguments.
 * @param {{ core: { approveChange: Function, stopIfCancelled: Function } }} ctx - The Wiretap handler context.
 * @param {SavePresetDeps} [deps] - The preset reader and writer and the animation types.
 * @returns {Promise<{ kind: string, name: string, created: boolean, changed: string[] }>} The preset saved, whether
 * it is new and the field keys that changed, in table order.
 * @throws {LumenError} PRESET_NAME_INVALID for a bad name, FIELD_INVALID for a bad field or a broken darkness range,
 * PRESET_STALE when the preset changed while the GM was asked, PRESET_SAVE_TIMEOUT when the write has not ended
 * within 10 seconds. Errors of `ctx.core` (APPROVAL_DENIED, APPROVAL_STALE, GATE_DENIED, ARGS_INVALID) pass through
 * unchanged.
 */
export async function savePresetHandler(
   args,
   ctx,
   deps = {
      readPresets,
      writePresets,
      animationTypes: () => Object.keys(CONFIG.Canvas.lightAnimations),
   },
) {
   /** @type {string} The checked preset name. */
   const name = checkPresetName(args.name);
   /** @type {readonly import('~/presets/fields.js').FieldSpec[]} The field table of the preset's kind. */
   const table = args.kind === LIGHT_KIND ? LIGHT_FIELDS : MOOD_FIELDS;
   /** @type {import('~/presets/fields.js').FieldValues} The fields the call sets. */
   const values = parseFieldList(args.fields, table, {
      animationTypes: deps.animationTypes(),
      label: 'fields',
   });
   /** @type {import('~/presets/shipped.js').Preset | undefined} The stored preset of that name before the question. */
   const existing = findPreset(deps.readPresets(), args.kind, name);
   /** @type {import('~/presets/fields.js').FieldValues} The fields the save starts from. */
   const base = existing ? existing.fields : newPresetFields(args.kind);
   /** @type {import('~/presets/fields.js').FieldValues} The preset's fields after the save. */
   const merged = {
      ...base,
      ...values,
   };
   checkRanges(merged, name);
   /** @type {string[]} The changed keys in table order: those that differ for an existing preset, else those given. */
   const changed = table
      .map((spec) => spec.key)
      .filter((key) => (existing ? merged[key] !== base[key] : key in values));
   if (existing && changed.length === 0) {
      return {
         kind: args.kind,
         name,
         created: false,
         changed,
      };
   }
   await ctx.core.approveChange({
      area: 'world',
      action: 'change',
      items: [
         {
            label: name,
            type: args.kind === LIGHT_KIND ? 'Light preset' : 'Mood preset',
         },
      ],
      reason: args.reason,
      detail: detailText(!existing, changed, merged),
   });
   await queuePresetChange(async () => {
      /** @type {import('~/presets/shipped.js').Presets} The stored presets after the question. */
      const after = deps.readPresets();
      /** @type {import('~/presets/shipped.js').Preset | undefined} The preset of that name after the question. */
      const current = findPreset(after, args.kind, name);
      if (JSON.stringify(current) !== JSON.stringify(existing)) {
         throw new LumenError(
            'PRESET_STALE',
            `preset "${name}" changed while the GM was asked; nothing was saved. Call again.`,
         );
      }
      ctx.core.stopIfCancelled();
      /** @type {import('~/presets/shipped.js').Preset} The saved preset. */
      const saved = {
         name,
         fields: merged,
      };
      /** @type {number} Where the preset sits in its kind's list, or -1 for a new one. */
      const index = after[args.kind].indexOf(current);
      if (index < 0) {
         after[args.kind].push(saved);
      } else {
         after[args.kind][index] = saved;
      }
      await deps.writePresets(after);
   });
   return {
      kind: args.kind,
      name,
      created: !existing,
      changed,
   };
}

savePresetTool.handler = savePresetHandler;
