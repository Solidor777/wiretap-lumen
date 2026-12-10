import { describe, it, expect, vi } from 'vitest';
import { registerSettings } from '~/settings.js';
import { shippedPresets } from '~/presets/shipped.js';

describe('registerSettings', () => {
   it('registers the presets world setting with the shipped defaults and the editor menu', () => {
      /** A stand-in for the editor class. */
      class EditorClass {}
      /** @type {{ register: Function, registerMenu: Function }} A recording settings store. */
      const settings = {
         register: vi.fn(),
         registerMenu: vi.fn(),
      };
      registerSettings(settings, EditorClass);
      expect(settings.register).toHaveBeenCalledWith('wiretap-lumen', 'presets', expect.objectContaining({
         scope: 'world',
         config: false,
         type: Object,
         default: shippedPresets(),
      }));
      expect(settings.registerMenu).toHaveBeenCalledWith('wiretap-lumen', 'presetEditor', expect.objectContaining({
         type: EditorClass,
         restricted: true,
         icon: 'fas fa-lightbulb',
      }));
   });
});
