import { RESULT_BUDGET_BYTES, WHERE_MAX } from '~/constants.js';
import { lightRow, numberedLights, pageRows } from '~/lights/select.js';
import { matchesWhere, parseWhere } from '~/lights/where.js';
import { resolveLevel, resolveScene, sceneLevelIds } from '~/scene/target.js';

/**
 * @typedef {object} FindLightsDeps
 * @property {typeof resolveScene} resolveScene - Resolves the scene.
 * @property {typeof resolveLevel} resolveLevel - Resolves a level of the scene.
 * @property {typeof sceneLevelIds} sceneLevelIds - Lists the ids of the scene's levels.
 */

/** @type {{ definition: object, handler: Function }} The `find_lights` tool; its handler is set below. */
export const findLightsTool = {
   definition: {
      name: 'find_lights',
      version: '1.0.0',
      description: 'Lists the lights of a scene with view numbers, preset, on or off and darkness range, filtered by '
         + 'area, preset or state.',
      requires: 'api',
      mutates: false,
      result: { budgetBytes: RESULT_BUDGET_BYTES },
      inputSchema: {
         type: 'object',
         properties: {
            scene: { type: 'string' },
            level: { type: 'string' },
            where: {
               type: 'array',
               items: { type: 'string' },
               maxItems: WHERE_MAX,
            },
            cursor: { type: 'string' },
         },
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * List the numbered lights of a scene that match where filters: those of one level when a level is given, else those
 * of every level, each light once at its first level.
 * @param {object} scene - The Scene document.
 * @param {string} [levelId] - The level id; every level of the scene when not given.
 * @param {import('~/lights/where.js').Where} where - The filters, already read.
 * @param {{ core: object }} ctx - The Wiretap handler context, whose `core.viewNumbers` numbers the lights.
 * @param {Pick<FindLightsDeps, 'resolveLevel' | 'sceneLevelIds'>} deps - The level readers.
 * @returns {Promise<import('~/lights/select.js').Numbered[]>} The matching lights in view number order.
 * @throws {LumenError} LEVEL_NOT_FOUND when the level id names no level of the scene.
 */
export async function matchingLights(scene, levelId, where, ctx, deps) {
   /** @type {string[]} The ids of the levels to list. */
   const levelIds = levelId ? [deps.resolveLevel(scene, levelId).id] : deps.sceneLevelIds(scene);
   /** @type {Array<Array<{ label: string, id: string }>>} Each level's light numbers. */
   const lists = await Promise.all(levelIds.map((id) => ctx.core.viewNumbers(scene.id, id, 'lights')));
   return numberedLights(scene, levelIds, lists).filter((entry) => matchesWhere(entry.light, where));
}

/**
 * List a scene's lights with their view numbers, a page at a time.
 * @param {{ scene?: string, level?: string, where?: string[], cursor?: string }} args - The tool arguments.
 * @param {{ core: object }} ctx - The Wiretap handler context.
 * @param {FindLightsDeps} [deps] - The Foundry reads, replaceable in tests.
 * @returns {Promise<{ rows: object[], total: number, nextCursor?: string }>} The page of rows.
 * @throws {LumenError} WHERE_INVALID, SCENE_NOT_FOUND, LEVEL_NOT_FOUND or CURSOR_INVALID.
 */
export async function findLightsHandler(
   args,
   ctx,
   deps = {
      resolveScene,
      resolveLevel,
      sceneLevelIds,
   },
) {
   // The filters are read first, so a bad filter is refused before any read of the scene.
   /** @type {import('~/lights/where.js').Where} The filters. */
   const where = parseWhere(args.where);
   /** @type {object} The Scene document whose lights are listed. */
   const scene = deps.resolveScene(args.scene);
   /** @type {import('~/lights/select.js').Numbered[]} The matching lights. */
   const entries = await matchingLights(scene, args.level, where, ctx, deps);
   return pageRows(entries.map(lightRow), args.cursor);
}

findLightsTool.handler = findLightsHandler;
