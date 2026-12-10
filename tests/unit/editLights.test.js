import { describe, it, expect, vi } from 'vitest';
import { editLightsHandler } from '~/tools/editLights.js';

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

/** @type {object} The stored presets: the shipped torch only, radii in grid spaces. */
const PRESETS = {
   light: [
      {
         name: 'torch',
         fields: {
            'bright': 4,
            'dim': 8,
            'color': '#ff9329',
            'alpha': 0.4,
            'angle': 360,
            'animation.type': 'torch',
            'animation.speed': 5,
            'animation.intensity': 5,
            'darkness.min': 0,
            'darkness.max': 1,
         },
      },
   ],
   mood: [],
};

/** @type {object[]} The config patches of the torch preset on a 5-unit grid, in field table order. */
const TORCH_PATCHES = [
   ['config.bright', 20],
   ['config.dim', 40],
   ['config.color', '#ff9329'],
   ['config.alpha', 0.4],
   ['config.angle', 360],
   ['config.animation.type', 'torch'],
   ['config.animation.speed', 5],
   ['config.animation.intensity', 5],
   ['config.darkness.min', 0],
   ['config.darkness.max', 1],
].map(([path, value]) => ({
   path,
   value,
   op: 'set',
}));

/**
 * Build the deps an edit_lights test passes: the scene is always the given one.
 * @param {object} scene - The scene every resolve returns.
 * @returns {object} Fake Foundry reads for the handler.
 */
function makeDeps(scene) {
   return {
      resolveScene: () => scene,
      resolveLevel: (target, id) => target.levels.find((level) => level.id === (id ?? LEVEL_1)),
      sceneLevelIds: (target) => target.levels.map((level) => level.id),
      readPresets: () => structuredClone(PRESETS),
      animationTypes: () => [
         'torch',
         'flame',
         'pulse',
      ],
   };
}

/**
 * Build the scene most tests edit: a (l1) and b (l2) on level 1, c on level 2, d (l3) on level 1 and off. Light a
 * has alpha 0.9, the preset flag 'lamp' and darkness up to 0.5.
 * @returns {object} A scene shaped as a Scene document.
 */
function threeLevelOneLights() {
   return makeScene([
      makeLight('LIGHTAAAAAAAAAAA', {
         x: 100,
         y: 100,
         levels: [LEVEL_1],
         preset: 'lamp',
         config: {
            bright: 15,
            dim: 30,
            alpha: 0.9,
            darkness: {
               min: 0,
               max: 0.5,
            },
         },
      }),
      makeLight('LIGHTBBBBBBBBBBB', {
         x: 300,
         y: 300,
         levels: [LEVEL_1],
         config: {
            bright: 10,
            dim: 20,
         },
      }),
      makeLight('LIGHTCCCCCCCCCCC', {
         x: 500,
         y: 500,
         levels: [LEVEL_2],
      }),
      makeLight('LIGHTDDDDDDDDDDD', {
         x: 700,
         y: 700,
         hidden: true,
         levels: [LEVEL_1],
      }),
   ]);
}

/**
 * Run edit_lights on a fresh scene.
 * @param {object} args - The tool arguments.
 * @returns {Promise<{ scene: object, ctx: object, result?: object, error?: any }>} The scene, the ctx, and the
 * result or the refusal.
 */
async function run(args) {
   /** @type {object} The scene the handler reads. */
   const scene = threeLevelOneLights();
   /** @type {ReturnType<typeof makeCtx>} The handler context, writes mocked. */
   const ctx = makeCtx(scene);
   try {
      return {
         scene,
         ctx,
         result: await editLightsHandler(args, ctx, makeDeps(scene)),
      };
   } catch (error) {
      return {
         scene,
         ctx,
         error,
      };
   }
}

/**
 * Read the updates of the one updateDocuments call.
 * @param {object} ctx - The ctx the call went to.
 * @returns {{ uuid: string, patches: object[] }[]} The patches sent per light.
 */
function updatesOf(ctx) {
   expect(ctx.core.updateDocuments).toHaveBeenCalledTimes(1);
   return ctx.core.updateDocuments.mock.calls[0][0].updates;
}

/**
 * Check that nothing was written.
 * @param {object} ctx - The handler context the run used.
 * @returns {void}
 */
function expectNoWrite(ctx) {
   expect(ctx.core.updateDocuments).not.toHaveBeenCalled();
   expect(ctx.core.deleteDocuments).not.toHaveBeenCalled();
}

/** @type {string} Light a's uuid. */
const UUID_A = SCENE_UUID + '.AmbientLight.LIGHTAAAAAAAAAAA';

/** @type {string} Light b's uuid. */
const UUID_B = SCENE_UUID + '.AmbientLight.LIGHTBBBBBBBBBBB';

