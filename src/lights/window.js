import { LumenError } from '~/errors.js';
import { WINDOW_DEPTH_PER_LENGTH } from '~/constants.js';
import { round2 } from '~/lights/lightData.js';

/** @typedef {{ x: number, y: number }} Point - A point or vector in scene coordinates. */

/**
 * The light sense types of a wall that lets light through: CONST.EDGE_SENSE_TYPES NONE, LIMITED and PROXIMITY
 * (FV/common/constants.mjs:1446).
 * @type {readonly number[]}
 */
export const WINDOW_LIGHT_TYPES = Object.freeze([
   0,
   10,
   30,
]);

/**
 * CONST.WALL_MOVEMENT_TYPES.NONE: a wall that does not block movement (FV/common/constants.mjs:1586).
 * @type {number}
 */
const MOVEMENT_NONE = 0;

/** @type {number} CONST.EDGE_DIRECTIONS.LEFT: a wall one-sided to its left (FV/common/constants.mjs:1481). */
const DIRECTION_LEFT = 1;

/** @type {number} CONST.EDGE_DIRECTIONS.RIGHT: a wall one-sided to its right (FV/common/constants.mjs:1481). */
const DIRECTION_RIGHT = 2;

/**
 * Tell whether a wall is a window: it blocks movement and lets light through.
 * @param {{ move: number, light: number }} wall - The wall document or its data.
 * @returns {boolean} True for a window wall.
 */
export function isWindowWall(wall) {
   return wall.move !== MOVEMENT_NONE && WINDOW_LIGHT_TYPES.includes(wall.light);
}

/**
 * The orientation of a point to the line from a to b: negative when c is left of the line, positive when right, zero
 * when on it (FV/common/utils/geometry.mjs:18, orient2dFast; FV/client/canvas/geometry/edges/edge.mjs:238-242 reads
 * negative as LEFT).
 * @param {Point} a - The first end of the line.
 * @param {Point} b - The second end of the line.
 * @param {Point} c - The point.
 * @returns {number} The signed orientation.
 */
function orient2d(a, b, c) {
   return ((a.y - c.y) * (b.x - c.x)) - ((a.x - c.x) * (b.y - c.y));
}

/**
 * Find the unit normal of a window that points into the room. An inside point given by the agent decides the side;
 * without one, a one-sided wall's direction does, because such a wall lets sight through from the side that equals its
 * direction (FV/client/canvas/geometry/clockwise-sweep.mjs:268-275), and that side is the room.
 * @param {Point} a - The first end of the window.
 * @param {Point} b - The second end of the window.
 * @param {object} options - How to choose the side.
 * @param {Point} [options.inside] - A point inside the room.
 * @param {number} [options.dir] - The wall's direction: 1 left, 2 right, anything else both sides.
 * @param {string} options.label - What the light is, the start of every refusal message.
 * @returns {Point} The unit vector from the window into the room.
 * @throws {LumenError} LIGHT_INVALID when the inside point is on the window line; ROOM_SIDE_NEEDED when there is no
 * inside point and the wall is two-sided.
 */
export function roomNormal(a, b, { inside, dir, label }) {
   /** @type {number} The window's length. */
   const length = Math.hypot(b.x - a.x, b.y - a.y);
   /** @type {Point} The normal on the left side of the line from a to b. */
   const left = {
      x: -(b.y - a.y) / length,
      y: (b.x - a.x) / length,
   };
   /** @type {Point} The normal on the right side of the line from a to b. */
   const right = {
      x: (b.y - a.y) / length,
      y: -(b.x - a.x) / length,
   };
   if (inside) {
      /** @type {number} The side of the window the inside point is on. */
      const side = orient2d(a, b, inside);
      if (side === 0) {
         throw new LumenError('LIGHT_INVALID', `${label}: the inside point "at" is on the window line`);
      }
      return side < 0 ? left : right;
   }
   if (dir === DIRECTION_LEFT) {
      return left;
   }
   if (dir === DIRECTION_RIGHT) {
      return right;
   }
   throw new LumenError('ROOM_SIDE_NEEDED', `${label}: the window is two-sided; give "at", a point inside the room`);
}

/**
 * Place a window light: at the middle of the window, its cone facing into the room. A light's cone is centred on
 * its rotation plus 90 degrees (FV/client/canvas/geometry/shapes/limited-angle-polygon.mjs:53), so the rotation is
 * the normal's angle less 90 degrees.
 * @param {Point} a - The first end of the window.
 * @param {Point} b - The second end of the window.
 * @param {Point} normal - The unit vector into the room.
 * @param {number} gridSize - The scene's pixels per grid space.
 * @returns {{ x: number, y: number, rotation: number, lengthSpaces: number }} The rounded position, the rotation in
 * degrees from 0 to below 360, and the window's length in grid spaces.
 */
export function windowPlacement(a, b, normal, gridSize) {
   /** @type {number} The rotation in degrees, rounded to two places, before it is brought into 0 to 360. */
   const degrees = round2((Math.atan2(normal.y, normal.x) * 180 / Math.PI) - 90);
   return {
      x: Math.round((a.x + b.x) / 2),
      y: Math.round((a.y + b.y) / 2),
      rotation: ((degrees % 360) + 360) % 360,
      lengthSpaces: Math.hypot(b.x - a.x, b.y - a.y) / gridSize,
   };
}

/**
 * Size a window's daylight: the dim radius grows with the window's length unless one is given, and the bright radius
 * keeps the preset's ratio of bright to dim.
 * @param {number} lengthSpaces - The window's length in grid spaces.
 * @param {{ bright: number, dim: number }} values - The preset's light values the ratio comes from, in grid spaces.
 * @param {number} [givenDim] - A dim radius in grid spaces that replaces the one the window's length gives.
 * @returns {{ bright: number, dim: number }} The radii in grid spaces, rounded to two places.
 */
export function windowRadii(lengthSpaces, values, givenDim) {
   /** @type {number} The dim radius. */
   const dim = round2(givenDim ?? (lengthSpaces * WINDOW_DEPTH_PER_LENGTH));
   return {
      bright: values.dim > 0 ? round2(dim * values.bright / values.dim) : 0,
      dim,
   };
}
