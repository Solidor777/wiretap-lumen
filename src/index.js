/**
 * The entry module of Wiretap Lumen, the file Foundry loads as `dist/index.js`: the presets setting and its editor
 * menu at `init`, the tools and the guide skill on Wiretap's `wiretap.registerTools` hook.
 */
import { createPresetEditorClass } from '~/presets/editorApp.js';
import { registerSettings } from '~/settings.js';
import { registerLumen } from '~/tools/register.js';

Hooks.once('init', () => {
   registerSettings(game.settings, createPresetEditorClass(foundry.applications.api.ApplicationV2));
});
Hooks.once('wiretap.registerTools', (api) => registerLumen(api));
