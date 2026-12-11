import { describe, it, expect, vi } from 'vitest';
import { placeLightsHandler } from '~/tools/placeLights.js';
import { shippedPresets } from '~/presets/shipped.js';

/**
 * The id of the fake scene.
 * @type {string}
 */
const SCENE_ID = 'SCENE00000000001';

/**
 * The uuid of the fake scene.
 * @type {string}
 */
const SCENE_UUID = `Scene.${SCENE_ID}`;

/**
 * The id of the fake level.
 * @type {string}
 */
const LEVEL_ID = 'LEVEL0000000001';

/**
 * The id of the window wall the fake scene holds.
 * @type {string}
 */
const WALL_ID = 'WALL000000000001';

/**
 * The wall view numbers the fake core returns.
 * @type {{ label: string, id: string }[]}
 */
const WALL_NUMBERS = [
   {
      label: 'w1',
      id: WALL_ID,
   },
];

/**
 * The id the fake createDocuments gives the created light at an index.
 * @param {number} index - The index of the light in the call's data.
 * @returns {string} A 16-character id.
 */
function lightId(index) {
   return `LIGHT${String(index + 1).padStart(11, '0')}`;
}

/**
 * The id of the light the GM placed by hand before the call; the fake scene holds it.
 * @type {string}
 */
const GM_LIGHT_ID = 'GMLIGHT000000001';

/**
 * The light view numbers the fake core returns, in Foundry's creation order: the GM's light is l1, so the first five
 * created ids are l2 to l6. A handler that reports numbers by position instead of looking each created id up reports
 * the GM's l1.
 * @type {{ label: string, id: string }[]}
 */
const LIGHT_NUMBERS = [
   {
      label: 'l1',
      id: GM_LIGHT_ID,
   },
   ...[
      0,
      1,
      2,
      3,
      4,
   ].map((index) => ({
      label: `l${index + 2}`,
      id: lightId(index),
   })),
];

/**
 * Build a fake wall document along y = 100 from x = 100 to x = 300.
 * @param {object} [changes] - Fields that replace the defaults (dir 1, move 20, light 10).
 * @returns {object} A wall document with ends, direction and sense types.
 */
function makeWall(changes = {}) {
   return {
      id: WALL_ID,
      c: [
         100,
         100,
         300,
         100,
      ],
      dir: 1,
      move: 20,
      light: 10,
      ...changes,
   };
}

/**
 * Build the fake scene, level, deps and ctx of one test.
 * @param {object} [options] - What differs from the defaults.
 * @param {number} [options.distance] - The scene's grid distance; 5 by default.
 * @param {object} [options.wall] - Fields that replace the window wall's defaults.
 * @returns {{ scene: object, deps: object, ctx: object }} The fakes.
 */
function setup({ distance = 5, wall = {} } = {}) {
   /** @type {object} The fake scene. */
   const scene = {
      id: SCENE_ID,
      uuid: SCENE_UUID,
      grid: {
         size: 100,
         distance,
      },
      walls: new Map([
         [
            WALL_ID,
            makeWall(wall),
         ],
      ]),
      lights: new Map([
         [
            GM_LIGHT_ID,
            { id: GM_LIGHT_ID },
         ],
      ]),
   };
   /** @type {object} The fake level. */
   const level = {
      id: LEVEL_ID,
      elevation: { base: 0 },
   };
   /** @type {object} The Foundry reads the handler takes. */
   const deps = {
      resolveScene: () => scene,
      resolveLevel: () => level,
      readPresets: () => shippedPresets(),
      animationTypes: () => [
         'torch',
         'flame',
         'pulse',
      ],
   };
   /** @type {object} The fake tool context. */
   const ctx = {
      core: {
         createDocuments: vi.fn(async ({ data }) => data.map((_, index) => ({
            uuid: `${SCENE_UUID}.AmbientLight.${lightId(index)}`,
            name: '',
            type: 'base',
         }))),
         viewNumbers: vi.fn(async (sceneId, levelId, kind) => (kind === 'walls' ? WALL_NUMBERS : LIGHT_NUMBERS)),
      },
      signal: new AbortController().signal,
   };
   return {
      scene,
      deps,
      ctx,
   };
}

