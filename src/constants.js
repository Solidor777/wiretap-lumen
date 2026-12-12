/** @type {string} The module id, also the flag scope and the settings namespace. */
export const MODULE_ID = 'wiretap-lumen';

/** @type {number} The Wiretap plugin API version this module supports. */
export const SUPPORTED_API_VERSION = 1;

/** @type {string} The key of the world setting that holds the light and mood presets. */
export const PRESETS_SETTING = 'presets';

/** @type {string} The key of the settings menu that opens the preset editor. */
export const EDITOR_MENU = 'presetEditor';

/** @type {string} The flag key under `flags['wiretap-lumen']` that holds the name of a placed light's preset. */
export const PRESET_FLAG = 'preset';

/** @type {number} The result budget in bytes every lumen tool declares. */
export const RESULT_BUDGET_BYTES = 4000;

/** @type {number} The largest find_lights page in bytes, measured as UTF-8 JSON. */
export const PAGE_BYTES_MAX = 4000;

/** @type {number} The daylight dim radius in spaces per space of window length. */
export const WINDOW_DEPTH_PER_LENGTH = 1.5;

/** @type {number} The most lights one place_lights call takes. */
export const PLACE_LIGHTS_MAX = 100;

/** @type {number} The most lights one edit_lights call names. */
export const EDIT_LIGHTS_MAX = 500;

/** @type {number} The most entries of every fields array. */
export const FIELDS_MAX = 24;

/** @type {number} The most entries of every where array. */
export const WHERE_MAX = 5;

/** @type {number} The longest preset name in characters. */
export const PRESET_NAME_MAX_CHARS = 40;

/** @type {number} How long one preset change may run, in milliseconds, before it fails and the queue moves on. */
export const PRESET_CHANGE_TIMEOUT_MS = 10000;

/** @type {string} The preset kind of light presets. */
export const LIGHT_KIND = 'light';

/** @type {string} The preset kind of mood presets. */
export const MOOD_KIND = 'mood';

/** @type {string} The light preset a window light uses when none is named. */
export const DAYLIGHT_PRESET = 'daylight';

/** @type {string} The word for "no value": no colour, no animation, no preset. */
export const NONE = 'none';
