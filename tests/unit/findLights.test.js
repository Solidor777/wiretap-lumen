import { describe, it, expect, vi } from 'vitest';
import { findLightsHandler } from '~/tools/findLights.js';
import { pageRows } from '~/lights/select.js';

/** @type {string} The first level's id. */
const LEVEL_1 = 'LEVEL0000000001';

/** @type {string} The second level's id. */
const LEVEL_2 = 'LEVEL0000000002';

/** @type {string} The fake scene's uuid. */
const SCENE_UUID = 'Scene.SCENE0000000001';

/**
 * Build a fake placed light with Foundry's default config.
 * @param {string} id - The 16-character document id.
 * @param {object} [parts] - The parts that differ from a shown, unflagged light at 0, 0 on every level.
 * @param {number} [parts.x] - The x position in scene px.
 * @param {number} [parts.y] - The y position in scene px.
 * @param {boolean} [parts.hidden] - Whether the light is off.
 * @param {string[]} [parts.levels] - The level ids; empty means every level.
 * @param {string} [parts.preset] - The preset flag, none when absent.
 * @param {object} [parts.config] - Config keys that replace the defaults.
 * @returns {object} A light shaped as an AmbientLight document.
 */
function makeLight(id, { x = 0, y = 0, hidden = false, levels = [], preset, config = {} } = {}) {
   return {
      id,
      uuid: SCENE_UUID + '.AmbientLight.' + id,
      x,
      y,
      hidden,
      levels: new Set(levels),
      config: {
         bright: 0,
         dim: 0,
         color: null,
         alpha: 0.5,
         angle: 360,
         animation: {
            type: null,
            speed: 5,
            intensity: 5,
         },
         darkness: {
            min: 0,
            max: 1,
         },
         ...config,
      },
      flags: preset === undefined ? {} : { 'wiretap-lumen': { preset } },
   };
}

/**
 * Build a fake scene with two levels, a 100 px grid of 5 units, and the given lights.
 * @param {object[]} lights - The placed lights, in view number order.
 * @returns {object} A scene shaped as a Scene document.
 */
function makeScene(lights) {
   return {
      id: 'SCENE0000000001',
      uuid: SCENE_UUID,
      lights: new Map(lights.map((light) => [light.id, light])),
      grid: {
         size: 100,
         distance: 5,
      },
      levels: [
         {
            id: LEVEL_1,
            elevation: { base: 0 },
         },
         {
            id: LEVEL_2,
            elevation: { base: 10 },
         },
      ],
   };
}

/**
 * Build a fake ctx whose viewNumbers numbers each level's lights in the scene's order, a light with empty levels on
 * both, and whose writes return a row per uuid.
 * @param {object} scene - The scene the numbers come from.
 * @returns {{ core: object, signal: AbortSignal }} A handler context with mocked core calls.
 */
function makeCtx(scene) {
   return {
      core: {
         viewNumbers: vi.fn(async (sceneId, levelId, kind) => {
            expect(sceneId).toBe(scene.id);
            expect(kind).toBe('lights');
            return [...scene.lights.values()]
               .filter((light) => light.levels.size === 0 || light.levels.has(levelId))
               .map((light, index) => ({
                  label: 'l' + (index + 1),
                  id: light.id,
               }));
         }),
         updateDocuments: vi.fn(async ({ updates }) => updates.map((update) => ({
            uuid: update.uuid,
            changed: ['hidden'],
         }))),
         deleteDocuments: vi.fn(async ({ uuids }) => uuids.map((uuid) => ({
            uuid,
            name: '',
            type: 'base',
         }))),
      },
      signal: new AbortController().signal,
   };
}

/**
 * Build the deps a find_lights test passes: the scene is always the given one.
 * @param {object} scene - The scene every resolve returns.
 * @returns {object} Fake Foundry reads for the handler.
 */
function makeDeps(scene) {
   return {
      resolveScene: vi.fn(() => scene),
      resolveLevel: (target, id) => target.levels.find((level) => level.id === (id ?? LEVEL_1)),
      sceneLevelIds: (target) => target.levels.map((level) => level.id),
   };
}

/**
 * Build the four-light scene most tests read: a and b on level 1, c on both levels, d on level 2.
 * @returns {object} A scene shaped as a Scene document.
 */
function fourLights() {
   return makeScene([
      makeLight('LIGHTAAAAAAAAAAA', {
         x: 100,
         y: 100,
         levels: [LEVEL_1],
         preset: 'torch',
         config: {
            animation: {
               type: 'torch',
               speed: 5,
               intensity: 5,
            },
         },
      }),
      makeLight('LIGHTBBBBBBBBBBB', {
         x: 300,
         y: 300,
         hidden: true,
         levels: [LEVEL_1],
      }),
      makeLight('LIGHTCCCCCCCCCCC', {
         x: 600,
         y: 600,
         preset: 'old lamp',
      }),
      makeLight('LIGHTDDDDDDDDDDD', {
         x: 200,
         y: 150,
         levels: [LEVEL_2],
         preset: 'candle',
         config: {
            animation: {
               type: 'flame',
               speed: 3,
               intensity: 3,
            },
         },
      }),
   ]);
}

/**
 * Run find_lights on the four-light scene and list the found ids.
 * @param {object} args - The tool arguments.
 * @returns {Promise<string[]>} The ids of the rows, in order.
 */
