import { LumenError } from '~/errors.js';
import { LIGHT_KIND, MOOD_KIND, NONE } from '~/constants.js';
import { LIGHT_FIELDS, MOOD_FIELDS, parseFieldList } from '~/presets/fields.js';
import { isShipped } from '~/presets/shipped.js';
import { findPreset, queuePresetChange, readPresets, writePresets } from '~/presets/store.js';
import {
   addPreset,
   deletePreset,
   duplicatePreset,
   renamePreset,
   resetPreset,
   updatePresetFields,
} from '~/presets/editorModel.js';

/** @typedef {import('~/presets/shipped.js').Preset} Preset */
/** @typedef {import('~/presets/shipped.js').Presets} Presets */
/** @typedef {import('~/presets/fields.js').FieldSpec} FieldSpec */

/**
 * @typedef {object} EditorState
 * @property {Presets} presets - The stored presets to show.
 * @property {'light'|'mood'} kind - The kind of the selected preset.
 * @property {string} selected - The name of the selected preset.
 * @property {string[]} animationTypes - The light animation types Foundry knows.
 * @property {string} [message] - The refusal shown under the buttons.
 * @property {boolean} [saving] - Whether a Save is running; the Save button is disabled while it is.
 */

/** @type {Record<string, string>} The HTML entity of each character that markup or an attribute reads. */
const ENTITIES = {
   '&': '&amp;',
   '<': '&lt;',
   '>': '&gt;',
   '"': '&quot;',
   '\'': '&#39;',
};

/** @type {string[]} The actions of the buttons under the fields, in display order. */
const CHANGE_ACTIONS = [
   'add',
   'duplicate',
   'rename',
   'delete',
   'reset',
   'save',
];

/** @type {Record<string, string>} The language key of each change button's label. */
const ACTION_LABELS = {
   add: 'WIRETAP_LUMEN.Editor.Add',
   duplicate: 'WIRETAP_LUMEN.Editor.Duplicate',
   rename: 'WIRETAP_LUMEN.Editor.Rename',
   delete: 'WIRETAP_LUMEN.Editor.Delete',
   reset: 'WIRETAP_LUMEN.Editor.Reset',
   save: 'WIRETAP_LUMEN.Editor.Save',
};

/**
 * Escape a text for HTML content and double-quoted attribute values.
 * @param {string} text - The text to escape.
 * @returns {string} The text with & < > " and ' written as entities.
 */
