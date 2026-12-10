import { test, expect } from '@playwright/test';
import { login } from './fixtures.js';
import { approvalWindow, clickApproval, createWindowWall, readEnvironment, readLights } from './lights.js';
import { callTool, connectMcp } from './mcp.js';
import { startWiretapSidecar, stopWiretapSidecar } from './sidecar.js';
import { E2E_SCENE_PREFIX, createTestScene, deleteRecordedScenes } from './scenes.js';
import {
   enableModules,
   recordWorldState,
   restoreWorldState,
   setSetting,
   useAgentEndpoint,
   useHumanEndpoint,
} from './worldState.js';

/** @type {number} The longest wait inside an already-loaded page or on the loopback sidecar, in milliseconds. */
const POLL_MS = 1000;

/** @type {string} The reason every Ask call gives, shown in the approval window. */
const REASON = 'MOCK_REASON';

/** @type {number} The approval window's Approve this request button. */
const APPROVE = 0;

/** @type {number} The approval window's Deny button. */
const DENY = 2;

/** @type {import('node:child_process').ChildProcess | undefined} Wiretap's e2e sidecar of this spec file. */
let sidecar;
test.beforeAll(async () => {
   sidecar = await startWiretapSidecar();
});
test.afterAll(async () => {
   await stopWiretapSidecar(sidecar);
});

/** @type {import('@modelcontextprotocol/sdk/client/index.js').Client | undefined} The running test's MCP client. */
let client;

/** @type {string[]} The page console lines of the running test, collected from before the modules are enabled. */
let consoleLines = [];

/**
 * Answer the approval window that a started tool call waits on, then wait for the call. The window must show within
 * the poll limit; `checkWindow` runs before the click. When anything fails before the click, the window is denied so
 * the call is not left waiting.
 * @param {import('@playwright/test').Page} page - The logged-in GM page on a human endpoint.
 * @param {Promise<Awaited<ReturnType<typeof callTool>>>} pending - The started call.
 * @param {number} button - `APPROVE` or `DENY`.
 * @param {(window: import('@playwright/test').Locator) => Promise<void>} [checkWindow] - Assertions on the open window.
 * @returns {Promise<Awaited<ReturnType<typeof callTool>>>} The call's result.
 * @throws {Error} When the window does not show, a window check fails or the call rejects.
 */
async function answerWindow(page, pending, button, checkWindow) {
   // A failed assertion below must not leave the call's rejection unobserved; the call itself is awaited below.
   pending.catch(() => undefined);
   /** @type {boolean} True once the answer click starts, so the finally block never answers twice. */
   let answered = false;
   try {
      await expect(approvalWindow(page)).toHaveCount(1, { timeout: POLL_MS });
      if (checkWindow) {
         await checkWindow(approvalWindow(page));
      }
      answered = true;
      await clickApproval(page, button);
      return await pending;
   } finally {
      if (!answered) {
         // The test's own error is the reported failure, so a failing clean-up here is not allowed to replace it.
         try {
            if ((await approvalWindow(page).count()) > 0) {
               await clickApproval(page, DENY);
            }
         } catch {
            // The window is already gone or the page is closing; the call ends with its own time limit.
         }
      }
   }
}

/** @type {string[]} The shipped light presets, in their stored order. */
const SHIPPED_LIGHTS = [
   'torch',
   'candle',
   'lamp',
   'brazier',
   'campfire',
   'fire',
   'magical',
   'generic',
   'daylight',
];

/**
 * @typedef {object} ThreeTorches
 * @property {Awaited<ReturnType<typeof createTestScene>>} scene - The test scene.
 * @property {string[]} where - The `find_lights` filter of the region.
 * @property {string[]} inside - The ids of the two lights inside the region.
 * @property {string} outside - The id of the light outside the region.
 */

