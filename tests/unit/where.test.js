import { describe, it, expect } from 'vitest';
import { parseWhere, matchesWhere } from '~/lights/where.js';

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
 * Build a fake placed light.
 * @param {object} [parts] - The parts that differ from an unflagged, shown light at 0, 0 with no animation.
 * @param {number} [parts.x] - The x position in scene px.
 * @param {number} [parts.y] - The y position in scene px.
 * @param {boolean} [parts.hidden] - Whether the light is off.
 * @param {string} [parts.preset] - The preset flag, none when absent.
 * @param {string|null} [parts.animation] - The animation type.
 * @returns {object} A light shaped as an AmbientLight document.
 */
function light({ x = 0, y = 0, hidden = false, preset, animation = null } = {}) {
   return {
      x,
      y,
      hidden,
      config: {
         animation: {
            type: animation,
            speed: 5,
            intensity: 5,
         },
      },
      flags: preset === undefined ? {} : { 'wiretap-lumen': { preset } },
   };
}

describe('parseWhere', () => {
   it('reads every filter', () => {
      expect(parseWhere([
         'region=0,0,500,400',
         'near=100,100,50',
         'preset=torch',
         'state=off',
         'animation=none',
      ])).toEqual({
         region: [
            0,
            0,
            500,
            400,
         ],
         near: [
            100,
            100,
            50,
         ],
         preset: 'torch',
         state: 'off',
         animation: null,
      });
      expect(parseWhere(['preset=none'])).toEqual({ preset: null });
      expect(parseWhere(undefined)).toEqual({});
      expect(parseWhere([])).toEqual({});
   });

   it.each([
      'region=0,0,0,10',
      'region=1,2,3',
      'near=1,2,0',
      'state=dim',
      'colour=red',
      'preset',
      'preset=',
   ])('refuses %s with WHERE_INVALID naming it', (entry) => {
      /** @type {any} The refusal. */
      const error = thrown(() => parseWhere([entry]));
      expect(error.code).toBe('WHERE_INVALID');
      expect(error.message.startsWith('WHERE_INVALID: ')).toBe(true);
      expect(error.message).toContain(entry);
   });

   it('refuses a filter given twice', () => {
      /** @type {any} The refusal. */
      const error = thrown(() => parseWhere([
         'state=on',
         'state=off',
      ]));
      expect(error.code).toBe('WHERE_INVALID');
   });
});

describe('matchesWhere', () => {
   it('matches each filter', () => {
      /** @type {object} A region filter from 0, 0 to 500, 400. */
      const region = parseWhere(['region=0,0,500,400']);
      expect(matchesWhere(light({
         x: 0,
         y: 0,
      }), region)).toBe(true);
      expect(matchesWhere(light({
         x: 500,
         y: 400,
      }), region)).toBe(true);
      expect(matchesWhere(light({
         x: 501,
         y: 0,
      }), region)).toBe(false);
      expect(matchesWhere(light({
         x: 0,
         y: 401,
      }), region)).toBe(false);

      /** @type {object} A near filter of radius 50 around 100, 100. */
      const near = parseWhere(['near=100,100,50']);
      expect(matchesWhere(light({
         x: 130,
         y: 140,
      }), near)).toBe(true);
      expect(matchesWhere(light({
         x: 131,
         y: 140,
      }), near)).toBe(false);

      expect(matchesWhere(light({ preset: 'torch' }), parseWhere(['preset=torch']))).toBe(true);
      expect(matchesWhere(light({ preset: 'candle' }), parseWhere(['preset=torch']))).toBe(false);
      expect(matchesWhere(light(), parseWhere(['preset=none']))).toBe(true);
      expect(matchesWhere(light({ preset: 'torch' }), parseWhere(['preset=none']))).toBe(false);

      expect(matchesWhere(light({ hidden: false }), parseWhere(['state=on']))).toBe(true);
      expect(matchesWhere(light({ hidden: true }), parseWhere(['state=on']))).toBe(false);
      expect(matchesWhere(light({ hidden: true }), parseWhere(['state=off']))).toBe(true);

      expect(matchesWhere(light({ animation: 'torch' }), parseWhere(['animation=torch']))).toBe(true);
      expect(matchesWhere(light({ animation: 'flame' }), parseWhere(['animation=torch']))).toBe(false);
      expect(matchesWhere(light(), parseWhere(['animation=none']))).toBe(true);
      expect(matchesWhere(light({ animation: 'torch' }), parseWhere(['animation=none']))).toBe(false);

      expect(matchesWhere(light({ hidden: true }), {})).toBe(true);
   });
});
