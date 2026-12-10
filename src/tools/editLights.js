import { EDIT_LIGHTS_MAX, FIELDS_MAX, LIGHT_KIND, RESULT_BUDGET_BYTES, WHERE_MAX } from '~/constants.js';
import { LumenError } from '~/errors.js';
import { configPatches, currentValues, lightValues } from '~/lights/lightData.js';
import { parseWhere } from '~/lights/where.js';
import { PLACE_FIELDS, checkRanges, parseFieldList } from '~/presets/fields.js';
import { findPreset, readPresets } from '~/presets/store.js';
import { resolveLevel, resolveScene, sceneLevelIds } from '~/scene/target.js';
import { matchingLights } from '~/tools/findLights.js';

/**
 * @typedef {object} EditLightsDeps
 * @property {typeof resolveScene} resolveScene - Resolves the scene.
 * @property {typeof resolveLevel} resolveLevel - Resolves a level of the scene.
 * @property {typeof sceneLevelIds} sceneLevelIds - Lists the ids of the scene's levels.
 * @property {typeof readPresets} readPresets - Reads the stored presets.
 * @property {() => string[]} animationTypes - Lists the light animation types Foundry knows.
 */

/**
 * @typedef {object} EditLightsArgs
 * @property {string} [scene] - The scene id; the viewed scene when not given.
 * @property {string} [level] - The level whose view numbers `lights` uses, the initial level when not given; with
 * `where`, the level whose lights the filters select, every level when not given.
 * @property {string[]} [lights] - The lights by view number or id.
 * @property {string[]} [where] - The filters that select the lights instead.
 * @property {'on'|'off'} [turn] - Shows or hides the lights.
 * @property {string} [apply] - The light preset to re-apply.
 * @property {number[]} [move] - The new x and y of the one light named.
 * @property {string[]} [fields] - Single values, `key=value`.
 * @property {boolean} [delete] - True deletes the lights and takes no other change.
 * @property {string} [reason] - Why, shown to the GM with an approval.
 */

/**
 * @typedef {object} EditFailure
 * @property {string} light - The light as named: the entry given, or the id of a light a filter selected.
 * @property {string} code - The failure code: LIGHT_NOT_FOUND or FIELD_INVALID.
 * @property {string} text - The explanation.
 */

