import { describe, it, expect, vi, afterEach } from 'vitest';
import { editorHtml, createPresetEditorClass } from '~/presets/editorApp.js';
import { readPresets, writePresets } from '~/presets/store.js';
import { savePresetHandler } from '~/tools/savePreset.js';
import { LIGHT_FIELDS, MOOD_FIELDS } from '~/presets/fields.js';
import en from '../../lang/en.json';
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

   it('labels each field with its localized name and gives the field key as the hover tip', () => {
      /** @type {string} The editor markup with torch selected and a localize that marks what it gave. */
      const html = editorHtml(lightState('torch'), (key) => `text of ${key}`);
      /** @type {string[]} The start tag and text of every field label, in display order. */
      const labels = [...html.matchAll(/<label title="([^"]*)">([^<]*)</g)].map((match) => `${match[1]}|${match[2]}`);
      expect(labels).toEqual(LIGHT_FIELDS.map((spec) => `${spec.key}|text of WIRETAP_LUMEN.Field.light.${spec.key} `));
   });

   it('has an English label for every light and mood field', () => {
      /**
       * Read a dotted language key from the English file, as Foundry's localize does.
       * @param {string} key - The dotted key.
       * @returns {unknown} The value at the key.
       */
      const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], en);
      for (const [kind, table] of [
         [
            'light',
            LIGHT_FIELDS,
         ],
         [
            'mood',
            MOOD_FIELDS,
         ],
      ]) {
         for (const spec of table) {
            expect(typeof lookup(`WIRETAP_LUMEN.Field.${kind}.${spec.key}`), `${kind} ${spec.key}`).toBe('string');
         }
      }
      expect(lookup('WIRETAP_LUMEN.Field.light.darkness.min')).toBe('Darkness: lowest');
      expect(lookup('WIRETAP_LUMEN.Field.mood.globalLight.bright')).toBe('Scene light: brightness');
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

/**
 * A stand-in for the window's content element: it holds the rendered markup and finds a field or the new name input
 * by its name attribute, giving the value the markup shows unless the test typed another.
 */
class FakeContent {
   /** @type {string} The rendered markup. */
   innerHTML = '';

   /** @type {Record<string, string>} The values the test typed, keyed by input name. */
   typed = {};

   /**
    * Find a control by the name attribute in the selector.
    * @param {string} selector - A selector ending in `[name="<name>"]`.
    * @returns {{ value: string, checked: boolean } | null} The control, or null when the markup has none.
    */
   querySelector(selector) {
      /** @type {string} The input name the selector asks for. */
      const name = selector.match(/name="([^"]+)"\]$/)[1];
      /** @type {{ name: string, tag: string, attributes: Record<string, string> } | undefined} The control's tag. */
      const control = tagsOf(this.innerHTML, [
         'input',
         'select',
      ]).find((entry) => entry.attributes.name === name);
      if (!control) {
         return null;
      }
      /** @type {string} The shown value: the selected option of a select, else the value attribute. */
      let shown = control.attributes.value ?? '';
      if (control.name === 'select') {
         /** @type {string} The markup from the select's start tag to its end. */
         const body = this.innerHTML.slice(this.innerHTML.indexOf(control.tag)).split('</select>')[0];
         shown = tagsOf(body, ['option']).find((entry) => 'selected' in entry.attributes)?.attributes.value ?? '';
      }
      return {
         value: this.typed[name] ?? shown,
         checked: 'checked' in control.attributes,
      };
   }
}

/** A stand-in for ApplicationV2: render puts the markup into a fake content element. */
class RenderBase {
   /** @type {object} The base default options. */
   static DEFAULT_OPTIONS = {};

   /** @type {FakeContent} The window's content element. */
   element = new FakeContent();

   /**
    * Render the window's markup into its content element.
    * @returns {Promise<void>} Resolves once the markup is in place.
    */
   async render() {
      this._replaceHTML(await this._renderHTML(), this.element);
   }
}

/**
 * Stand in for Foundry's globals with a settings store whose writes land only after a timer turn, as a server answer
 * would.
 * @param {object} presets - The stored presets at the start.
 * @returns {{ stored: () => object, replace: (next: object) => void, set: Function }} Reads and replaces the stored
 * value, and the recording set.
 */
