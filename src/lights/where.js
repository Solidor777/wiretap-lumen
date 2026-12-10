import { LumenError } from '~/errors.js';
import { MODULE_ID, NONE, PRESET_FLAG } from '~/constants.js';

/**
 * @typedef {object} Where
 * @property {number[]} [region] - The rectangle x, y, width, height in scene px; a light inside or on its edge matches.
 * @property {number[]} [near] - The circle x, y, radius in scene px; a light inside or on its edge matches.
 * @property {string|null} [preset] - The preset name in the light's flag; null matches a light with no preset.
 * @property {'on'|'off'} [state] - On matches a shown light, off a hidden one.
 * @property {string|null} [animation] - The animation type; null matches a light with no animation.
 */

/** @type {readonly string[]} The filter keys a where entry may name. */
const WHERE_KEYS = Object.freeze([
   'region',
   'near',
   'preset',
   'state',
   'animation',
]);

/**
 * Read a comma-separated list of numbers.
 * @param {string} text - The written list, such as `0,0,500,400`.
 * @param {number} count - How many numbers the list must hold.
 * @returns {number[] | null} The numbers, or null when the list is not that many finite numbers.
 */
function readNumbers(text, count) {
   /** @type {string[]} The written parts. */
   const parts = text.split(',');
   if (parts.length !== count || parts.some((part) => part.trim() === '')) {
      return null;
   }
   /** @type {number[]} The parts as numbers. */
   const numbers = parts.map(Number);
   return numbers.every(Number.isFinite) ? numbers : null;
}

/**
 * Read one filter value.
 * @param {string} key - The filter key, one of `WHERE_KEYS`.
 * @param {string} text - The written value.
 * @returns {{ value?: number[]|string|null, problem?: string }} The value read, or the reason it is refused.
 */
function readValue(key, text) {
   switch (key) {
      case 'region': {
         /** @type {number[] | null} The x, y, width and height. */
         const region = readNumbers(text, 4);
         if (region === null || region[2] <= 0 || region[3] <= 0) {
            return { problem: 'region is x,y,w,h with w and h above 0' };
         }
         return { value: region };
      }
      case 'near': {
         /** @type {number[] | null} The x, y and radius. */
         const near = readNumbers(text, 3);
         if (near === null || near[2] <= 0) {
            return { problem: 'near is x,y,r with r above 0' };
         }
         return { value: near };
      }
      case 'state':
         if (text !== 'on' && text !== 'off') {
            return { problem: 'state is on or off' };
         }
         return { value: text };
      default:
         if (text === '') {
            return { problem: `${key} is a name or ${NONE}` };
         }
         return { value: text === NONE ? null : text };
   }
}

/**
 * Read the where filters of a find or edit call.
 * @param {string[]} [list] - The entries, each `key=value`; undefined or empty gives no filter.
 * @returns {Where} The filters read, keyed by filter key.
 * @throws {LumenError} WHERE_INVALID naming the entry: no `=`, an unknown key, a bad value or a key given twice.
 */
export function parseWhere(list) {
   /** @type {Where} The filters read so far. */
   const where = {};
   for (const entry of list ?? []) {
      /** @type {number} Where the key ends. */
      const split = entry.indexOf('=');
      if (split < 0) {
         throw new LumenError('WHERE_INVALID', `"${entry}" is not key=value`);
      }
      /** @type {string} The filter key. */
      const key = entry.slice(0, split);
      if (!WHERE_KEYS.includes(key)) {
         throw new LumenError('WHERE_INVALID', `"${entry}": the filters are ${WHERE_KEYS.join(', ')}`);
      }
      if (key in where) {
         throw new LumenError('WHERE_INVALID', `"${entry}": ${key} is given twice`);
      }
      /** @type {{ value?: number[]|string|null, problem?: string }} The value read or the reason it is refused. */
      const read = readValue(key, entry.slice(split + 1));
      if (read.problem !== undefined) {
         throw new LumenError('WHERE_INVALID', `"${entry}": ${read.problem}`);
      }
      where[key] = read.value;
   }
   return where;
}

/**
 * Test a placed light against where filters; every filter given must match.
 * @param {object} light - The AmbientLight document.
 * @param {Where} where - The filters, as `parseWhere` reads them.
 * @returns {boolean} Whether the light matches every filter.
 */
export function matchesWhere(light, where) {
   if (where.region) {
      /** @type {number[]} The rectangle's x, y, width and height. */
      const [rx, ry, rw, rh] = where.region;
      if (light.x < rx || light.x > rx + rw || light.y < ry || light.y > ry + rh) {
         return false;
      }
   }
   if (where.near) {
      /** @type {number[]} The circle's x, y and radius. */
      const [nx, ny, radius] = where.near;
      if (Math.hypot(light.x - nx, light.y - ny) > radius) {
         return false;
      }
   }
   if ('preset' in where && (light.flags?.[MODULE_ID]?.[PRESET_FLAG] ?? null) !== where.preset) {
      return false;
   }
   if (where.state !== undefined && (where.state === 'on') !== !light.hidden) {
      return false;
   }
   if ('animation' in where && (light.config.animation.type ?? null) !== where.animation) {
      return false;
   }
   return true;
}