/** @type {{ definition: object, handler: Function }} The `edit_lights` tool; its handler is set below. */
export const editLightsTool = {
   definition: {
      name: 'edit_lights',
      version: '1.0.0',
      description: 'Changes lights named by id, view number or filter: on or off, re-apply a preset, move, set '
         + 'fields, or delete.',
      requires: 'api',
      mutates: true,
      result: { budgetBytes: RESULT_BUDGET_BYTES },
      inputSchema: {
         type: 'object',
         properties: {
            scene: { type: 'string' },
            level: { type: 'string' },
            lights: {
               type: 'array',
               items: { type: 'string' },
               maxItems: EDIT_LIGHTS_MAX,
            },
            where: {
               type: 'array',
               items: { type: 'string' },
               maxItems: WHERE_MAX,
            },
            turn: {
               type: 'string',
               enum: [
                  'on',
                  'off',
               ],
            },
            apply: { type: 'string' },
            move: {
               type: 'array',
               items: { type: 'number' },
               maxItems: 2,
            },
            fields: {
               type: 'array',
               items: { type: 'string' },
               maxItems: FIELDS_MAX,
            },
            delete: { type: 'boolean' },
            reason: { type: 'string' },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/** @type {RegExp} A light view number, such as `l3`. */
const LIGHT_NUMBER = /^l\d+$/;

/**
 * Find the lights an edit call names by view number or id. A light named twice is listed once, under its first name.
 * @param {object} scene - The Scene document.
 * @param {EditLightsArgs} args - The tool arguments; `lights` and `level` are read.
 * @param {{ core: object }} ctx - The Wiretap handler context, whose `core.viewNumbers` numbers the lights.
 * @param {EditLightsDeps} deps - The Foundry reads.
 * @returns {Promise<{ targets: Array<{ label: string, light: object }>, failures: EditFailure[] }>} The lights found
 * and a failure row per entry that names no light.
 * @throws {LumenError} LEVEL_NOT_FOUND when the level id names no level of the scene.
 */
async function namedLights(scene, args, ctx, deps) {
   /** @type {object} The level whose view numbers the entries use. */
   const level = deps.resolveLevel(scene, args.level);
   /** @type {Map<string, string>} Light ids by view number. */
   const byNumber = new Map((await ctx.core.viewNumbers(scene.id, level.id, 'lights')).map(({ label, id }) => [
      label,
      id,
   ]));
   /** @type {Array<{ label: string, light: object }>} The lights found. */
   const targets = [];
   /** @type {EditFailure[]} The entries that name no light. */
   const failures = [];
   /** @type {Set<string>} The ids of the lights found so far. */
   const found = new Set();
   for (const entry of args.lights) {
      /** @type {string | undefined} The light id the entry names. */
      const id = LIGHT_NUMBER.test(entry) ? byNumber.get(entry) : entry;
      /** @type {object | undefined} The AmbientLight document the id names, if the scene has it. */
      const light = id === undefined ? undefined : scene.lights.get(id);
      if (!light) {
         failures.push({
            light: entry,
            code: 'LIGHT_NOT_FOUND',
            text: `no light "${entry}"`,
         });
         continue;
      }
      if (!found.has(light.id)) {
         found.add(light.id);
         targets.push({
            label: entry,
            light,
         });
      }
   }
   return {
      targets,
      failures,
   };
}

/**
 * Build the patches of one light. A light field change is merged over the applied preset, or over the light's
 * current values without one, and the merge's darkness range is checked.
 * @param {{ label: string, light: object }} target - The light and the name it goes by.
 * @param {EditLightsArgs} args - The tool arguments; `apply`, `turn` and `move` are read.
 * @param {{ preset?: object, overrides: object, gridDistance: number }} change - The preset to apply, the parsed
 * fields and the scene's distance units per grid space.
 * @returns {Array<{ path: string, value: unknown, op: 'set' }>} The patches, in the order apply, fields, rotation,
 * turn, move.
 * @throws {LumenError} FIELD_INVALID when the merged darkness range has its bottom above its top.
 */
function lightPatches({ label, light }, args, { preset, overrides, gridDistance }) {
   /** @type {object} The light field values given, without rotation, which is not a light field. */
   const fieldValues = { ...overrides };
   delete fieldValues.rotation;
   /** @type {Array<{ path: string, value: unknown, op: 'set' }>} The patches so far. */
   const patches = [];
   if (preset !== undefined || Object.keys(fieldValues).length > 0) {
      /** @type {object} The values the fields are merged over. */
      const base = preset === undefined ? currentValues(light.config, gridDistance) : lightValues(preset, {}, label);
      checkRanges({
         ...base,
         ...fieldValues,
      }, label);
      if (preset === undefined) {
         patches.push(...configPatches(fieldValues, gridDistance));
      } else {
         patches.push(...configPatches({
            ...base,
            ...fieldValues,
         }, gridDistance), {
            path: 'flags.wiretap-lumen.preset',
            value: preset.name,
            op: 'set',
         });
      }
   }
   if (overrides.rotation !== undefined) {
      patches.push({
         path: 'rotation',
         value: overrides.rotation,
         op: 'set',
      });
   }
   if (args.turn !== undefined) {
      patches.push({
         path: 'hidden',
         value: args.turn === 'off',
         op: 'set',
      });
   }
   if (args.move !== undefined) {
      patches.push({
         path: 'x',
         value: Math.round(args.move[0]),
         op: 'set',
      }, {
         path: 'y',
         value: Math.round(args.move[1]),
         op: 'set',
      });
   }
   return patches;
}

/**
 * Change or delete the lights named by view number, id or filter, in one Wiretap write call. Every refusal of the
 * call comes before any write; a light that cannot take the change is a failure row and the rest are changed.
 * @param {EditLightsArgs} args - The tool arguments.
 * @param {{ core: object }} ctx - The Wiretap handler context.
 * @param {EditLightsDeps} [deps] - The Foundry reads, replaceable in tests.
 * @returns {Promise<{ matched: number, changed: number, deleted: number, failures: EditFailure[] }>} The distinct
 * lights found, the lights changed or deleted, and the failure rows.
 * @throws {LumenError} SCENE_NOT_FOUND, SELECTION_INVALID, EDIT_INVALID, PRESET_NOT_FOUND, FIELD_INVALID,
 * WHERE_INVALID or LEVEL_NOT_FOUND; Wiretap's write errors pass through unchanged.
 */
export async function editLightsHandler(
   args,
   ctx,
   deps = {
      resolveScene,
      resolveLevel,
      sceneLevelIds,
      readPresets,
      animationTypes: () => Object.keys(CONFIG.Canvas.lightAnimations),
   },
) {
   /** @type {object} The Scene document whose lights are edited. */
   const scene = deps.resolveScene(args.scene);
   /** @type {boolean} Whether lights are named. */
   const byName = (args.lights?.length ?? 0) > 0;
   if (byName === (args.where?.length ?? 0) > 0) {
      throw new LumenError('SELECTION_INVALID', 'give exactly one of lights and where');
   }
   /** @type {boolean} Whether any change other than delete is given. */
   const changes = args.turn !== undefined
      || args.apply !== undefined
      || args.move !== undefined
      || (args.fields?.length ?? 0) > 0;
   if (args.delete === true && changes) {
      throw new LumenError('EDIT_INVALID', 'delete takes no other change');
   }
   if (args.delete !== true && !changes) {
      throw new LumenError('EDIT_INVALID', 'give a change: turn, apply, move, fields or delete');
   }
   if (args.move !== undefined && args.move.length !== 2) {
      throw new LumenError('EDIT_INVALID', 'give move as two numbers, x and y');
   }
   /** @type {object | undefined} The light preset to re-apply. */
   const preset = args.apply === undefined ? undefined : findPreset(deps.readPresets(), LIGHT_KIND, args.apply);
   if (args.apply !== undefined && preset === undefined) {
      throw new LumenError('PRESET_NOT_FOUND', `no light preset "${args.apply}"`);
   }
   /** @type {object} The field values given, rotation included. */
   const overrides = parseFieldList(args.fields, PLACE_FIELDS, {
      animationTypes: deps.animationTypes(),
      label: 'fields',
   });

   /** @type {{ targets: Array<{ label: string, light: object }>, failures: EditFailure[] }} The lights selected. */
   const { targets, failures } = byName
      ? await namedLights(scene, args, ctx, deps)
      : {
         targets: (await matchingLights(scene, args.level, parseWhere(args.where), ctx, deps)).map((entry) => ({
            label: entry.id,
            light: entry.light,
         })),
         failures: [],
      };
   if (args.move !== undefined && targets.length !== 1) {
      throw new LumenError('EDIT_INVALID', `move names one light; ${targets.length} were found`);
   }

   if (args.delete === true) {
      /** @type {object[]} The rows of the deleted lights. */
      const deleted = targets.length === 0 ? [] : await ctx.core.deleteDocuments({
         uuids: targets.map(({ light }) => light.uuid),
         reason: args.reason,
      });
      return {
         matched: targets.length,
         changed: 0,
         deleted: deleted.length,
         failures,
      };
   }

   /** @type {Array<{ uuid: string, patches: object[] }>} The updates of the lights that take a change. */
   const updates = [];
   for (const target of targets) {
      try {
         /** @type {object[]} The light's patches. */
         const patches = lightPatches(target, args, {
            preset,
            overrides,
            gridDistance: scene.grid.distance,
         });
         if (patches.length > 0) {
            updates.push({
               uuid: target.light.uuid,
               patches,
            });
         }
      } catch (error) {
         if (!(error instanceof LumenError)) {
            throw error;
         }
         failures.push({
            light: target.label,
            code: error.code,
            text: error.message.slice(error.code.length + 2),
         });
      }
   }
   /** @type {Array<{ changed: string[] }>} The rows of the updated lights. */
   const rows = updates.length === 0 ? [] : await ctx.core.updateDocuments({
      updates,
      reason: args.reason,
   });
   return {
      matched: targets.length,
      changed: rows.filter((row) => row.changed.length > 0).length,
      deleted: 0,
      failures,
   };
}

editLightsTool.handler = editLightsHandler;