function stubFoundry(presets) {
   /** @type {object} The presets value the settings stand-in holds now. */
   let stored = presets;
   /** @type {Function} The recording settings write. */
   const set = vi.fn(async (moduleId, key, value) => {
      await new Promise((resolve) => {
         setTimeout(resolve, 0);
      });
      stored = structuredClone(value);
   });
   vi.stubGlobal('game', {
      settings: {
         get: () => stored,
         set,
      },
      i18n: { localize },
   });
   vi.stubGlobal('CONFIG', { Canvas: { lightAnimations: Object.fromEntries(ANIMATIONS.map((type) => [type, {}])) } });
   return {
      stored: () => stored,
      replace: (next) => {
         stored = next;
      },
      set,
   };
}

/**
 * Click one of the editor's buttons.
 * @param {object} editor - The editor window.
 * @param {string} action - The button's action.
 * @param {Record<string, string>} [dataset] - The clicked button's data attributes.
 * @returns {Promise<void>} Resolves once the action has ended.
 */
function click(editor, action, dataset = {}) {
   return editor.constructor.DEFAULT_OPTIONS.actions[action].call(editor, {}, { dataset });
}

/**
 * Read the message the editor shows.
 * @param {object} editor - The editor window.
 * @returns {string} The text of the message paragraph.
 */
function messageOf(editor) {
   return editor.element.innerHTML.match(/data-role="message">([^<]*)</)[1];
}