/**
 * Place three torches on a test scene through the agent endpoint with `mapChanges` allowed: two inside the region
 * `[sx, sy, 400, 400]` and one outside it.
 * @param {import('@playwright/test').Page} page - The logged-in GM page on an agent endpoint.
 * @param {string} label - The scene name's label.
 * @returns {Promise<ThreeTorches>} The scene, the region filter and the ids of the lights inside and outside it.
 * @throws {Error} When the placement fails.
 */
async function placeThreeTorches(page, label) {
   await setSetting(page, 'wiretap', 'mapChanges', 'allow');
   /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
   const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + label });
   /** @type {number} The scene rectangle's left edge on the canvas. */
   const sx = scene.sceneX;
   /** @type {number} The scene rectangle's top edge on the canvas. */
   const sy = scene.sceneY;
   /** @type {Awaited<ReturnType<typeof callTool>>} The placement. */
   const placed = await callTool(client, 'wiretap-lumen__place_lights', {
      scene: scene.id,
      lights: [
         {
            at: [
               sx + 100,
               sy + 100,
            ],
            preset: 'torch',
         },
         {
            at: [
               sx + 300,
               sy + 300,
            ],
            preset: 'torch',
         },
         {
            at: [
               sx + 700,
               sy + 600,
            ],
            preset: 'torch',
         },
      ],
   });
   expect(placed.isError, placed.text).toBe(false);
   return {
      scene,
      where: ['region=' + sx + ',' + sy + ',400,400'],
      inside: placed.json.lights.slice(0, 2).map((light) => light.id),
      outside: placed.json.lights[2].id,
   };
}

