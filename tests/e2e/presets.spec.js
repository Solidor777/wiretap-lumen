import { test, expect } from '@playwright/test';
import { login } from './fixtures.js';
import { approvalWindow, clickApproval, readLights, readPresetSetting } from './lights.js';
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

/** @type {string} The selector of the preset editor window. */
const EDITOR = '#wiretap-lumen-presets';

/**
 * Read the stored `dim` of the torch preset.
 * @param {import('@playwright/test').Page} page - The logged-in GM page, with this module active.
 * @returns {Promise<number>} The torch's dim radius in grid spaces.
 */
async function torchDim(page) {
   return (await readPresetSetting(page)).light.find((preset) => preset.name === 'torch').fields.dim;
}

test.describe('wiretap-lumen presets', () => {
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

   test('saves a new preset after the GM approves it and places a light from it', async ({ page }) => {
      // An agent endpoint asks the MCP client; only a human endpoint opens the approval window.
      await useHumanEndpoint(page);
      await setSetting(page, 'wiretap', 'worldChanges', 'ask');
      /** @type {Awaited<ReturnType<typeof callTool>>} The save, answered with Approve this request. */
      const saved = await answerWindow(
         page,
         callTool(client, 'wiretap-lumen__save_preset', {
            kind: 'light',
            name: 'e2e glow',
            fields: [
               'bright=2',
               'dim=4',
               'color=#3366ff',
            ],
            reason: REASON,
         }),
         APPROVE,
         async (window) => {
            /** @type {import('@playwright/test').Locator} The World changes row. */
            const row = window.locator('[data-row="world.change"]');
            await expect(row).toContainText('e2e glow', { timeout: POLL_MS });
            await expect(row).toContainText('Light preset', { timeout: POLL_MS });
         },
      );
      expect(saved.json, saved.text).toEqual({
         kind: 'light',
         name: 'e2e glow',
         created: true,
         changed: [
            'bright',
            'dim',
            'color',
         ],
      });
      expect((await readPresetSetting(page)).light.at(-1).name).toBe('e2e glow');
      await useAgentEndpoint(page);
      await setSetting(page, 'wiretap', 'mapChanges', 'allow');
      /** @type {Awaited<ReturnType<typeof createTestScene>>} The test scene. */
      const scene = await createTestScene(page, { name: E2E_SCENE_PREFIX + 'Saved preset' });
      /** @type {Awaited<ReturnType<typeof callTool>>} The placement from the saved preset. */
      const placed = await callTool(client, 'wiretap-lumen__place_lights', {
         scene: scene.id,
         lights: [
            {
               at: [
                  scene.sceneX + 100,
                  scene.sceneY + 100,
               ],
               preset: 'e2e glow',
            },
         ],
      });
      expect(placed.isError, placed.text).toBe(false);
      /** @type {Awaited<ReturnType<typeof readLights>>} The scene's lights. */
      const lights = await readLights(page, scene.id);
      expect(lights).toHaveLength(1);
      expect(lights[0].flag).toBe('e2e glow');
      expect(lights[0].config.dim).toBe(20);
   });

   test('a denied change to a shipped preset writes nothing', async ({ page }) => {
      await useHumanEndpoint(page);
      await setSetting(page, 'wiretap', 'worldChanges', 'ask');
      /** @type {Awaited<ReturnType<typeof callTool>>} The save, answered with Deny. */
      const saved = await answerWindow(
         page,
         callTool(client, 'wiretap-lumen__save_preset', {
            kind: 'light',
            name: 'torch',
            fields: ['dim=9'],
            reason: REASON,
         }),
         DENY,
      );
      expect(saved.isError).toBe(true);
      expect(saved.text).toContain('APPROVAL_DENIED');
      expect(await torchDim(page)).toBe(8);
   });

   test('an approved change to a shipped preset is stored', async ({ page }) => {
      await useHumanEndpoint(page);
      await setSetting(page, 'wiretap', 'worldChanges', 'ask');
      /** @type {Awaited<ReturnType<typeof callTool>>} The save, answered with Approve this request. */
      const saved = await answerWindow(
         page,
         callTool(client, 'wiretap-lumen__save_preset', {
            kind: 'light',
            name: 'torch',
            fields: ['dim=9'],
            reason: REASON,
         }),
         APPROVE,
         async (window) => {
            /** @type {import('@playwright/test').Locator} The World changes row. */
            const row = window.locator('[data-row="world.change"]');
            await expect(row).toContainText('torch', { timeout: POLL_MS });
            await expect(row).toContainText('Light preset', { timeout: POLL_MS });
            await expect(window.locator('.wiretap-approval__detail')).toHaveText('Changes: dim=9', {
               timeout: POLL_MS,
            });
         },
      );
      expect(saved.json, saved.text).toEqual({
         kind: 'light',
         name: 'torch',
         created: false,
         changed: ['dim'],
      });
      expect(await torchDim(page)).toBe(9);
   });

   test('the preset editor saves and resets a preset', async ({ page }) => {
      await page.evaluate(() => new (game.settings.menus.get('wiretap-lumen.presetEditor').type)().render({
         force: true,
      }));
      /** @type {import('@playwright/test').Locator} The editor window. */
      const editor = page.locator(EDITOR);
      await expect(editor).toBeVisible({ timeout: POLL_MS });
      await editor.locator('[data-action="select"][data-name="torch"]').click({ timeout: POLL_MS });
      await editor.locator('input[name="dim"]').fill('9', { timeout: POLL_MS });
      await editor.locator('[data-action="save"]').click({ timeout: POLL_MS });
      await expect.poll(() => torchDim(page), { timeout: POLL_MS }).toBe(9);
      await editor.locator('[data-action="reset"]').click({ timeout: POLL_MS });
      await expect.poll(() => torchDim(page), { timeout: POLL_MS }).toBe(8);
      await page.evaluate((id) => foundry.applications.instances.get(id).close(), EDITOR.slice(1));
      await expect(editor).toHaveCount(0, { timeout: POLL_MS });
   });
});
