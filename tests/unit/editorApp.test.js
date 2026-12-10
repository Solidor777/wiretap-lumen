import { describe, it, expect } from 'vitest';
import { editorHtml, createPresetEditorClass } from '~/presets/editorApp.js';
import { LIGHT_FIELDS } from '~/presets/fields.js';
import { shippedPresets, SHIPPED_LIGHTS, SHIPPED_MOODS } from '~/presets/shipped.js';

/** @type {string[]} The animation types a test passes where Foundry's light animation keys are read. */
const ANIMATIONS = [
   'torch',
   'flame',
   'pulse',
];

/**
 * Return the language key unchanged, in place of Foundry's localize.
 * @param {string} key - The language key.
 * @returns {string} The same key.
 */
const localize = (key) => key;

/**
 * Build an editor state with the light kind selected.
 * @param {string} selected - The selected preset name.
 * @param {object} [presets] - The presets to show.
 * @param {string} [message] - The message to show.
 * @returns {object} The editor state.
 */
function lightState(selected, presets = shippedPresets(), message = undefined) {
   return {
      presets,
      kind: 'light',
      selected,
      animationTypes: ANIMATIONS,
      message,
   };
}

/**
 * Read the attributes of one start tag.
 * @param {string} tag - The start tag, such as `<button data-action="select">`.
 * @returns {Record<string, string>} Each attribute's value; an attribute with no value maps to an empty text.
 */
function attributesOf(tag) {
   /** @type {Record<string, string>} The attributes found. */
   const attributes = {};
   /** @type {string} The tag without its name and closing bracket. */
   const inner = tag.replace(/^<[\w-]+/, '').replace(/\/?>$/, '');
   for (const match of inner.matchAll(/([\w.:-]+)(?:\s*=\s*"([^"]*)")?/g)) {
      attributes[match[1]] = match[2] ?? '';
   }
   return attributes;
}

/**
 * Find every start tag of the given element names.
 * @param {string} html - The markup.
 * @param {string[]} names - The element names, such as `button`.
 * @returns {Array<{ name: string, tag: string, attributes: Record<string, string> }>} The tags in document order.
 */
function tagsOf(html, names) {
   /** @type {RegExp} Start tags of the given names. */
   const pattern = new RegExp(`<(${names.join('|')})\\b[^>]*>`, 'g');
   return [...html.matchAll(pattern)].map((match) => ({
      name: match[1],
      tag: match[0],
      attributes: attributesOf(match[0]),
   }));
}

/**
 * Find the action button of one action.
 * @param {string} html - The markup.
 * @param {string} action - The `data-action` value.
 * @returns {Record<string, string>|undefined} The button's attributes.
 */
function actionButton(html, action) {
   return tagsOf(html, ['button']).find((entry) => entry.attributes['data-action'] === action)?.attributes;
}

describe('editorHtml', () => {
   it('lists the light and the mood presets as select buttons', () => {
      /** @type {string} The editor markup. */
      const html = editorHtml(lightState('torch'), localize);
      /** @type {Array<Record<string, string>>} The attributes of every select button. */
      const selects = tagsOf(html, ['button'])
         .map((entry) => entry.attributes)
         .filter((attributes) => attributes['data-action'] === 'select');
      expect(selects.filter((attributes) => attributes['data-kind'] === 'light').map((a) => a['data-name']))
         .toEqual(SHIPPED_LIGHTS.map((preset) => preset.name));
      expect(selects.filter((attributes) => attributes['data-kind'] === 'mood').map((a) => a['data-name']))
         .toEqual(SHIPPED_MOODS.map((preset) => preset.name));
      expect(selects).toHaveLength(14);
      expect(html.match(/data-name=/g)).toHaveLength(14);
   });

   it('shows one input per field of the selected preset, named by the field key', () => {
      /** @type {string} The editor markup with torch selected. */
      const html = editorHtml(lightState('torch'), localize);
      /** @type {Array<{ name: string, tag: string, attributes: Record<string, string> }>} The field controls. */
      const controls = tagsOf(html, [
         'input',
         'select',
      ]).filter((entry) => entry.attributes.name !== undefined && entry.attributes.name !== 'newName');
      expect(controls).toHaveLength(10);
      expect(controls.map((entry) => entry.attributes.name).sort())
         .toEqual(LIGHT_FIELDS.map((spec) => spec.key).sort());
      expect(controls.find((entry) => entry.attributes.name === 'bright').attributes.value).toBe('4');
      /** @type {string|undefined} The markup inside the animation select. */
      const animation = html.match(/<select\b[^>]*name="animation\.type"[^>]*>([\s\S]*?)<\/select>/)?.[1];
      /** @type {Array<Record<string, string>>} The attributes of the animation options in order. */
      const options = tagsOf(animation ?? '', ['option']).map((entry) => entry.attributes);
      expect(options[0]?.value).toBe('none');
      expect(options.filter((attributes) => 'selected' in attributes).map((attributes) => attributes.value))
         .toEqual(['torch']);
   });

   it('escapes preset names and the message', () => {
      /** @type {object} The shipped presets plus one GM-added preset with a markup character in its name. */
      const presets = shippedPresets();
      presets.light.push({
         name: 'a<b',
         fields: { ...presets.light[7].fields },
      });
      /** @type {string} The editor markup. */
      const html = editorHtml(lightState('torch', presets, '<x>'), localize);
      expect(html).toContain('a&lt;b');
      expect(html).not.toContain('a<b');
      expect(html).toContain('&lt;x&gt;');
      expect(html).not.toContain('<x>');
      expect(html).toMatch(/data-role="message"[^>]*>[^<]*&lt;x&gt;/);
   });

   it('disables rename and delete for a shipped preset and reset for a GM-added one', () => {
      /** @type {string} The editor markup with a shipped preset selected. */
      const shipped = editorHtml(lightState('torch'), localize);
      expect('disabled' in actionButton(shipped, 'rename')).toBe(true);
      expect('disabled' in actionButton(shipped, 'delete')).toBe(true);
      expect('disabled' in actionButton(shipped, 'reset')).toBe(false);
      /** @type {object} The shipped presets plus one GM-added light preset. */
      const presets = shippedPresets();
      presets.light.push({
         name: 'blue glow',
         fields: { ...presets.light[7].fields },
      });
      /** @type {string} The editor markup with the GM-added preset selected. */
      const added = editorHtml(lightState('blue glow', presets), localize);
      expect('disabled' in actionButton(added, 'rename')).toBe(false);
      expect('disabled' in actionButton(added, 'delete')).toBe(false);
      expect('disabled' in actionButton(added, 'reset')).toBe(true);
   });
});

describe('createPresetEditorClass', () => {
   it('createPresetEditorClass extends the given base with the editor options and actions', () => {
      /** A stand-in for ApplicationV2 with empty default options. */
      class FakeBase {
         /** @type {object} The base default options. */
         static DEFAULT_OPTIONS = {};
      }
      /** @type {Function} The editor class built on the stand-in. */
      const Editor = createPresetEditorClass(FakeBase);
      expect(Editor.prototype instanceof FakeBase).toBe(true);
      expect(Editor.DEFAULT_OPTIONS.id).toBe('wiretap-lumen-presets');
      expect(Object.keys(Editor.DEFAULT_OPTIONS.actions).sort()).toEqual([
         'add',
         'delete',
         'duplicate',
         'rename',
         'reset',
         'save',
         'select',
      ]);
   });
});
