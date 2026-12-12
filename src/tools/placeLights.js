import { LumenError } from '~/errors.js';
import {
   DAYLIGHT_PRESET,
   FIELDS_MAX,
   LIGHT_KIND,
   MODULE_ID,
   PLACE_LIGHTS_MAX,
   PRESET_FLAG,
   RESULT_BUDGET_BYTES,
} from '~/constants.js';
import { PLACE_FIELDS, checkRanges, parseFieldList } from '~/presets/fields.js';
import { findPreset, readPresets } from '~/presets/store.js';
import { lightValues, toConfig } from '~/lights/lightData.js';
import { isWindowWall, roomNormal, windowPlacement, windowRadii } from '~/lights/window.js';
import { resolveLevel, resolveScene } from '~/scene/target.js';

/**
 * @typedef {object} PlaceLightsDeps
 * @property {typeof resolveScene} resolveScene - Resolves the scene.
 * @property {typeof resolveLevel} resolveLevel - Resolves the level.
 * @property {typeof readPresets} readPresets - Reads the stored presets.
 * @property {() => string[]} animationTypes - Lists the light animation types Foundry knows.
 */

/**
 * @typedef {object} LightArg
 * @property {number[]} [at] - The light's position, or a window light's inside point.
 * @property {string} [preset] - The light preset; `daylight` for a window light by default.
 * @property {string[]} [fields] - `key=value` entries over the preset.
 * @property {boolean} [hidden] - True places the light off.
 * @property {string} [wall] - A window wall by view number or id.
 * @property {number[]} [window] - A window segment as x1, y1, x2, y2.
 */

/** @type {RegExp} A wall view number, such as `w3`. */
const WALL_NUMBER = /^w\d+$/;

/**
 * Build the schema of an array argument.
 * @param {object} items - The schema of each entry.
 * @param {number} maxItems - The most entries.
 * @returns {object} The array schema.
 */
function list(items, maxItems) {
   return {
      type: 'array',
      items,
      maxItems,
   };
}

/** @type {{ definition: object, handler: Function }} The `place_lights` tool; its handler is set below. */
export const placeLightsTool = {
   definition: {
      name: 'place_lights',
      version: '1.0.0',
      description: 'Places lights on a scene level from a preset, your own fields, or as daylight through a window. '
         + 'Creates only.',
      requires: 'api',
      mutates: true,
      result: { budgetBytes: RESULT_BUDGET_BYTES },
      inputSchema: {
         type: 'object',
         properties: {
            scene: { type: 'string' },
            level: { type: 'string' },
            lights: list({
               type: 'object',
               properties: {
                  at: list({ type: 'number' }, 2),
                  preset: { type: 'string' },
                  fields: list({ type: 'string' }, FIELDS_MAX),
                  hidden: { type: 'boolean' },
                  wall: { type: 'string' },
                  window: list({ type: 'number' }, 4),
               },
               additionalProperties: false,
            }, PLACE_LIGHTS_MAX),
         },
         required: ['lights'],
         additionalProperties: false,
      },
   },
   handler: null,
};

/**
 * Tell whether a value is an array of a given number of finite numbers.
 * @param {unknown} value - The argument to check.
 * @param {number} count - The number of entries it needs.
 * @returns {boolean} True when it is.
 */
function finiteNumbers(value, count) {
   return Array.isArray(value) && value.length === count && value.every(Number.isFinite);
}

/**
 * Find the ends and direction of the window a light names, by wall or by segment.
 * @param {LightArg} light - The light argument.
 * @param {object} scene - The Scene document.
 * @param {Array<{ label: string, id: string }>} walls - The wall view numbers of the level: every wall on it.
 * @param {string} label - What the light is, the start of every refusal message.
 * @returns {{ a: { x: number, y: number }, b: { x: number, y: number }, dir?: number }} The window's ends and, for a
 * wall, its direction.
 * @throws {LumenError} WALL_NOT_FOUND, WALL_NOT_WINDOW, or LIGHT_INVALID for a bad segment.
 */
