import { describe, it, expect } from 'vitest';
import {
   numberedLights,
   lightRow,
   encodeCursor,
   decodeCursor,
   pageRows,
} from '~/lights/select.js';

/** @type {string} The first level's id. */
const LEVEL_1 = 'LEVEL0000000001';

/** @type {string} The second level's id. */
const LEVEL_2 = 'LEVEL0000000002';

/** @type {number} The most UTF-8 bytes a page's JSON may take. */
const PAGE_BYTES = 4000;

/**
 * Run a function that should throw and return what it threw.
 * @param {Function} fn - The function to run.
 * @returns {any} The thrown value.
 * @throws {Error} When the function does not throw.
 */
function thrown(fn) {
   try {
      fn();
   } catch (error) {
      return error;
   }
   throw new Error('expected a throw');
}

/**
 * Encode text as base64url, as a cursor is encoded.
 * @param {string} text - Any UTF-8 text.
 * @returns {string} Its base64url form.
 */
function base64url(text) {
   return Buffer.from(text, 'utf8').toString('base64url');
}

/**
 * Build a find_lights row.
 * @param {number} index - The row's index, which makes its number and id.
 * @returns {object} A row shaped as lightRow returns it.
 */
function row(index) {
   return {
      number: 'l' + (index + 1),
      id: 'LIGHT' + String(index).padStart(11, '0'),
      level: LEVEL_1,
      at: [
         index * 10,
         index * 20,
      ],
      preset: 'torch',
      on: true,
      darkness: [
         0,
         1,
      ],
   };
}

/**
 * Measure a page as UTF-8 JSON.
 * @param {object} page - A page as pageRows returns it.
 * @returns {number} Its size in bytes.
 */
function pageBytes(page) {
   return Buffer.byteLength(JSON.stringify(page), 'utf8');
}

describe('numberedLights', () => {
   it('numbers lights per level and lists a light on every level once, at its first level', () => {
      /** @type {Map<string, object>} The scene's lights by id. */
      const lights = new Map([
         ['LIGHT00000000001', { id: 'LIGHT00000000001' }],
         ['LIGHT00000000002', { id: 'LIGHT00000000002' }],
         ['LIGHT00000000003', { id: 'LIGHT00000000003' }],
      ]);
      /** @type {object} A scene whose light 2 is on both levels. */
      const scene = { lights };
      expect(numberedLights(scene, [
         LEVEL_1,
         LEVEL_2,
      ], [
         [
            {
               label: 'l1',
               id: 'LIGHT00000000001',
            },
            {
               label: 'l2',
               id: 'LIGHT00000000002',
            },
         ],
         [
            {
               label: 'l1',
               id: 'LIGHT00000000002',
            },
            {
               label: 'l2',
               id: 'LIGHT00000000003',
            },
         ],
      ])).toEqual([
         {
            number: 'l1',
            id: 'LIGHT00000000001',
            level: LEVEL_1,
            light: lights.get('LIGHT00000000001'),
         },
         {
            number: 'l2',
            id: 'LIGHT00000000002',
            level: LEVEL_1,
            light: lights.get('LIGHT00000000002'),
         },
         {
            number: 'l2',
            id: 'LIGHT00000000003',
            level: LEVEL_2,
            light: lights.get('LIGHT00000000003'),
         },
      ]);
   });
});

describe('lightRow', () => {
   it('lightRow gives number, id, level, position, preset, on and darkness', () => {
      expect(lightRow({
         number: 'l2',
         id: 'LIGHT00000000002',
         level: LEVEL_1,
         light: {
            x: 150,
            y: 250,
            hidden: false,
            config: {
               darkness: {
                  min: 0,
                  max: 1,
               },
            },
            flags: { 'wiretap-lumen': { preset: 'torch' } },
         },
      })).toEqual({
         number: 'l2',
         id: 'LIGHT00000000002',
         level: LEVEL_1,
         at: [
            150,
            250,
         ],
         preset: 'torch',
         on: true,
         darkness: [
            0,
            1,
         ],
      });
      expect(lightRow({
         number: 'l1',
         id: 'LIGHT00000000001',
         level: LEVEL_2,
         light: {
            x: 10,
            y: 20,
            hidden: true,
            config: {
               darkness: {
                  min: 0.2,
                  max: 0.5,
               },
            },
            flags: {},
         },
      })).toEqual({
         number: 'l1',
         id: 'LIGHT00000000001',
         level: LEVEL_2,
         at: [
            10,
            20,
         ],
         preset: null,
         on: false,
         darkness: [
            0.2,
            0.5,
         ],
      });
   });
});

describe('cursors and pages', () => {
   it('the cursor round-trips an index', () => {
      expect(encodeCursor(37)).toBe(base64url('[37]'));
      expect(decodeCursor(encodeCursor(37))).toBe(37);
      expect(decodeCursor(encodeCursor(0))).toBe(0);
   });

   it('refuses a cursor it did not issue', () => {
      for (const text of [
         'abc',
         encodeCursor(-1),
         base64url('{}'),
         base64url('[1.5]'),
      ]) {
         expect(thrown(() => decodeCursor(text)).code).toBe('CURSOR_INVALID');
      }
      /** @type {object[]} Three small rows, so the cursor past them is past the end. */
      const rows = [
         row(0),
         row(1),
         row(2),
      ];
      expect(thrown(() => pageRows(rows, encodeCursor(rows.length))).code).toBe('CURSOR_INVALID');
   });

   it('pages 200 lights within 4000 B and the cursors cover every row once in order', () => {
      /** @type {object[]} Two hundred rows. */
      const rows = Array.from({ length: 200 }, (unused, index) => row(index));
      /** @type {string[]} The ids of every page's rows, in page order. */
      const seen = [];
      /** @type {string|undefined} The cursor of the next page. */
      let cursor;
      /** @type {number} The pages read. */
      let pages = 0;
      do {
         /** @type {{ rows: object[], total: number, nextCursor?: string }} The page at the cursor. */
         const page = pageRows(rows, cursor);
         pages += 1;
         expect(pageBytes(page)).toBeLessThanOrEqual(PAGE_BYTES);
         expect(page.total).toBe(200);
         expect(page.rows.length).toBeGreaterThan(0);
         seen.push(...page.rows.map((entry) => entry.id));
         cursor = page.nextCursor;
      } while (cursor !== undefined && pages <= rows.length);
      expect(pages).toBeGreaterThan(1);
      expect(seen).toEqual(rows.map((entry) => entry.id));
   });

   it('a page holds at least one row', () => {
      /** @type {object} A row whose JSON alone is over 4000 B. */
      const big = {
         ...row(0),
         preset: 'x'.repeat(PAGE_BYTES + 100),
      };
      /** @type {object[]} The big row, then a small one. */
      const rows = [
         big,
         row(1),
      ];
      /** @type {{ rows: object[], total: number, nextCursor?: string }} The first page. */
      const first = pageRows(rows);
      expect(first.rows).toEqual([big]);
      expect(first.total).toBe(2);
      expect(first.nextCursor).toBeDefined();
      expect(pageRows(rows, first.nextCursor)).toEqual({
         rows: [row(1)],
         total: 2,
      });
   });

   it('no rows and no cursor give an empty page', () => {
      expect(pageRows([])).toEqual({
         rows: [],
         total: 0,
      });
   });
});