async function foundIds(args) {
   /** @type {object} The scene the handler reads. */
   const scene = fourLights();
   /** @type {{ rows: object[] }} The page the handler returns. */
   const result = await findLightsHandler(args, makeCtx(scene), makeDeps(scene));
   return result.rows.map((entry) => entry.id);
}

describe('find_lights', () => {
   it('lists every level once without a level, in view number order', async () => {
      /** @type {object} The scene the handler reads. */
      const scene = fourLights();
      /** @type {{ rows: object[], total: number }} The page the handler returns. */
      const result = await findLightsHandler({}, makeCtx(scene), makeDeps(scene));
      expect(result.rows.map((entry) => entry.level + ' ' + entry.number + ' ' + entry.id)).toEqual([
         LEVEL_1 + ' l1 LIGHTAAAAAAAAAAA',
         LEVEL_1 + ' l2 LIGHTBBBBBBBBBBB',
         LEVEL_1 + ' l3 LIGHTCCCCCCCCCCC',
         LEVEL_2 + ' l2 LIGHTDDDDDDDDDDD',
      ]);
      expect(result.total).toBe(4);
      expect(result.rows[0]).toEqual({
         number: 'l1',
         id: 'LIGHTAAAAAAAAAAA',
         level: LEVEL_1,
         at: [
            100,
            100,
         ],
         preset: 'torch',
         on: true,
         darkness: [
            0,
            1,
         ],
      });
   });

   it('a level limits the rows to the lights on it', async () => {
      /** @type {object} The scene the handler reads. */
      const scene = fourLights();
      /** @type {{ rows: object[] }} The page the handler returns. */
      const result = await findLightsHandler({ level: LEVEL_2 }, makeCtx(scene), makeDeps(scene));
      expect(result.rows.map((entry) => entry.level + ' ' + entry.number + ' ' + entry.id)).toEqual([
         LEVEL_2 + ' l1 LIGHTCCCCCCCCCCC',
         LEVEL_2 + ' l2 LIGHTDDDDDDDDDDD',
      ]);
   });

   it('filters by region, near, preset, state and animation', async () => {
      expect(await foundIds({ where: ['region=0,0,350,350'] })).toEqual([
         'LIGHTAAAAAAAAAAA',
         'LIGHTBBBBBBBBBBB',
         'LIGHTDDDDDDDDDDD',
      ]);
      expect(await foundIds({ where: ['near=100,100,10'] })).toEqual(['LIGHTAAAAAAAAAAA']);
      expect(await foundIds({ where: ['preset=torch'] })).toEqual(['LIGHTAAAAAAAAAAA']);
      expect(await foundIds({ where: ['preset=none'] })).toEqual(['LIGHTBBBBBBBBBBB']);
      expect(await foundIds({ where: ['state=off'] })).toEqual(['LIGHTBBBBBBBBBBB']);
      expect(await foundIds({ where: ['animation=flame'] })).toEqual(['LIGHTDDDDDDDDDDD']);
      expect(await foundIds({ where: ['animation=none'] })).toEqual([
         'LIGHTBBBBBBBBBBB',
         'LIGHTCCCCCCCCCCC',
      ]);
      expect(await foundIds({
         where: [
            'state=on',
            'region=0,0,350,350',
         ],
      })).toEqual([
         'LIGHTAAAAAAAAAAA',
         'LIGHTDDDDDDDDDDD',
      ]);
   });

   it('a preset filter finds lights of a deleted preset by name', async () => {
      expect(await foundIds({ where: ['preset=old lamp'] })).toEqual(['LIGHTCCCCCCCCCCC']);
   });

   it('refuses a bad filter with WHERE_INVALID before reading the lights', async () => {
      /** @type {object} The scene the handler reads. */
      const scene = fourLights();
      /** @type {ReturnType<typeof makeCtx>} The handler context, writes mocked. */
      const ctx = makeCtx(scene);
      await expect(findLightsHandler({ where: ['state=dim'] }, ctx, makeDeps(scene)))
         .rejects.toMatchObject({ code: 'WHERE_INVALID' });
      expect(ctx.core.viewNumbers).not.toHaveBeenCalled();
   });

   it('returns rows, total and nextCursor from pageRows', async () => {
      /** @type {string[]} The ids of 120 lights. */
      const ids = Array.from({ length: 120 }, (unused, index) => 'LIGHT' + String(index).padStart(11, '0'));
      /** @type {object} A scene with the 120 lights on level 1. */
      const scene = makeScene(ids.map((id, index) => makeLight(id, {
         x: index,
         y: index,
         levels: [LEVEL_1],
         preset: 'torch',
      })));
      /** @type {object[]} Every row of the level, in view number order. */
      const expected = ids.map((id, index) => ({
         number: 'l' + (index + 1),
         id,
         level: LEVEL_1,
         at: [
            index,
            index,
         ],
         preset: 'torch',
         on: true,
         darkness: [
            0,
            1,
         ],
      }));
      /** @type {{ rows: object[], total: number, nextCursor?: string }} The first page. */
      const first = await findLightsHandler({ level: LEVEL_1 }, makeCtx(scene), makeDeps(scene));
      expect(first).toEqual(pageRows(expected));
      expect(first.nextCursor).toBeDefined();
      expect(await findLightsHandler({
         level: LEVEL_1,
         cursor: first.nextCursor,
      }, makeCtx(scene), makeDeps(scene))).toEqual(pageRows(expected, first.nextCursor));
   });
});