function escapeHtml(text) {
   return text.replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

/**
 * Give the field table of a preset kind.
 * @param {'light'|'mood'} kind - The preset kind.
 * @returns {readonly FieldSpec[]} The light or the mood fields, in table order.
 */
function tableOf(kind) {
   return kind === LIGHT_KIND ? LIGHT_FIELDS : MOOD_FIELDS;
}

/**
 * Build the list of one kind's presets as select buttons.
 * @param {EditorState} state - The presets, the selection, the animation types and the message to show.
 * @param {'light'|'mood'} kind - The kind to list.
 * @param {(key: string) => string} localize - Gives the text of a language key.
 * @returns {string} A heading and a list of buttons.
 */
function presetList(state, kind, localize) {
   /** @type {string} The heading's language key. */
   const heading = kind === LIGHT_KIND ? 'WIRETAP_LUMEN.Editor.Lights' : 'WIRETAP_LUMEN.Editor.Moods';
   /** @type {string[]} One list item per preset, in stored order. */
   const items = state.presets[kind].map((preset) => {
      /** @type {string} The escaped preset name. */
      const name = escapeHtml(preset.name);
      /** @type {string} Whether this button is the selected preset. */
      const pressed = String(kind === state.kind && preset.name === state.selected);
      /** @type {string} The tooltip that marks a shipped preset. */
      const shippedText = escapeHtml(localize('WIRETAP_LUMEN.Editor.Shipped'));
      /** @type {string} The title attribute of a shipped preset's button, or nothing. */
      const title = isShipped(kind, preset.name) ? ` title="${shippedText}"` : '';
      return `<li><button type="button" data-action="select" data-kind="${kind}" data-name="${name}"`
         + ` aria-pressed="${pressed}"${title}>${name}</button></li>`;
   });
   return `<h3>${escapeHtml(localize(heading))}</h3><ul data-kind="${kind}">${items.join('')}</ul>`;
}

/**
 * Build the control of one field of the selected preset, named by the field key. Its label is the field's name from
 * the language file, under `WIRETAP_LUMEN.Field.<kind>.<key>`, and its hover tip is the key the tools take.
 * @param {FieldSpec} spec - The table entry of the field: its key, kind and bounds.
 * @param {number|boolean|string|null} value - The preset's value of the field.
 * @param {object} options - What every field control shares.
 * @param {'light'|'mood'} options.kind - The kind of the selected preset.
 * @param {string[]} options.animationTypes - The light animation types Foundry knows.
 * @param {(key: string) => string} options.localize - Gives the text of a language key.
 * @returns {string} A label holding the field's name and its control.
 */
function fieldControl(spec, value, { kind, animationTypes, localize }) {
   /** @type {string} The control's markup. */
   let control;
   if (spec.kind === 'boolean') {
      control = `<input type="checkbox" name="${spec.key}"${value ? ' checked' : ''}>`;
   } else if (spec.kind === 'color') {
      control = `<input type="text" name="${spec.key}" value="${escapeHtml(String(value ?? NONE))}">`;
   } else if (spec.kind === 'animation') {
      /** @type {string[]} The options: none first, then Foundry's animation types. */
      const options = [
         NONE,
         ...animationTypes,
      ].map((type) => {
         /** @type {boolean} Whether this option is the preset's value. */
         const selected = type === (value ?? NONE);
         return `<option value="${escapeHtml(type)}"${selected ? ' selected' : ''}>${escapeHtml(type)}</option>`;
      });
      control = `<select name="${spec.key}">${options.join('')}</select>`;
   } else {
      control = `<input type="number" step="any" name="${spec.key}" value="${escapeHtml(String(value))}">`;
   }
   /** @type {string} The field's localized name. */
   const name = escapeHtml(localize(`WIRETAP_LUMEN.Field.${kind}.${spec.key}`));
   return `<label title="${spec.key}">${name} ${control}</label>`;
}

/**
 * Build the editor's HTML: both preset lists, the selected preset's fields, the new name input, the change buttons
 * and the message.
 * @param {EditorState} state - The presets, the selection, the animation types and the message to show.
 * @param {(key: string) => string} localize - Gives the text of a language key of lang/en.json.
 * @returns {string} The markup; every preset name and the message are HTML-escaped.
 */
export function editorHtml(state, localize) {
   /** @type {Preset | undefined} The selected preset; missing when another window removed it. */
   const preset = findPreset(state.presets, state.kind, state.selected);
   /** @type {string[]} One control per field of the selected preset, in table order. */
   const fields = preset
      ? tableOf(state.kind).map((spec) => fieldControl(spec, preset.fields[spec.key], {
         kind: state.kind,
         animationTypes: state.animationTypes,
         localize,
      }))
      : [];
   /** @type {boolean} Whether the selected preset is one this module ships. */
   const shipped = isShipped(state.kind, state.selected);
   /** @type {Record<string, boolean>} Which change buttons are disabled. */
   const disabled = {
      rename: shipped,
      delete: shipped,
      reset: !shipped,
      save: state.saving === true,
   };
   /** @type {string[]} The change buttons in display order. */
   const buttons = CHANGE_ACTIONS.map((action) => `<button type="button" data-action="${action}"`
      + `${disabled[action] ? ' disabled' : ''}>${escapeHtml(localize(ACTION_LABELS[action]))}</button>`);
   return `<section>${presetList(state, LIGHT_KIND, localize)}${presetList(state, MOOD_KIND, localize)}</section>`
      + `<section><h3>${escapeHtml(state.selected)}</h3><div data-role="fields">${fields.join('')}</div>`
      + `<label>${escapeHtml(localize('WIRETAP_LUMEN.Editor.NewName'))} <input type="text" name="newName"></label>`
      + `<div>${buttons.join('')}</div><p data-role="message">${escapeHtml(state.message ?? '')}</p></section>`;
}

/**
 * Build the preset editor window class on Foundry's ApplicationV2. The class is built by a function so the module
 * reads ApplicationV2 only once Foundry has loaded, and a test can pass a stand-in base.
 * @param {Function} base - The class to extend, Foundry's ApplicationV2.
 * @returns {Function} The editor window class, a subclass of the given base.
 */
export function createPresetEditorClass(base) {
   /**
    * The GM's editor of the light and mood presets. It renders plain HTML and stores every change through the presets
    * setting at once; a change that the editor rules refuse shows its message and stores nothing. ApplicationV2 rules
    * it relies on, in FV/client/applications/api/application.mjs: DEFAULT_OPTIONS of each class in the chain is merged
    * in order, objects key by key (_initializeApplicationOptions, lines 437-462; #mergeApplicationOptions, lines
    * 471-484); a click on a data-action element calls options.actions[action] with `this` the application
    * (#onClickAction, lines 1954-1988, the call on line 1984); render calls _renderHTML, then _replaceHTML with its
    * result (lines 560-561).
    * @extends {ApplicationV2}
    */
   class PresetEditor extends base {
      /** @type {object} The window id, title, width and the click actions, merged over ApplicationV2's own. */
      static DEFAULT_OPTIONS = {
         id: 'wiretap-lumen-presets',
         window: { title: 'WIRETAP_LUMEN.Editor.Title' },
         position: { width: 640 },
         actions: {
            select: PresetEditor.#onSelect,
            add: PresetEditor.#onAdd,
            duplicate: PresetEditor.#onDuplicate,
            rename: PresetEditor.#onRename,
            delete: PresetEditor.#onDelete,
            reset: PresetEditor.#onReset,
            save: PresetEditor.#onSave,
         },
      };

      /** @type {'light'|'mood'} The kind of the selected preset. */
      #kind = LIGHT_KIND;

      /** @type {string} The name of the selected preset; the first light preset when the window opens. */
      #selected = readPresets().light[0].name;

      /** @type {string} The refusal of the last change, or empty after a stored change or a selection. */
      #message = '';

      /** @type {Preset | undefined} The selected preset as the last render showed it; missing when it was gone. */
      #shown;

      /** @type {boolean} Whether a Save is running; every render disables the Save button while it is. */
      #saving = false;

      /**
       * Render the editor's HTML from the stored presets and the selection.
       * @returns {Promise<string>} The editor markup.
       */
      async _renderHTML() {
         /** @type {Presets} The stored presets this render shows. */
         const presets = readPresets();
         this.#shown = findPreset(presets, this.#kind, this.#selected);
         return editorHtml(
            {
               presets,
               kind: this.#kind,
               selected: this.#selected,
               animationTypes: Object.keys(CONFIG.Canvas.lightAnimations),
               message: this.#message,
               saving: this.#saving,
            },
            game.i18n.localize.bind(game.i18n),
         );
      }

      /**
       * Put the rendered markup into the window's content element.
       * @param {string} result - The markup from _renderHTML.
       * @param {HTMLElement} content - The window's content element.
       * @returns {void}
       */
      _replaceHTML(result, content) {
         content.innerHTML = result;
      }

      /**
       * Read the text of the new name input.
       * @returns {string} The name the GM typed.
       */
      #newName() {
         return this.element.querySelector('input[name="newName"]').value;
      }

      /**
       * Run one editor change on the stored presets, store the result and render. The read and the write run in the
       * preset change queue, so a save_preset call running at the same time in this browser cannot write over the
       * change. A LumenError stores nothing and shows its message; any other error is not an editor rule and is
       * thrown on. Only the Save's own change clears the Save-running flag, before its render, so an action queued
       * ahead of the Save and ending first still draws Save disabled.
       * @param {(presets: Presets) => Presets} change - The editorModel call on the stored presets.
       * @param {(next: Presets) => string} selection - The name selected after the change.
       * @param {boolean} [endsSave=false] - Whether this change is a Save, which clears the Save-running flag when it
       * ends.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       */
      async #change(change, selection, endsSave = false) {
         try {
            /** @type {Presets} The presets after the change. */
            const next = await queuePresetChange(async () => {
               /** @type {Presets} The presets after the change, written before the queue moves on. */
               const changed = change(readPresets());
               await writePresets(changed);
               return changed;
            });
            this.#selected = selection(next);
            this.#message = '';
         } catch (error) {
            if (!(error instanceof LumenError)) {
               throw error;
            }
            this.#message = error.message;
         } finally {
            if (endsSave) {
               this.#saving = false;
            }
         }
         await this.render();
      }

      /**
       * Select the preset the clicked button names by its data-kind and data-name.
       * @param {PointerEvent} event - The click.
       * @param {HTMLElement} target - The clicked select button.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @this {PresetEditor}
       */
      static async #onSelect(event, target) {
         this.#kind = target.dataset.kind;
         this.#selected = target.dataset.name;
         this.#message = '';
         await this.render();
      }

      /**
       * Add a preset of the selected preset's kind under the new name and select it.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       * @this {PresetEditor}
       */
      static async #onAdd() {
         /** @type {string} The new preset's name. */
         const name = this.#newName();
         await this.#change((presets) => addPreset(presets, this.#kind, name), () => name);
      }

      /**
       * Copy the selected preset under the new name and select the copy.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       * @this {PresetEditor}
       */
      static async #onDuplicate() {
         /** @type {string} The copy's name. */
         const name = this.#newName();
         await this.#change((presets) => duplicatePreset(presets, this.#kind, this.#selected, name), () => name);
      }

      /**
       * Rename the selected preset to the new name and keep it selected.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       * @this {PresetEditor}
       */
      static async #onRename() {
         /** @type {string} The preset's new name. */
         const name = this.#newName();
         await this.#change((presets) => renamePreset(presets, this.#kind, this.#selected, name), () => name);
      }

      /**
       * Delete the selected preset and select the first preset of its kind.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       * @this {PresetEditor}
       */
      static async #onDelete() {
         await this.#change(
            (presets) => deletePreset(presets, this.#kind, this.#selected),
            (next) => next[this.#kind][0].name,
         );
      }

      /**
       * Restore the selected shipped preset's shipped fields.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       * @this {PresetEditor}
       */
      static async #onReset() {
         await this.#change((presets) => resetPreset(presets, this.#kind, this.#selected), () => this.#selected);
      }

      /**
       * Store the field inputs as the selected preset's fields. Each input is read as a key=value entry with the
       * reader the tools use, so the editor refuses what an agent's fields would. The save is refused when the
       * selected preset is no longer stored, or when its stored fields differ from those the last render showed, so
       * a Save never writes back a value that changed after the editor showed it. The clicked button is disabled at
       * once and every render while the save runs disables Save, so a second click does nothing: a browser dispatches
       * no click to a disabled button (HTML Living Standard, "Enabling and disabling form controls: the disabled
       * attribute"). The button is enabled again when the save ends, stored, refused or failed. The selection, the
       * shown preset and the field inputs are read at the click, because an action queued ahead of the Save renders
       * another selection before the Save's change runs.
       * @param {PointerEvent} event - The click.
       * @param {HTMLButtonElement} target - The clicked Save button.
       * @returns {Promise<void>} Resolves once the window has rendered.
       * @throws {Error} An error of the change that is not a LumenError.
       * @this {PresetEditor}
       */
      static async #onSave(event, target) {
         /** @type {'light'|'mood'} The kind of the preset selected at the click. */
         const kind = this.#kind;
         /** @type {string} The name of the preset selected at the click. */
         const selected = this.#selected;
         /** @type {Preset | undefined} The selected preset as the last render before the click showed it. */
         const shown = this.#shown;
         /** @type {readonly FieldSpec[]} The fields of the selected preset's kind. */
         const table = tableOf(kind);
         /**
          * @type {string[]} One key=value entry per field input at the click; a checkbox gives true or false. A render
          * of a preset that was gone shows no field inputs, and the Save of it is refused before the entries are read.
          */
         const entries = shown
            ? table.map((spec) => {
               /** @type {HTMLInputElement|HTMLSelectElement} The field's control. */
               const control = this.element.querySelector(`[data-role="fields"] [name="${spec.key}"]`);
               return `${spec.key}=${spec.kind === 'boolean' ? String(control.checked) : control.value}`;
            })
            : [];
         this.#saving = true;
         target.disabled = true;
         try {
            await this.#change(
               (presets) => {
                  /** @type {Preset | undefined} The stored preset of the selected name. */
                  const current = findPreset(presets, kind, selected);
                  if (!current) {
                     throw new LumenError('PRESET_NOT_FOUND', `no ${kind} preset "${selected}"`);
                  }
                  if (JSON.stringify(current) !== JSON.stringify(shown)) {
                     throw new LumenError(
                        'PRESET_STALE',
                        `preset "${selected}" changed after the editor showed it; nothing was saved. Its stored `
                           + 'fields are shown now.',
                     );
                  }
                  return updatePresetFields(
                     presets,
                     kind,
                     selected,
                     parseFieldList(entries, table, {
                        animationTypes: Object.keys(CONFIG.Canvas.lightAnimations),
                        label: selected,
                     }),
                  );
               },
               () => this.#selected,
               true,
            );
         } finally {
            target.disabled = false;
         }
      }
   }
   return PresetEditor;
}
