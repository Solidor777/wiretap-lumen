import { editLightsTool } from '~/tools/editLights.js';
import { findLightsTool } from '~/tools/findLights.js';
import { placeLightsTool } from '~/tools/placeLights.js';
import { savePresetTool } from '~/tools/savePreset.js';
import { setMoodTool } from '~/tools/setMood.js';

/** @typedef {{ definition: object, handler: (args: object, ctx: object) => Promise<unknown> }} LumenTool */

/** @type {LumenTool[]} The tools this module registers, in registration order. */
export const LUMEN_TOOLS = [
   placeLightsTool,
   findLightsTool,
   editLightsTool,
   setMoodTool,
   savePresetTool,
];