describe('the preset editor window', () => {
   afterEach(() => {
      vi.unstubAllGlobals();
   });

   it('Save keeps a value that changed in storage after the editor showed it', async () => {
      /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
      const foundry = stubFoundry(shippedPresets());
      /** @type {object} The editor window on the torch. */
      const editor = new (createPresetEditorClass(RenderBase))();
      await editor.render();
      /** @type {object} The presets after an approved agent save set the torch's dim radius to 10. */
      const agentSaved = shippedPresets();
      agentSaved.light[0].fields.dim = 10;
      foundry.replace(agentSaved);
      editor.element.typed.alpha = '0.3';
      await click(editor, 'save');
      expect(foundry.stored().light[0].fields.dim).toBe(10);
      expect(foundry.set).not.toHaveBeenCalled();
      expect(messageOf(editor).startsWith('PRESET_STALE: ')).toBe(true);
   });

   it('disables Save while a save runs and enables it again when the save is stored', async () => {
      /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
      const foundry = stubFoundry(shippedPresets());
      /** @type {object} The editor window on the torch. */
      const editor = new (createPresetEditorClass(RenderBase))();
      await editor.render();
      editor.element.typed.alpha = '0.3';
      /** @type {{ dataset: object, disabled: boolean }} The clicked Save button. */
      const target = {
         dataset: {},
         disabled: false,
      };
      /** @type {Promise<void>} The running save. */
      const saving = editor.constructor.DEFAULT_OPTIONS.actions.save.call(editor, {}, target);
      expect(target.disabled).toBe(true);
      await editor.render();
      expect('disabled' in actionButton(editor.element.innerHTML, 'save')).toBe(true);
      await saving;
      expect(foundry.set).toHaveBeenCalledTimes(1);
      expect(target.disabled).toBe(false);
      expect('disabled' in actionButton(editor.element.innerHTML, 'save')).toBe(false);
   });

   it('keeps Save disabled while an earlier action ends and enables it when the save ends', async () => {
      /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
      const foundry = stubFoundry(shippedPresets());
      /** @type {() => void} Lets the held write of the earlier action land. */
      let release;
      /** @type {Promise<void>} Settles when the test releases the earlier action's write. */
      const held = new Promise((resolve) => {
         release = resolve;
      });
      foundry.set.mockImplementationOnce(async (moduleId, key, value) => {
         await held;
         foundry.replace(structuredClone(value));
      });
      /** @type {object} The editor window on the torch. */
      const editor = new (createPresetEditorClass(RenderBase))();
      await editor.render();
      /** @type {Promise<void>} The Reset, whose write the queue holds ahead of the Save. */
      const resetting = click(editor, 'reset');
      /** @type {{ dataset: object, disabled: boolean }} The clicked Save button. */
      const target = {
         dataset: {},
         disabled: false,
      };
      /** @type {Promise<void>} The Save, waiting in the queue behind the Reset. */
      const saving = editor.constructor.DEFAULT_OPTIONS.actions.save.call(editor, {}, target);
      release();
      await resetting;
      expect('disabled' in actionButton(editor.element.innerHTML, 'save')).toBe(true);
      await saving;
      expect(foundry.set).toHaveBeenCalledTimes(2);
      expect('disabled' in actionButton(editor.element.innerHTML, 'save')).toBe(false);
   });

   it('a Save queued behind an Add or a Duplicate stores the edits of the preset selected at the click', async () => {
      for (const action of [
         'add',
         'duplicate',
      ]) {
         /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
         const foundry = stubFoundry(shippedPresets());
         /** @type {() => void} Lets the held write of the earlier action land. */
         let release;
         /** @type {Promise<void>} Settles when the test releases the earlier action's write. */
         const held = new Promise((resolve) => {
            release = resolve;
         });
         foundry.set.mockImplementationOnce(async (moduleId, key, value) => {
            await held;
            foundry.replace(structuredClone(value));
         });
         /** @type {object} The editor window on the torch. */
         const editor = new (createPresetEditorClass(RenderBase))();
         await editor.render();
         editor.element.typed.newName = 'blue glow';
         /** @type {Promise<void>} The earlier action, whose write the queue holds ahead of the Save. */
         const earlier = click(editor, action);
         editor.element.typed.alpha = '0.3';
         /** @type {Promise<void>} The Save of the torch, waiting in the queue behind the earlier action. */
         const saving = click(editor, 'save');
         release();
         await Promise.all([
            earlier,
            saving,
         ]);
         /** @type {object} The stored presets after both actions. */
         const stored = foundry.stored();
         expect(stored.light[0].fields.alpha, action).toBe(0.3);
         expect(stored.light.at(-1).name, action).toBe('blue glow');
         expect(stored.light.at(-1).fields.alpha, action).toBe(shippedPresets().light[action === 'add' ? 7 : 0]
            .fields.alpha);
         expect(messageOf(editor), action).toBe('');
         vi.unstubAllGlobals();
      }
   });

   it('enables Save again when the save is refused', async () => {
      /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
      const foundry = stubFoundry(shippedPresets());
      /** @type {object} The editor window on the torch. */
      const editor = new (createPresetEditorClass(RenderBase))();
      await editor.render();
      editor.element.typed.alpha = '2';
      /** @type {{ dataset: object, disabled: boolean }} The clicked Save button. */
      const target = {
         dataset: {},
         disabled: false,
      };
      /** @type {Promise<void>} The running save. */
      const saving = editor.constructor.DEFAULT_OPTIONS.actions.save.call(editor, {}, target);
      expect(target.disabled).toBe(true);
      await saving;
      expect(foundry.set).not.toHaveBeenCalled();
      expect(messageOf(editor).startsWith('FIELD_INVALID: ')).toBe(true);
      expect(target.disabled).toBe(false);
      expect('disabled' in actionButton(editor.element.innerHTML, 'save')).toBe(false);
   });

   it('Save on a preset that no longer exists shows PRESET_NOT_FOUND and writes nothing', async () => {
      /** @type {object} The shipped presets plus one GM-added light preset. */
      const presets = shippedPresets();
      presets.light.push({
         name: 'blue glow',
         fields: { ...presets.light[7].fields },
      });
      /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
      const foundry = stubFoundry(presets);
      /** @type {object} The editor window. */
      const editor = new (createPresetEditorClass(RenderBase))();
      await click(editor, 'select', {
         kind: 'light',
         name: 'blue glow',
      });
      foundry.replace(shippedPresets());
      await editor.render();
      await click(editor, 'save');
      expect(foundry.set).not.toHaveBeenCalled();
      expect(messageOf(editor).startsWith('PRESET_NOT_FOUND: ')).toBe(true);
   });

   it('an editor Save and a save_preset call started together both stay stored', async () => {
      /** @type {ReturnType<typeof stubFoundry>} The Foundry stand-ins. */
      const foundry = stubFoundry(shippedPresets());
      /** @type {object} The editor window on the torch. */
      const editor = new (createPresetEditorClass(RenderBase))();
      await editor.render();
      editor.element.typed.alpha = '0.3';
      await Promise.all([
         click(editor, 'save'),
         savePresetHandler(
            {
               kind: 'light',
               name: 'candle',
               fields: ['dim=5'],
            },
            {
               core: {
                  approveChange: async () => {},
                  stopIfCancelled: () => {},
               },
            },
            {
               readPresets: () => readPresets(),
               writePresets: (next) => writePresets(next),
               animationTypes: () => ANIMATIONS,
            },
         ),
      ]);
      expect(foundry.stored().light[0].fields.alpha).toBe(0.3);
      expect(foundry.stored().light[1].fields.dim).toBe(5);
   });
});
