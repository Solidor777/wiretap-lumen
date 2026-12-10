import { EDITOR_MENU, MODULE_ID, PRESETS_SETTING } from '~/constants.js';
import { shippedPresets } from '~/presets/shipped.js';

/**
 * Register the presets world setting, which starts as the shipped presets, and the menu that opens the preset editor.
 * @param {{ register: Function, registerMenu: Function }} settings - The settings store, Foundry's `game.settings`.
 * @param {Function} editorClass - The ApplicationV2 class the menu opens.
 * @returns {void}
 */
export function registerSettings(settings, editorClass) {
   settings.register(MODULE_ID, PRESETS_SETTING, {
      scope: 'world',
      config: false,
      type: Object,
      default: shippedPresets(),
   });
   settings.registerMenu(MODULE_ID, EDITOR_MENU, {
      name: 'WIRETAP_LUMEN.Menu.Name',
      label: 'WIRETAP_LUMEN.Menu.Label',
      hint: 'WIRETAP_LUMEN.Menu.Hint',
      icon: 'fas fa-lightbulb',
      type: editorClass,
      restricted: true,
   });
}