/**
 * Run place_lights on fresh fakes and return the data of its one createDocuments call.
 * @param {object} args - The tool arguments.
 * @param {object} [options] - What differs from the default fakes, as setup takes it.
 * @returns {Promise<object[]>} The data items passed to createDocuments.
 */
async function placedData(args, options) {
   /** @type {{ deps: object, ctx: object }} The fakes. */
   const { deps, ctx } = setup(options);
   await placeLightsHandler(args, ctx, deps);
   expect(ctx.core.createDocuments).toHaveBeenCalledTimes(1);
   return ctx.core.createDocuments.mock.calls[0][0].data;
}

/**
 * Run place_lights on fresh fakes, expect a refusal and check that nothing was created.
 * @param {object} args - The tool arguments.
 * @param {object} [options] - What differs from the default fakes, as setup takes it.
 * @returns {Promise<Error & { code?: string }>} The error the handler threw.
 * @throws {Error} When the call does not refuse.
 */
async function refusal(args, options) {
   /** @type {{ deps: object, ctx: object }} The fakes. */
   const { deps, ctx } = setup(options);
   /** @type {(Error & { code?: string }) | undefined} The refusal caught. */
   let error;
   try {
      await placeLightsHandler(args, ctx, deps);
   } catch (caught) {
      error = caught;
   }
   if (!error) {
      throw new Error('expected a refusal');
   }
   expect(ctx.core.createDocuments).not.toHaveBeenCalled();
   return error;
}