function windowEnds(light, scene, walls, label) {
   if (light.wall === undefined) {
      /** @type {number[]} The window segment as x1, y1, x2, y2. */
      const segment = light.window;
      if (!finiteNumbers(segment, 4) || (segment[0] === segment[2] && segment[1] === segment[3])) {
         throw new LumenError('LIGHT_INVALID', `${label}: give window as four finite numbers with two different ends`);
      }
      return {
         a: {
            x: segment[0],
            y: segment[1],
         },
         b: {
            x: segment[2],
            y: segment[3],
         },
      };
   }
   // The level's wall view numbers list exactly the walls on the level: a wall's `levels` set
   // (FV/common/documents/wall.mjs:57) holds the levels it is on, and an empty set puts it on every level
   // (FV/client/documents/abstract/canvas-document.mjs:97-103, includedInLevel). So a number and an id are both
   // looked up in that list, and a wall on another level only is not found.
   /** @type {{ label: string, id: string } | undefined} The level's entry of the wall the light names. */
   const entry = walls.find((candidate) => (WALL_NUMBER.test(light.wall)
      ? candidate.label === light.wall
      : candidate.id === light.wall));
   /** @type {object | undefined} The wall document. */
   const wall = entry === undefined ? undefined : scene.walls.get(entry.id);
   if (!wall) {
      throw new LumenError(
         'WALL_NOT_FOUND',
         `${label}: no wall "${light.wall}" on this level; a view number or an id must name a wall on this level`,
      );
   }
   if (!isWindowWall(wall)) {
      throw new LumenError(
         'WALL_NOT_WINDOW',
         `${label}: wall "${light.wall}" is not a window; a window blocks movement and lets light through`,
      );
   }
   return {
      a: {
         x: wall.c[0],
         y: wall.c[1],
      },
      b: {
         x: wall.c[2],
         y: wall.c[3],
      },
      dir: wall.dir,
   };
}

/**
 * Check one light argument and build its AmbientLight data.
 * @param {LightArg} light - The light argument.
 * @param {string} label - What the light is, the start of every refusal message.
 * @param {object} env - What every light shares.
 * @param {object} env.scene - The Scene document.
 * @param {object} env.level - The Level document.
 * @param {Array<{ label: string, id: string }>} env.walls - The wall view numbers of the level.
 * @param {import('~/presets/shipped.js').Presets} env.presets - The stored presets.
 * @param {string[]} env.animationTypes - The light animation types Foundry knows.
 * @returns {object} The light's data for createDocuments.
 * @throws {LumenError} LIGHT_INVALID, PRESET_NOT_FOUND, FIELD_INVALID, WALL_NOT_FOUND, WALL_NOT_WINDOW or
 * ROOM_SIDE_NEEDED.
 */
function lightData(light, label, { scene, level, walls, presets, animationTypes }) {
   /** @type {boolean} Whether the light is daylight through a window. */
   const isWindow = light.wall !== undefined || light.window !== undefined;
   if (light.wall !== undefined && light.window !== undefined) {
      throw new LumenError('LIGHT_INVALID', `${label}: give wall or window, not both`);
   }
   if (light.at !== undefined || !isWindow) {
      if (!finiteNumbers(light.at, 2)) {
         throw new LumenError('LIGHT_INVALID', `${label}: give at as two finite numbers`);
      }
   }
   /** @type {string | undefined} The name of the preset the light uses. */
   const presetName = light.preset ?? (isWindow ? DAYLIGHT_PRESET : undefined);
   /** @type {import('~/presets/shipped.js').Preset | undefined} The preset found, or undefined for none. */
   const preset = presetName === undefined ? undefined : findPreset(presets, LIGHT_KIND, presetName);
   if (presetName !== undefined && !preset) {
      throw new LumenError('PRESET_NOT_FOUND', `${label}: no light preset "${presetName}"`);
   }
   /** @type {import('~/presets/fields.js').FieldValues} The values the call gives. */
   const overrides = parseFieldList(light.fields, PLACE_FIELDS, {
      animationTypes,
      label,
   });
   /** @type {import('~/presets/fields.js').FieldValues} The light's values in grid spaces. */
   const values = lightValues(preset, overrides, label);
   /** @type {{ x: number, y: number, rotation: number }} Where the light stands and which way it faces. */
   let place;
   if (isWindow) {
      /** @type {{ a: object, b: object, dir?: number }} The window's ends and direction. */
      const { a, b, dir } = windowEnds(light, scene, walls, label);
      /** @type {{ x: number, y: number } | undefined} The inside point the agent gives. */
      const inside = light.at === undefined
         ? undefined
         : {
            x: light.at[0],
            y: light.at[1],
         };
      /** @type {{ x: number, y: number }} The unit vector into the room. */
      const normal = roomNormal(a, b, {
         inside,
         dir,
         label,
      });
      /** @type {{ x: number, y: number, rotation: number, lengthSpaces: number }} The window placement. */
      const placed = windowPlacement(a, b, normal, scene.grid.size);
      // The ratio comes from the preset alone, so a dim given in fields does not change it.
      /** @type {{ bright: number, dim: number }} The radii the window's length or the given dim gives. */
      const radii = windowRadii(placed.lengthSpaces, lightValues(preset, {}, label), overrides.dim);
      values.bright = overrides.bright ?? radii.bright;
      values.dim = radii.dim;
      checkRanges(values, label);
      place = {
         x: placed.x,
         y: placed.y,
         rotation: overrides.rotation ?? placed.rotation,
      };
   } else {
      place = {
         x: Math.round(light.at[0]),
         y: Math.round(light.at[1]),
         rotation: overrides.rotation ?? 0,
      };
   }
   /** @type {object} The AmbientLight data. */
   const data = {
      ...place,
      // The level's base is its bottom, or its top capped at 0 when the bottom is not finite
      // (FV/client/documents/level.mjs:64-65).
      elevation: level.elevation.base,
      levels: [level.id],
      hidden: light.hidden === true,
      config: toConfig(values, scene.grid.distance),
   };
   if (preset) {
      data.flags = { [MODULE_ID]: { [PRESET_FLAG]: preset.name } };
   }
   return data;
}