/** @type {string} Light c's uuid. */
const UUID_C = SCENE_UUID + '.AmbientLight.LIGHTCCCCCCCCCCC';

describe('edit_lights', () => {
   it('switches lights off by view number in one update with the reason', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, result } = await run({
         lights: [
            'l1',
            'l2',
         ],
         turn: 'off',
         reason: 'MOCK_REASON',
      });
      expect(ctx.core.updateDocuments).toHaveBeenCalledTimes(1);
      expect(ctx.core.updateDocuments).toHaveBeenCalledWith({
         updates: [
            {
               uuid: UUID_A,
               patches: [
                  {
                     path: 'hidden',
                     value: true,
                     op: 'set',
                  },
               ],
            },
            {
               uuid: UUID_B,
               patches: [
                  {
                     path: 'hidden',
                     value: true,
                     op: 'set',
                  },
               ],
            },
         ],
         reason: 'MOCK_REASON',
      });
      expect(ctx.core.deleteDocuments).not.toHaveBeenCalled();
      expect(result).toEqual({
         matched: 2,
         changed: 2,
         deleted: 0,
         failures: [],
      });
   });

   it('a filter selects the lights it matches across levels', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, result } = await run({
         where: ['state=on'],
         turn: 'off',
      });
      expect(updatesOf(ctx).map((update) => update.uuid)).toEqual([
         UUID_A,
         UUID_B,
         UUID_C,
      ]);
      expect(result.matched).toBe(3);
   });

   it('a filter with a level selects only that level\'s lights', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, result } = await run({
         level: LEVEL_2,
         where: ['state=on'],
         turn: 'off',
      });
      expect(updatesOf(ctx).map((update) => update.uuid)).toEqual([UUID_C]);
      expect(result.matched).toBe(1);
   });

   it('apply re-applies every preset field and sets the flag, leaving position, levels, elevation and hidden',
      async () => {
         /** @type {Awaited<ReturnType<typeof run>>} The run. */
         const { ctx, error } = await run({
            lights: ['l1'],
            apply: 'torch',
         });
         expect(error).toBeUndefined();
         /** @type {{ uuid: string, patches: object[] }[]} The patches sent per light. */
         const updates = updatesOf(ctx);
         expect(updates.map((update) => update.uuid)).toEqual([UUID_A]);
         /** @type {object[]} Light a's patches. */
         const patches = updates[0].patches;
         expect(patches.filter((patch) => patch.path.startsWith('config.'))).toEqual(TORCH_PATCHES);
         expect(patches).toContainEqual({
            path: 'flags.wiretap-lumen.preset',
            value: 'torch',
            op: 'set',
         });
         expect(patches).toHaveLength(TORCH_PATCHES.length + 1);
         for (const patch of patches) {
            expect([
               'x',
               'y',
               'levels',
               'elevation',
               'hidden',
            ]).not.toContain(patch.path);
         }
      });

   it('apply of a missing preset is PRESET_NOT_FOUND and writes nothing', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, error } = await run({
         lights: ['l1'],
         apply: 'old lamp',
      });
      expect(error?.code).toBe('PRESET_NOT_FOUND');
      expectNoWrite(ctx);
   });

   it('fields set single values in grid spaces over the current light', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx } = await run({
         lights: ['l1'],
         fields: ['dim=3'],
      });
      expect(updatesOf(ctx)).toEqual([
         {
            uuid: UUID_A,
            patches: [
               {
                  path: 'config.dim',
                  value: 15,
                  op: 'set',
               },
            ],
         },
      ]);
   });

   it('fields after apply override the applied preset', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx } = await run({
         lights: ['l1'],
         apply: 'torch',
         fields: ['dim=10'],
      });
      /** @type {object[]} Light a's dim patches. */
      const dims = updatesOf(ctx)[0].patches.filter((patch) => patch.path === 'config.dim');
      expect(dims).toEqual([
         {
            path: 'config.dim',
            value: 50,
            op: 'set',
         },
      ]);
   });

   it('a field change that breaks a light\'s darkness range is that light\'s failure', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, result } = await run({
         lights: [
            'l1',
            'l2',
         ],
         fields: ['darkness.min=0.6'],
      });
      expect(result.failures).toEqual([
         {
            light: 'l1',
            code: 'FIELD_INVALID',
            text: expect.stringContaining('darkness.min is above darkness.max'),
         },
      ]);
      expect(updatesOf(ctx)).toEqual([
         {
            uuid: UUID_B,
            patches: [
               {
                  path: 'config.darkness.min',
                  value: 0.6,
                  op: 'set',
               },
            ],
         },
      ]);
      expect(result.matched).toBe(2);
      expect(result.changed).toBe(1);
   });

   it('move moves one light and refuses several with EDIT_INVALID', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run that moves one light. */
      const one = await run({
         lights: ['l1'],
         move: [
            250.6,
            300,
         ],
      });
      expect(updatesOf(one.ctx)).toEqual([
         {
            uuid: UUID_A,
            patches: [
               {
                  path: 'x',
                  value: 251,
                  op: 'set',
               },
               {
                  path: 'y',
                  value: 300,
                  op: 'set',
               },
            ],
         },
      ]);
      /** @type {Awaited<ReturnType<typeof run>>} The run that names two lights. */
      const two = await run({
         lights: [
            'l1',
            'l2',
         ],
         move: [
            250,
            300,
         ],
      });
      expect(two.error?.code).toBe('EDIT_INVALID');
      expectNoWrite(two.ctx);
   });

   it('move with fewer than two numbers is EDIT_INVALID and writes nothing', async () => {
      for (const move of [
         [250],
         [],
      ]) {
         /** @type {Awaited<ReturnType<typeof run>>} The run with a short move. */
         const short = await run({
            lights: ['l1'],
            move,
         });
         expect(short.error?.code).toBe('EDIT_INVALID');
         expect(short.error?.message).toContain('give move as two numbers, x and y');
         expectNoWrite(short.ctx);
      }
   });

   it('delete deletes the selected lights in one call and takes no other change', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The deleting run. */
      const deleting = await run({
         lights: [
            'l1',
            'l2',
         ],
         delete: true,
         reason: 'MOCK_REASON',
      });
      expect(deleting.ctx.core.deleteDocuments).toHaveBeenCalledTimes(1);
      expect(deleting.ctx.core.deleteDocuments).toHaveBeenCalledWith({
         uuids: [
            UUID_A,
            UUID_B,
         ],
         reason: 'MOCK_REASON',
      });
      expect(deleting.ctx.core.updateDocuments).not.toHaveBeenCalled();
      expect(deleting.result).toEqual({
         matched: 2,
         changed: 0,
         deleted: 2,
         failures: [],
      });
      /** @type {Awaited<ReturnType<typeof run>>} The run that also switches the lights. */
      const mixed = await run({
         lights: ['l1'],
         delete: true,
         turn: 'off',
      });
      expect(mixed.error?.code).toBe('EDIT_INVALID');
      expectNoWrite(mixed.ctx);
   });

   it('unknown lights are failures and the rest are edited', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, result } = await run({
         lights: [
            'l1',
            'l9',
            'NOTALIGHT000001',
         ],
         turn: 'off',
      });
      expect(result.failures).toEqual([
         {
            light: 'l9',
            code: 'LIGHT_NOT_FOUND',
            text: 'no light "l9"',
         },
         {
            light: 'NOTALIGHT000001',
            code: 'LIGHT_NOT_FOUND',
            text: 'no light "NOTALIGHT000001"',
         },
      ]);
      expect(result.matched).toBe(1);
      expect(updatesOf(ctx).map((update) => update.uuid)).toEqual([UUID_A]);
   });

   it('a light named twice is edited once', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run that names light a by number and by id. */
      const { ctx, result } = await run({
         lights: [
            'l1',
            'LIGHTAAAAAAAAAAA',
         ],
         turn: 'off',
      });
      expect(updatesOf(ctx).map((update) => update.uuid)).toEqual([UUID_A]);
      expect(result.matched).toBe(1);
   });

   it('refuses both lights and where, or neither, with SELECTION_INVALID', async () => {
      for (const args of [
         {
            lights: ['l1'],
            where: ['state=on'],
            turn: 'off',
         },
         { turn: 'off' },
         {
            lights: [],
            where: [],
            turn: 'off',
         },
      ]) {
         /** @type {Awaited<ReturnType<typeof run>>} The run. */
         const { ctx, error } = await run(args);
         expect(error?.code).toBe('SELECTION_INVALID');
         expectNoWrite(ctx);
      }
   });

   it('refuses a call with no change with EDIT_INVALID', async () => {
      /** @type {Awaited<ReturnType<typeof run>>} The run. */
      const { ctx, error } = await run({ lights: ['l1'] });
      expect(error?.code).toBe('EDIT_INVALID');
      expectNoWrite(ctx);
   });

   it('an approval denial passes through', async () => {
      /** @type {object} The scene the handler reads. */
      const scene = threeLevelOneLights();
      /** @type {ReturnType<typeof makeCtx>} The handler context, writes mocked. */
      const ctx = makeCtx(scene);
      /** @type {Error & { code: string }} The denial Wiretap's approval throws. */
      const denial = Object.assign(new Error('APPROVAL_DENIED: the GM denied the change'), { code: 'APPROVAL_DENIED' });
      ctx.core.updateDocuments.mockRejectedValueOnce(denial);
      await expect(editLightsHandler({
         lights: ['l1'],
         turn: 'off',
      }, ctx, makeDeps(scene))).rejects.toBe(denial);
   });
});