describe('place_lights', () => {
   it('places a torch from its preset with the preset flag', async () => {
      /** @type {{ deps: object, ctx: object }} The fakes. */
      const { deps, ctx } = setup();
      /** @type {object} The tool result. */
      const result = await placeLightsHandler({
         lights: [
            {
               at: [
                  500.4,
                  399.6,
               ],
               preset: 'torch',
            },
         ],
      }, ctx, deps);
      expect(ctx.core.createDocuments).toHaveBeenCalledTimes(1);
      expect(ctx.core.createDocuments.mock.calls[0][0]).toEqual({
         documentName: 'AmbientLight',
         parentUuid: SCENE_UUID,
         data: [
            {
               x: 500,
               y: 400,
               elevation: 0,
               levels: [LEVEL_ID],
               rotation: 0,
               hidden: false,
               config: {
                  bright: 20,
                  dim: 40,
                  color: '#ff9329',
                  alpha: 0.4,
                  angle: 360,
                  animation: {
                     type: 'torch',
                     speed: 5,
                     intensity: 5,
                  },
                  darkness: {
                     min: 0,
                     max: 1,
                  },
               },
               flags: { 'wiretap-lumen': { preset: 'torch' } },
            },
         ],
      });
      expect(ctx.core.viewNumbers).toHaveBeenCalledWith(SCENE_ID, LEVEL_ID, 'lights');
      expect(result).toEqual({
         lights: [
            {
               id: lightId(0),
               number: 'l2',
            },
         ],
      });
   });

   it('fields override the preset', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               preset: 'torch',
               fields: [
                  'dim=10',
                  'color=#00ff00',
               ],
            },
         ],
      });
      expect(data[0].config.dim).toBe(50);
      expect(data[0].config.color).toBe('#00ff00');
   });

   it('a light with no preset takes Foundry defaults for unset fields and carries no flag', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               fields: [
                  'bright=2',
                  'dim=3',
                  'color=#3366ff',
                  'animation.type=pulse',
               ],
            },
         ],
      });
      expect(data[0].config).toEqual({
         bright: 10,
         dim: 15,
         color: '#3366ff',
         alpha: 0.5,
         angle: 360,
         animation: {
            type: 'pulse',
            speed: 5,
            intensity: 5,
         },
         darkness: {
            min: 0,
            max: 1,
         },
      });
      expect('flags' in data[0]).toBe(false);
   });

   it('radii scale with the scene grid distance', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               preset: 'torch',
            },
         ],
      }, { distance: 1.5 });
      expect(data[0].config.bright).toBe(6);
      expect(data[0].config.dim).toBe(12);
   });

   it('hidden places the light off', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               preset: 'torch',
               hidden: true,
            },
         ],
      });
      expect(data[0].hidden).toBe(true);
   });

   it('rotation places a cone facing its way', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               at: [
                  100,
                  100,
               ],
               preset: 'daylight',
               fields: ['rotation=45'],
            },
         ],
      });
      expect(data[0].rotation).toBe(45);
   });

   it('a window wall named by view number gives a daylight cone facing the room', async () => {
      /** @type {{ deps: object, ctx: object }} The fakes. */
      const { deps, ctx } = setup();
      await placeLightsHandler({ lights: [{ wall: 'w1' }] }, ctx, deps);
      expect(ctx.core.viewNumbers).toHaveBeenCalledWith(SCENE_ID, LEVEL_ID, 'walls');
      /** @type {object} The created light. */
      const light = ctx.core.createDocuments.mock.calls[0][0].data[0];
      expect(light.x).toBe(200);
      expect(light.y).toBe(100);
      expect(light.rotation).toBe(0);
      expect(light.config).toEqual({
         bright: 7.5,
         dim: 15,
         color: '#fff4d6',
         alpha: 0.25,
         angle: 120,
         animation: {
            type: null,
            speed: 5,
            intensity: 5,
         },
         darkness: {
            min: 0,
            max: 0.5,
         },
      });
      expect(light.flags).toEqual({ 'wiretap-lumen': { preset: 'daylight' } });
   });

   it('a wall named by id works the same', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({ lights: [{ wall: WALL_ID }] });
      expect(data[0].x).toBe(200);
      expect(data[0].y).toBe(100);
      expect(data[0].rotation).toBe(0);
      expect(data[0].config.bright).toBe(7.5);
      expect(data[0].config.dim).toBe(15);
      expect(data[0].flags).toEqual({ 'wiretap-lumen': { preset: 'daylight' } });
   });

   it('an inside point wins over a one-sided window wall', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               wall: 'w1',
               at: [
                  200,
                  50,
               ],
            },
         ],
      });
      expect(data[0].rotation).toBe(180);
   });

   it('a segment window needs no wall', async () => {
      /** @type {{ deps: object, ctx: object }} The fakes. */
      const { deps, ctx } = setup();
      await placeLightsHandler({
         lights: [
            {
               window: [
                  100,
                  100,
                  300,
                  100,
               ],
               at: [
                  200,
                  150,
               ],
            },
         ],
      }, ctx, deps);
      /** @type {object} The created light. */
      const light = ctx.core.createDocuments.mock.calls[0][0].data[0];
      expect(light.rotation).toBe(0);
      expect(light.x).toBe(200);
      expect(light.y).toBe(100);
   });

   it('window radii from fields win over the window length', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               wall: 'w1',
               fields: ['dim=6'],
            },
         ],
      });
      expect(data[0].config.dim).toBe(30);
   });

   it('a window dim from fields keeps the preset ratio of bright to dim', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               wall: 'w1',
               fields: ['dim=2'],
            },
         ],
      }, {
         wall: {
            c: [
               100,
               100,
               1100,
               100,
            ],
         },
      });
      expect(data[0].config.bright).toBe(5);
      expect(data[0].config.dim).toBe(10);
   });

   it('a window bright from fields wins over the preset ratio', async () => {
      /** @type {object[]} The created data. */
      const data = await placedData({
         lights: [
            {
               wall: 'w1',
               fields: [
                  'dim=2',
                  'bright=0.5',
               ],
            },
         ],
      });
      expect(data[0].config.bright).toBe(2.5);
      expect(data[0].config.dim).toBe(10);
   });

   it('refuses a segment with no inside point with ROOM_SIDE_NEEDED', async () => {
      /** @type {Error & { code?: string }} The refusal. */
      const error = await refusal({
         lights: [
            {
               window: [
                  100,
                  100,
                  300,
                  100,
               ],
            },
         ],
      });
      expect(error.code).toBe('ROOM_SIDE_NEEDED');
      expect(error.message).toContain('lights[0]');
   });

   it('refuses a wall that is not a window with WALL_NOT_WINDOW', async () => {
      expect((await refusal({ lights: [{ wall: 'w1' }] }, { wall: { move: 0 } })).code).toBe('WALL_NOT_WINDOW');
      expect((await refusal({ lights: [{ wall: 'w1' }] }, { wall: { light: 20 } })).code).toBe('WALL_NOT_WINDOW');
   });

   it('refuses an unknown wall with WALL_NOT_FOUND', async () => {
      expect((await refusal({ lights: [{ wall: 'w9' }] })).code).toBe('WALL_NOT_FOUND');
      expect((await refusal({ lights: [{ wall: 'NOWALL0000000001' }] })).code).toBe('WALL_NOT_FOUND');
   });

   it('refuses a wall id that is not on the chosen level with WALL_NOT_FOUND', async () => {
      /** @type {string} The id of a window wall the scene holds on another level only. */
      const otherFloorId = 'WALL000000000002';
      /** @type {{ scene: object, deps: object, ctx: object }} The fakes. */
      const { scene, deps, ctx } = setup();
      scene.walls.set(otherFloorId, makeWall({ id: otherFloorId }));
      /** @type {Error & { code?: string }} The refusal. */
      const error = await placeLightsHandler({ lights: [{ wall: otherFloorId }] }, ctx, deps).catch((caught) => caught);
      expect(error.code).toBe('WALL_NOT_FOUND');
      expect(error.message).toContain('on this level');
      expect(ctx.core.createDocuments).not.toHaveBeenCalled();
   });

   it('refuses wall and window together, a plain light without at, and a zero-length window with LIGHT_INVALID',
      async () => {
         /** @type {object[]} One light of each refused shape. */
         const lights = [
            {
               wall: 'w1',
               window: [
                  100,
                  100,
                  300,
                  100,
               ],
            },
            { preset: 'torch' },
            {
               window: [
                  100,
                  100,
                  100,
                  100,
               ],
               at: [
                  200,
                  150,
               ],
            },
         ];
         for (const light of lights) {
            /** @type {Error & { code?: string }} The refusal. */
            const error = await refusal({ lights: [light] });
            expect(error.code).toBe('LIGHT_INVALID');
            expect(error.message).toContain('lights[0]');
         }
      });

   it('refuses an empty lights list with LIGHT_INVALID', async () => {
      expect((await refusal({ lights: [] })).code).toBe('LIGHT_INVALID');
   });

   it('one bad light refuses the whole call and creates nothing', async () => {
      /** @type {Error & { code?: string }} The refusal. */
      const error = await refusal({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               preset: 'torch',
            },
            {
               at: [
                  600,
                  400,
               ],
               preset: 'nope',
            },
         ],
      });
      expect(error.code).toBe('PRESET_NOT_FOUND');
      expect(error.message).toContain('lights[1]');
   });

   it('creates every light in one createDocuments call', async () => {
      /** @type {{ deps: object, ctx: object }} The fakes. */
      const { deps, ctx } = setup();
      /** @type {object} The tool result. */
      const result = await placeLightsHandler({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               preset: 'torch',
            },
            {
               at: [
                  600,
                  400,
               ],
               preset: 'candle',
            },
            { wall: 'w1' },
         ],
      }, ctx, deps);
      expect(ctx.core.createDocuments).toHaveBeenCalledTimes(1);
      expect(ctx.core.createDocuments.mock.calls[0][0].data).toHaveLength(3);
      expect(result).toEqual({
         lights: [
            {
               id: lightId(0),
               number: 'l2',
            },
            {
               id: lightId(1),
               number: 'l3',
            },
            {
               id: lightId(2),
               number: 'l4',
            },
         ],
      });
   });

   it('passes a Foundry error from createDocuments through', async () => {
      /** @type {{ deps: object, ctx: object }} The fakes. */
      const { deps, ctx } = setup();
      ctx.core.createDocuments.mockRejectedValueOnce(Object.assign(new Error('VALIDATION_FAILED: x'), {
         code: 'VALIDATION_FAILED',
      }));
      await expect(placeLightsHandler({
         lights: [
            {
               at: [
                  500,
                  400,
               ],
               preset: 'torch',
            },
         ],
      }, ctx, deps)).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
   });
});