/**
 * Place lights on a scene level in one create call: plain lights at a point, or daylight through a window wall or
 * segment. Every light is checked before anything is written, so one bad light refuses the whole call.
 * @param {{ scene?: string, level?: string, lights: LightArg[] }} args - The tool arguments.
 * @param {object} ctx - The Wiretap handler context; its `core` creates the lights and numbers them.
 * @param {PlaceLightsDeps} [deps] - The Foundry reads a test replaces.
 * @returns {Promise<{ lights: Array<{ id: string, number: string }> }>} The created lights in the order given, each
 * with its view number.
 * @throws {LumenError} SCENE_NOT_FOUND, LEVEL_NOT_FOUND, LIGHT_INVALID, PRESET_NOT_FOUND, FIELD_INVALID,
 * WALL_NOT_FOUND, WALL_NOT_WINDOW or ROOM_SIDE_NEEDED; errors of `ctx.core` pass through.
 */
export async function placeLightsHandler(args, ctx, deps = {
   resolveScene,
   resolveLevel,
   readPresets,
   animationTypes: () => Object.keys(CONFIG.Canvas.lightAnimations),
}) {
   /** @type {object} The Scene document the lights go on. */
   const scene = deps.resolveScene(args.scene);
   /** @type {object} The Level document the lights go on. */
   const level = deps.resolveLevel(scene, args.level);
   if (args.lights.length === 0) {
      throw new LumenError('LIGHT_INVALID', 'lights: give at least one light');
   }
   /** @type {Array<{ label: string, id: string }>} The wall view numbers, read only when a light names a wall. */
   const walls = args.lights.some((light) => light.wall !== undefined)
      ? await ctx.core.viewNumbers(scene.id, level.id, 'walls')
      : [];
   /** @type {object} What every light shares. */
   const env = {
      scene,
      level,
      walls,
      presets: deps.readPresets(),
      animationTypes: deps.animationTypes(),
   };
   /** @type {object[]} The data of every light, all checked before the write. */
   const data = args.lights.map((light, index) => lightData(light, `lights[${index}]`, env));
   /** @type {Array<{ uuid: string }>} One row per created light, in the order given. */
   const rows = await ctx.core.createDocuments({
      documentName: 'AmbientLight',
      parentUuid: scene.uuid,
      data,
   });
   /** @type {Array<{ label: string, id: string }>} The light view numbers of the level, created lights included. */
   const numbers = await ctx.core.viewNumbers(scene.id, level.id, 'lights');
   /** @type {Map<string, string>} The view number of each light id. */
   const labels = new Map(numbers.map((entry) => [
      entry.id,
      entry.label,
   ]));
   return {
      lights: rows.map((row) => {
         /** @type {string} The created light's id: the last segment of its uuid. */
         const id = row.uuid.split('.').at(-1);
         return {
            id,
            number: labels.get(id),
         };
      }),
   };
}

placeLightsTool.handler = placeLightsHandler;
