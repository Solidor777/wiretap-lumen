/**
 * Page-side readers and writers of the documents the lumen e2e compares: the lights and environment of a scene, the
 * presets setting, the window walls a light can be placed from, and Wiretap's approval window.
 */

/** @type {string} The flag scope of this module, the marker of a light placed from a preset. */
const FLAG = 'wiretap-lumen';

/** @type {string} The selector of Wiretap's approval window root element. */
const APPROVAL_WINDOW = '.wiretap-write-approval';

/**
 * @type {string} The selector of the approval window's three buttons, in order: approve this request, approve for this
 * turn, deny.
 */
const APPROVAL_BUTTONS = APPROVAL_WINDOW + ' .wiretap-approval__buttons button';

/** @type {number} The longest a click on the approval window may wait, in milliseconds. */
const CLICK_MS = 1000;

/**
 * @typedef {object} LightRow
 * @property {string} id - The light id.
 * @property {number} x - The light's x in scene coordinates.
 * @property {number} y - The light's y in scene coordinates.
 * @property {number} elevation - The light's elevation.
 * @property {string[]} levels - The light's level ids, sorted.
 * @property {number} rotation - The light's rotation in degrees.
 * @property {boolean} hidden - True when the light is off.
 * @property {object} config - The light's config as plain data.
 * @property {string | undefined} flag - The preset name this module's flag holds, when the light carries it.
 */

/**
 * Read the lights of a scene.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene whose lights are read.
 * @returns {Promise<LightRow[]>} Every light, in collection order, with the fields the tests compare.
 */
export async function readLights(page, sceneId) {
   return page.evaluate(
      ({ id, scope }) =>
         game.scenes.get(id).lights.map((light) => ({
            id: light.id,
            x: light.x,
            y: light.y,
            elevation: light.elevation,
            levels: [...light.levels].sort(),
            rotation: light.rotation,
            hidden: light.hidden,
            config: light.config.toObject(),
            flag: light.flags?.[scope]?.preset,
         })),
      {
         id: sceneId,
         scope: FLAG,
      },
   );
}

/**
 * Create a wall that blocks sight and sound normally (sense type 20, `CONST.EDGE_SENSE_TYPES.NORMAL`,
 * FV/common/constants.mjs:1460), with the given ends, direction, movement and light restriction.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene that receives the wall.
 * @param {object} wall - The wall to create.
 * @param {number[]} wall.c - The wall's two end points, in scene coordinates.
 * @param {number} wall.dir - The edge direction (`CONST.EDGE_DIRECTIONS`: 0 both sides, 1 left, 2 right).
 * @param {number} wall.move - The movement restriction.
 * @param {number} wall.light - The light restriction.
 * @param {string[]} wall.levels - The level ids the wall is on.
 * @returns {Promise<string>} The id of the created wall.
 */
export async function createWindowWall(page, sceneId, { c, dir, move, light, levels }) {
   return page.evaluate(
      async ({ id, data }) => {
         /** @type {WallDocument[]} The created wall. */
         const created = await game.scenes.get(id).createEmbeddedDocuments('Wall', [data]);
         return created[0].id;
      },
      {
         id: sceneId,
         data: {
            c,
            dir,
            move,
            light,
            levels,
            sight: 20,
            sound: 20,
         },
      },
   );
}

/**
 * Read the environment of a scene.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @param {string} sceneId - The id of the scene whose environment is read.
 * @returns {Promise<object>} The scene's `environment` as plain data.
 */
export async function readEnvironment(page, sceneId) {
   return page.evaluate((id) => game.scenes.get(id).toObject().environment, sceneId);
}

/**
 * Read this module's presets setting.
 * @param {import('@playwright/test').Page} page - The logged-in GM page, with this module active.
 * @returns {Promise<object>} The stored presets as plain data.
 */
export async function readPresetSetting(page) {
   return page.evaluate(() => foundry.utils.deepClone(game.settings.get('wiretap-lumen', 'presets')));
}

/**
 * The locator of Wiretap's approval window.
 * @param {import('@playwright/test').Page} page - The logged-in GM page.
 * @returns {import('@playwright/test').Locator} The approval window's root element.
 */
export function approvalWindow(page) {
   return page.locator(APPROVAL_WINDOW);
}

/**
 * Click one of the approval window's buttons.
 * @param {import('@playwright/test').Page} page - The logged-in GM page, with the approval window open.
 * @param {number} index - The button: 0 approves this request, 1 approves for this turn, 2 denies.
 * @returns {Promise<void>} Resolves once the button is clicked.
 */
export async function clickApproval(page, index) {
   await page.locator(APPROVAL_BUTTONS).nth(index).click({ timeout: CLICK_MS });
}
