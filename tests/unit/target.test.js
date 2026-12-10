import { describe, it, expect } from 'vitest';
import { resolveScene, resolveLevel, sceneLevelIds } from '~/scene/target.js';

/**
 * Run a function and return the code of what it throws.
 * @param {Function} fn - The function to run.
 * @returns {string|undefined} The code of the thrown value, or undefined when nothing is thrown.
 */
function codeOf(fn) {
   try {
      fn();
   } catch (error) {
      return error.code;
   }
   return undefined;
}

/**
 * Build a scene with two levels whose collection order is not their id order and whose initial level is the second
 * in that order, and an environment viewing it.
 * @returns {{ scene: object, other: object, env: object }} The viewed scene, a second scene and the environment.
 */
function makeWorld() {
   /** @type {object} The first level in collection order. */
   const ground = { id: 'Lb' };
   /** @type {object} The initial level, second in collection order. */
   const upper = { id: 'La' };
   /** @type {object} The viewed scene. */
   const scene = {
      id: 'S1',
      initialLevel: upper,
      levels: new Map([
         [
            'Lb',
            ground,
         ],
         [
            'La',
            upper,
         ],
      ]),
   };
   /** @type {object} A scene that is not viewed. */
   const other = {
      id: 'S2',
      initialLevel: null,
      levels: new Map(),
   };
   /** @type {Map<string, object>} The world's scenes by id. */
   const scenes = new Map([
      [
         'S1',
         scene,
      ],
      [
         'S2',
         other,
      ],
   ]);
   return {
      scene,
      other,
      env: { game: { scenes: {
         viewed: scene,
         get: (id) => scenes.get(id),
      } } },
   };
}

describe('scene target', () => {
   it('resolveScene defaults to the viewed scene and refuses an unknown id with SCENE_NOT_FOUND', () => {
      /** @type {{ scene: object, other: object, env: object }} The test world. */
      const world = makeWorld();
      expect(resolveScene(undefined, world.env)).toBe(world.scene);
      expect(resolveScene('S2', world.env)).toBe(world.other);
      expect(codeOf(() => resolveScene('nope', world.env))).toBe('SCENE_NOT_FOUND');
   });

   it('resolveLevel defaults to the initial level and refuses an unknown id with LEVEL_NOT_FOUND', () => {
      /** @type {object} The viewed scene. */
      const scene = makeWorld().scene;
      expect(resolveLevel(scene, undefined)).toBe(scene.levels.get('La'));
      expect(resolveLevel(scene, 'Lb')).toBe(scene.levels.get('Lb'));
      expect(codeOf(() => resolveLevel(scene, 'nope'))).toBe('LEVEL_NOT_FOUND');
   });

   it('sceneLevelIds lists the level ids in collection order', () => {
      expect(sceneLevelIds(makeWorld().scene)).toEqual([
         'Lb',
         'La',
      ]);
   });
});
