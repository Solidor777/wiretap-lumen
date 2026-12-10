import { LumenError } from '~/errors.js';

/**
 * Resolve the scene a tool works on.
 * @param {string} [id] - The scene id; the viewed scene when not given.
 * @param {{ game: object }} [env] - The scope that holds `game`, replaceable in tests.
 * @returns {object} The Scene document.
 * @throws {LumenError} SCENE_NOT_FOUND when the id names no scene or no scene is viewed.
 */
export function resolveScene(id, env = { game }) {
   /** @type {object | undefined} The scene found. */
   const scene = id === undefined ? env.game.scenes.viewed : env.game.scenes.get(id);
   if (!scene) {
      throw new LumenError(
         'SCENE_NOT_FOUND',
         id === undefined ? 'No scene is being viewed; pass scene.' : `No scene ${id}.`,
      );
   }
   return scene;
}

/**
 * Resolve the level of a scene a tool works on.
 * @param {object} scene - The Scene document.
 * @param {string} [id] - The level id; the scene's initial level when not given.
 * @returns {object} The Level document.
 * @throws {LumenError} LEVEL_NOT_FOUND when the id names no level of the scene or the scene has no level.
 */
export function resolveLevel(scene, id) {
   /** @type {object | undefined} The level found. */
   const level = id === undefined ? scene.initialLevel : scene.levels.get(id);
   if (!level) {
      throw new LumenError('LEVEL_NOT_FOUND', id === undefined ? 'The scene has no level.' : `No level ${id}.`);
   }
   return level;
}

/**
 * List the ids of a scene's levels in the order of its levels collection.
 * @param {object} scene - The Scene document.
 * @returns {string[]} One id per level, as the collection lists them.
 */
export function sceneLevelIds(scene) {
   return [...scene.levels.keys()];
}
