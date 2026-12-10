import { describe, it, expect } from 'vitest';
import { isWindowWall, roomNormal, windowPlacement, windowRadii } from '~/lights/window.js';

/**
 * The first end of the test wall.
 * @type {{ x: number, y: number }}
 */
const A = {
   x: 100,
   y: 100,
};

/**
 * The second end of the test wall: the wall runs along +x, two spaces long on a 100-pixel grid.
 * @type {{ x: number, y: number }}
 */
const B = {
   x: 300,
   y: 100,
};

/**
 * Run a function that is expected to throw and return what it threw.
 * @param {() => unknown} fn - The function to run.
 * @returns {Error & { code?: string }} The thrown error.
 * @throws {Error} When the function returns without throwing.
 */
function thrown(fn) {
   try {
      fn();
   } catch (error) {
      return error;
   }
   throw new Error('expected a throw');
}

describe('window', () => {
   it.each([
      [
         20,
         10,
         true,
      ],
      [
         20,
         0,
         true,
      ],
      [
         20,
         30,
         true,
      ],
      [
         20,
         20,
         false,
      ],
      [
         20,
         40,
         false,
      ],
      [
         0,
         10,
         false,
      ],
   ])('isWindowWall with move %i and light %i is %s', (move, light, expected) => {
      expect(isWindowWall({
         move,
         light,
      })).toBe(expected);
   });

   it('dir LEFT of a wall faces +y and dir RIGHT faces -y', () => {
      /** @type {{ x: number, y: number }} The normal of a wall one-sided to the left. */
      const left = roomNormal(A, B, {
         dir: 1,
         label: 'lights[0]',
      });
      /** @type {{ x: number, y: number }} The normal of a wall one-sided to the right. */
      const right = roomNormal(A, B, {
         dir: 2,
         label: 'lights[0]',
      });
      expect(left.x).toBeCloseTo(0);
      expect(left.y).toBeCloseTo(1);
      expect(right.x).toBeCloseTo(0);
      expect(right.y).toBeCloseTo(-1);
   });

   it('an inside point wins over the wall direction', () => {
      /** @type {{ x: number, y: number }} The normal toward the point, against the wall's LEFT side. */
      const normal = roomNormal(A, B, {
         inside: {
            x: 200,
            y: 50,
         },
         dir: 1,
         label: 'lights[0]',
      });
      expect(normal.x).toBeCloseTo(0);
      expect(normal.y).toBeCloseTo(-1);
   });

   it('an inside point on the window line is LIGHT_INVALID', () => {
      /** @type {Error & { code?: string }} The refusal. */
      const error = thrown(() => roomNormal(A, B, {
         inside: {
            x: 200,
            y: 100,
         },
         dir: 1,
         label: 'lights[0]',
      }));
      expect(error.code).toBe('LIGHT_INVALID');
      expect(error.message).toContain('lights[0]');
   });

   it('no inside point and a two-sided wall is ROOM_SIDE_NEEDED', () => {
      /** @type {Error & { code?: string }} The refusal. */
      const error = thrown(() => roomNormal(A, B, {
         dir: 0,
         label: 'lights[0]',
      }));
      expect(error.code).toBe('ROOM_SIDE_NEEDED');
      expect(error.message).toContain('lights[0]');
   });

   it('windowPlacement puts the light at the middle, facing into the room', () => {
      expect(windowPlacement(A, B, {
         x: 0,
         y: 1,
      }, 100)).toEqual({
         x: 200,
         y: 100,
         rotation: 0,
         lengthSpaces: 2,
      });
      expect(windowPlacement(A, B, {
         x: 0,
         y: -1,
      }, 100).rotation).toBe(180);
      expect(windowPlacement(A, {
         x: 100,
         y: 300,
      }, {
         x: -1,
         y: 0,
      }, 100)).toEqual({
         x: 100,
         y: 200,
         rotation: 90,
         lengthSpaces: 2,
      });
   });

   it('windowRadii makes dim 1.5 spaces per space of window and keeps the preset ratio', () => {
      expect(windowRadii(2, {
         bright: 2,
         dim: 4,
      })).toEqual({
         bright: 1.5,
         dim: 3,
      });
      expect(windowRadii(2, {
         bright: 2,
         dim: 0,
      })).toEqual({
         bright: 0,
         dim: 3,
      });
   });

   it('windowRadii keeps the preset ratio for a given dim', () => {
      expect(windowRadii(10, {
         bright: 2,
         dim: 4,
      }, 2)).toEqual({
         bright: 1,
         dim: 2,
      });
   });
});