test.describe('wiretap-lumen lights', () => {
   test.beforeEach(async ({ page }) => {
      consoleLines = [];
      page.on('console', (message) => consoleLines.push(message.text()));
      await login(page);
      // A run that died mid-test left its prior values recorded; put them back first.
      await restoreWorldState(page);
      await recordWorldState(page);
      expect(
         await page.evaluate(() => game.modules.get('wiretap-lumen') !== undefined),
         "Foundry started before wiretap-lumen's module.json existed, or before Wiretap 0.0.2; restart Foundry once",
      ).toBe(true);
      await enableModules(page);
      await setSetting(page, 'wiretap', 'allowedPluginModules', 'wiretap-lumen');
      await useAgentEndpoint(page);
      client = await connectMcp();
      await expect
         .poll(async () => (await client.listTools()).tools.map((tool) => tool.name), { timeout: POLL_MS })
         .toContain('wiretap-lumen__place_lights');
   });

   test.afterEach(async ({ page }) => {
      try {
         await client?.close();
         client = undefined;
         await deleteRecordedScenes(page);
      } finally {
         await restoreWorldState(page);
      }
   });

   test('registers the five lumen tools and the guide skill with no registry warning', async () => {
      /** @type {string[]} The tool names the session lists. */
      const names = (await client.listTools()).tools.map((tool) => tool.name);
      expect(names).toEqual(expect.arrayContaining([
         'wiretap-lumen__place_lights',
         'wiretap-lumen__find_lights',
         'wiretap-lumen__edit_lights',
         'wiretap-lumen__set_mood',
         'wiretap-lumen__save_preset',
      ]));
      /** @type {Awaited<ReturnType<typeof callTool>>} The skill listing. */
      const listing = await callTool(client, 'read_skill', {});
      expect((listing.json?.skills ?? []).map((entry) => entry[0])).toContain('wiretap-lumen__lumen');
      expect(consoleLines.filter((line) => line.includes('registry warning for "wiretap-lumen__'))).toEqual([]);
   });

   test('places every shipped preset and a light with no preset', async ({ page }) => {
      await setSetting(page, 'wiretap', 'mapChanges', 'allow');
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Presets' });
      /** @type {string} The scene's first level id. */
      const level = scene.levelIds[0];
      /** @type {Awaited<ReturnType<typeof callTool>>} The placement. */
      const placed = await callTool(client, 'wiretap-lumen__place_lights', {
         scene: scene.id,
         lights: [
            ...SHIPPED_LIGHTS.map((preset, i) => ({
               at: [
                  scene.sceneX + 100 * (i + 1),
                  scene.sceneY + 100,
               ],
               preset,
            })),
            {
               at: [
                  scene.sceneX + 500,
                  scene.sceneY + 500,
               ],
               fields: [
                  'bright=2',
                  'dim=3',
                  'color=#3366ff',
               ],
            },
         ],
      });
      expect(placed.isError, placed.text).toBe(false);
      expect(placed.json.lights.map((light) => light.number)).toEqual(
         Array.from({ length: 10 }, (unused, i) => 'l' + (i + 1)),
      );
      /** @type {Awaited<ReturnType<typeof readLights>>} The scene's lights. */
      const lights = await readLights(page, scene.id);
      expect(lights).toHaveLength(10);
      /** @type {Awaited<ReturnType<typeof readLights>>[number]} The light placed from the torch preset. */
      const torch = lights.find((light) => light.id === placed.json.lights[0].id);
      expect(torch.flag).toBe('torch');
      expect(torch.config).toMatchObject({
         bright: 20,
         dim: 40,
         color: '#ff9329',
         animation: { type: 'torch' },
      });
      /** @type {Awaited<ReturnType<typeof readLights>>[number]} The light with no preset. */
      const plain = lights.find((light) => light.id === placed.json.lights[9].id);
      expect(plain.flag).toBeUndefined();
      expect(plain.config).toMatchObject({
         bright: 10,
         dim: 15,
      });
      for (const light of lights) {
         expect(light.levels).toEqual([level]);
         expect(light.elevation).toBe(0);
      }
   });

   test('window daylight from a window wall and from a segment', async ({ page }) => {
      await setSetting(page, 'wiretap', 'mapChanges', 'allow');
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Window' });
      /** @type {number} The scene rectangle's left edge on the canvas. */
      const sx = scene.sceneX;
      /** @type {number} The scene rectangle's top edge on the canvas. */
      const sy = scene.sceneY;
      await createWindowWall(page, scene.id, {
         c: [
            sx + 100,
            sy + 300,
            sx + 300,
            sy + 300,
         ],
         dir: 1,
         move: 20,
         light: 10,
         levels: [scene.levelIds[0]],
      });
      /** @type {Awaited<ReturnType<typeof callTool>>} The placement. */
      const placed = await callTool(client, 'wiretap-lumen__place_lights', {
         scene: scene.id,
         lights: [
            { wall: 'w1' },
            {
               window: [
                  sx + 500,
                  sy + 300,
                  sx + 700,
                  sy + 300,
               ],
               at: [
                  sx + 600,
                  sy + 250,
               ],
            },
         ],
      });
      expect(placed.isError, placed.text).toBe(false);
      /** @type {Awaited<ReturnType<typeof readLights>>} The scene's lights. */
      const lights = await readLights(page, scene.id);
      /** @type {Awaited<ReturnType<typeof readLights>>[number]} The light of the window wall. */
      const fromWall = lights.find((light) => light.id === placed.json.lights[0].id);
      expect(fromWall).toMatchObject({
         x: sx + 200,
         y: sy + 300,
         rotation: 0,
         flag: 'daylight',
         config: {
            angle: 120,
            dim: 15,
            darkness: { max: 0.5 },
         },
      });
      /** @type {Awaited<ReturnType<typeof readLights>>[number]} The light of the given segment. */
      const fromSegment = lights.find((light) => light.id === placed.json.lights[1].id);
      expect(fromSegment.rotation).toBe(180);
   });

   test('a window wall that blocks light is refused and creates nothing', async ({ page }) => {
      await setSetting(page, 'wiretap', 'mapChanges', 'allow');
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Solid' });
      await createWindowWall(page, scene.id, {
         c: [
            scene.sceneX + 100,
            scene.sceneY + 300,
            scene.sceneX + 300,
            scene.sceneY + 300,
         ],
         dir: 1,
         move: 20,
         light: 20,
         levels: [scene.levelIds[0]],
      });
      /** @type {Awaited<ReturnType<typeof callTool>>} The refused placement. */
      const placed = await callTool(client, 'wiretap-lumen__place_lights', {
         scene: scene.id,
         lights: [{ wall: 'w1' }],
      });
      expect(placed.isError).toBe(true);
      expect(placed.text).toContain('WALL_NOT_WINDOW');
      expect(await readLights(page, scene.id)).toEqual([]);
   });

   test('finds lights in an area and switches them off with Ask', async ({ page }) => {
      /** @type {Awaited<ReturnType<typeof placeThreeTorches>>} The placed torches. */
      const placed = await placeThreeTorches(page, 'Find');
      /** @type {Awaited<ReturnType<typeof callTool>>} The lights in the region. */
      const found = await callTool(client, 'wiretap-lumen__find_lights', {
         scene: placed.scene.id,
         where: placed.where,
      });
      expect(found.isError, found.text).toBe(false);
      expect(found.json.rows).toHaveLength(2);
      // An agent endpoint asks the MCP client; only a human endpoint opens the approval window.
      await useHumanEndpoint(page);
      await setSetting(page, 'wiretap', 'mapChanges', 'ask');
      /** @type {Awaited<ReturnType<typeof callTool>>} The edit, answered with Approve this request. */
      const edited = await answerWindow(
         page,
         callTool(client, 'wiretap-lumen__edit_lights', {
            scene: placed.scene.id,
            where: placed.where,
            turn: 'off',
            reason: REASON,
         }),
         APPROVE,
         async (window) => {
            await expect(window.locator('[data-row="maps.change"] .wiretap-approval__count')).toHaveText('2', {
               timeout: POLL_MS,
            });
         },
      );
      expect(edited.json, edited.text).toEqual({
         matched: 2,
         changed: 2,
         deleted: 0,
         failures: [],
      });
      /** @type {Awaited<ReturnType<typeof readLights>>} The scene's lights. */
      const lights = await readLights(page, placed.scene.id);
      for (const id of placed.inside) {
         expect(lights.find((light) => light.id === id).hidden).toBe(true);
      }
      expect(lights.find((light) => light.id === placed.outside).hidden).toBe(false);
   });

   test('a denied edit changes nothing', async ({ page }) => {
      /** @type {Awaited<ReturnType<typeof placeThreeTorches>>} The placed torches. */
      const placed = await placeThreeTorches(page, 'Deny');
      await useHumanEndpoint(page);
      await setSetting(page, 'wiretap', 'mapChanges', 'ask');
      /** @type {Awaited<ReturnType<typeof callTool>>} The edit, answered with Deny. */
      const edited = await answerWindow(
         page,
         callTool(client, 'wiretap-lumen__edit_lights', {
            scene: placed.scene.id,
            where: placed.where,
            turn: 'off',
            reason: REASON,
         }),
         DENY,
      );
      expect(edited.isError).toBe(true);
      expect(edited.text).toContain('APPROVAL_DENIED');
      expect((await readLights(page, placed.scene.id)).filter((light) => light.hidden)).toEqual([]);
   });

   test('sets a mood', async ({ page }) => {
      await setSetting(page, 'wiretap', 'mapChanges', 'allow');
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Mood' });
      /** @type {Awaited<ReturnType<typeof callTool>>} The mood call. */
      const set = await callTool(client, 'wiretap-lumen__set_mood', {
         scene: scene.id,
         mood: 'cave',
      });
      expect(set.isError, set.text).toBe(false);
      /** @type {object} The scene's environment. */
      const environment = await readEnvironment(page, scene.id);
      expect(environment).toMatchObject({
         darknessLevel: 0.9,
         dark: {
            hue: 0.0833,
            shadows: 0.5,
         },
         globalLight: { enabled: false },
      });
   });
});
