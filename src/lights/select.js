import { LumenError } from '~/errors.js';
import { MODULE_ID, PAGE_BYTES_MAX, PRESET_FLAG } from '~/constants.js';

/**
 * @typedef {object} Numbered
 * @property {string} number - The light's view number on its level, such as `l3`.
 * @property {string} id - The light's document id.
 * @property {string} level - The id of the level the number belongs to.
 * @property {object} light - The AmbientLight document.
 */

/**
 * @typedef {object} LightRow
 * @property {string} number - The light's view number on its level.
 * @property {string} id - The light's document id.
 * @property {string} level - The id of the level the number belongs to.
 * @property {number[]} at - The light's x and y in scene px.
 * @property {string|null} preset - The preset name in the light's flag, or null for none.
 * @property {boolean} on - Whether the light is shown.
 * @property {number[]} darkness - The darkness range the light is on in: min and max.
 */

/** @type {TextEncoder} Measures page sizes in UTF-8 bytes. */
const encoder = new TextEncoder();

/**
 * Pair each level's view numbers with the scene's lights. A light on several levels is listed once, at the first
 * level in the given order.
 * @param {object} scene - The Scene document.
 * @param {string[]} levelIds - The level ids, in the order to list them.
 * @param {Array<Array<{ label: string, id: string }>>} numberLists - Each level's `ctx.core.viewNumbers` list, at the
 * same index as its level id.
 * @returns {Numbered[]} The lights with their numbers and levels.
 */
export function numberedLights(scene, levelIds, numberLists) {
   /** @type {Set<string>} The ids of the lights listed so far. */
   const listed = new Set();
   /** @type {Numbered[]} The numbered lights. */
   const entries = [];
   for (const [index, level] of levelIds.entries()) {
      for (const { label, id } of numberLists[index]) {
         if (listed.has(id)) {
            continue;
         }
         listed.add(id);
         entries.push({
            number: label,
            id,
            level,
            light: scene.lights.get(id),
         });
      }
   }
   return entries;
}

/**
 * Build the find_lights row of a numbered light.
 * @param {Numbered} entry - The numbered light.
 * @returns {LightRow} The light's number, id, level, position, preset, state and darkness range.
 */
export function lightRow({ number, id, level, light }) {
   return {
      number,
      id,
      level,
      at: [
         light.x,
         light.y,
      ],
      preset: light.flags?.[MODULE_ID]?.[PRESET_FLAG] ?? null,
      on: !light.hidden,
      darkness: [
         light.config.darkness.min,
         light.config.darkness.max,
      ],
   };
}

/**
 * Encode a row index as a cursor: the base64url form (RFC 4648 section 5, no padding) of the JSON text `[index]`.
 * @param {number} index - The index of the next page's first row.
 * @returns {string} The base64url text find_lights hands back as nextCursor.
 */
export function encodeCursor(index) {
   return btoa(JSON.stringify([index])).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/**
 * Decode a cursor that `encodeCursor` issued.
 * @param {string} text - The nextCursor text of an earlier page.
 * @returns {number} The row index it holds.
 * @throws {LumenError} CURSOR_INVALID unless the text decodes to `[n]` with n a non-negative integer.
 */
export function decodeCursor(text) {
   /** @type {unknown} The decoded value, undefined when the text does not decode. */
   let value;
   try {
      value = JSON.parse(atob(text.replaceAll('-', '+').replaceAll('_', '/')));
   } catch {
      value = undefined;
   }
   if (!Array.isArray(value) || value.length !== 1 || !Number.isInteger(value[0]) || value[0] < 0) {
      throw new LumenError('CURSOR_INVALID', 'this cursor was not issued by find_lights; call again without it');
   }
   return value[0];
}

/**
 * Build the page of rows that starts at a cursor: as many rows as keep the page's UTF-8 JSON within
 * `PAGE_BYTES_MAX`, and at least one when any remain.
 * @param {LightRow[]} rows - Every row, in order.
 * @param {string} [cursor] - The cursor of a previous page; the first page when not given.
 * @returns {{ rows: LightRow[], total: number, nextCursor?: string }} The page, with the cursor of the next page
 * when rows remain.
 * @throws {LumenError} CURSOR_INVALID for a cursor lumen did not issue or one at or past the last row.
 */
export function pageRows(rows, cursor) {
   /** @type {number} The index of the page's first row. */
   const start = cursor === undefined ? 0 : decodeCursor(cursor);
   if (cursor !== undefined && start >= rows.length) {
      throw new LumenError('CURSOR_INVALID', 'this cursor is past the last light; call again without it');
   }
   /**
    * Build the page that ends before a row index.
    * @param {number} end - The index after the page's last row.
    * @returns {{ rows: LightRow[], total: number, nextCursor?: string }} The rows from the start to the end, the
    * total, and the next cursor when rows remain.
    */
   const pageTo = (end) => ({
      rows: rows.slice(start, end),
      total: rows.length,
      ...(end < rows.length ? { nextCursor: encodeCursor(end) } : {}),
   });
   /** @type {number} The index after the page's last row. */
   let end = Math.min(start + 1, rows.length);
   while (end < rows.length && encoder.encode(JSON.stringify(pageTo(end + 1))).length <= PAGE_BYTES_MAX) {
      end += 1;
   }
   return pageTo(end);
}
