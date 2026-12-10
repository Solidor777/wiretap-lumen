import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { SUPPORTED_API_VERSION } from '~/constants.js';
import { SHIPPED_LIGHTS, SHIPPED_MOODS } from '~/presets/shipped.js';
import { LUMEN_TOOLS } from '~/tools/index.js';
import { registerLumen } from '~/tools/register.js';

/**
 * The bound on each guide file's served size in UTF-8 bytes: 400 bytes under Wiretap's 8,000-byte default result cap
 * (`RESULT_HARD_CAP_DEFAULT_BYTES`), so a CRLF checkout or a small edit still leaves read_skill returning the text.
 * @type {number}
 */
const SERVED_MAX_BYTES = 7600;
/** @type {{ moduleId: string, name: string, files: string[] }} The skill entry the module hands Wiretap's API. */
const ENTRY = await captureSkillEntry();
/** @type {string} The guide skill file, as text. */
const SKILL = readFileSync(new URL('../../skills/wiretap-lumen/SKILL.md', import.meta.url), 'utf8');
/** @type {string} The guide skill's reference file, as text. */
const REFERENCE = readFileSync(new URL('../../skills/wiretap-lumen/reference.md', import.meta.url), 'utf8');
/** @type {string[]} The lines of SKILL.md. */
const LINES = SKILL.split(/\r?\n/);
/** @type {number} The index of the closing frontmatter fence. */
const FENCE_END = LINES.indexOf('---', 1);
/** @type {string[]} The frontmatter lines between the fences. */
const FRONT = LINES.slice(1, FENCE_END);
/** @type {string[]} The body lines after the closing fence. */
const BODY = LINES.slice(FENCE_END + 1);

/**
 * Run the module's registration against a stand-in plugin API and return the skill entry it passes to
 * `registerSkill`, so the size check covers exactly the files Wiretap reads and `read_skill` can serve.
 * @returns {Promise<{ moduleId: string, name: string, files: string[] }>} The registered skill entry.
 */
async function captureSkillEntry() {
   /** @type {{ moduleId: string, name: string, files: string[] } | undefined} The entry once registered. */
   let entry;
   await registerLumen({
      apiVersion: SUPPORTED_API_VERSION,
      registerTool: () => ({ ok: true }),
      registerSkill: async (skill) => {
         entry = skill;
         return { ok: true };
      },
   });
   return entry;
}

/**
 * Build the text `read_skill` returns for one skill file. Wiretap's client fetches the file as the Foundry server
 * serves it, so the text keeps the bytes on disk, line endings included (`src/bridge/skillFiles.js`,
 * `fetchModuleText`: `response.text()`); the sidecar rewrites the SKILL.md `name:` line to the registered name
 * `<module id>__<name>` and keeps every line ending (`shared/skills.js`, `rewriteSkillName`); `read_skill` returns
 * the stored text as one text item (`server/skillTool.ts`, `textResult(found.text)`), and the result enforcer
 * measures the UTF-8 bytes of the text items against the cap (`server/resultBudget.ts`, `enforce`).
 * @param {string} path - The file's path relative to the module folder.
 * @returns {string} The text `read_skill` returns for it.
 */
function servedText(path) {
   /** @type {string} The file's text as on disk. */
   const text = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
   if (!path.endsWith('/SKILL.md')) {
      return text;
   }
   return text.replace(/^name:.*$/m, `name: ${ENTRY.moduleId}__${ENTRY.name}`);
}

describe('the guide skill', () => {
   it('has frontmatter with a name and a one-line description and no allowed-tools', () => {
      expect(LINES[0]).toBe('---');
      expect(FRONT).toHaveLength(2);
      expect(FRONT[0]).toBe('name: wiretap-lumen');
      expect(FRONT[1]).toMatch(/^description: \S/);
      expect(FRONT.some((line) => /allowed-tools|hooks/.test(line))).toBe(false);
   });

   it.each(ENTRY.files)('serves %s within 7600 bytes', (path) => {
      expect(Buffer.byteLength(servedText(path), 'utf8')).toBeLessThanOrEqual(SERVED_MAX_BYTES);
   });

   it('SKILL.md body stays within 120 lines', () => {
      expect(BODY.length).toBeLessThanOrEqual(120);
   });

   it('names every tool by its full MCP name', () => {
      expect(LUMEN_TOOLS.map((tool) => tool.definition.name)).toEqual([
         'place_lights',
         'find_lights',
         'edit_lights',
         'set_mood',
         'save_preset',
      ]);
      for (const tool of LUMEN_TOOLS) {
         expect(SKILL).toContain(`mcp__wiretap__wiretap-lumen__${tool.definition.name}`);
      }
   });

   it('names view_scene with the lights overlay for checking the result', () => {
      expect(SKILL).toContain('mcp__wiretap__view_scene');
      // The bare word "lights" is already in the lumen tool names, so the overlay is pinned in the argument form
      // view_scene takes: an `overlays` array holding 'lights' (Wiretap's src/bridge/scripts/viewDefinitions.js).
      expect(SKILL).toMatch(/overlays: \[[^\]]*'lights'[^\]]*\]/);
   });

   it('names every shipped light preset and mood', () => {
      for (const preset of [
         ...SHIPPED_LIGHTS,
         ...SHIPPED_MOODS,
      ]) {
         expect(`${SKILL}\n${REFERENCE}`, preset.name).toContain(preset.name);
      }
   });

   it('tells the agent to change an existing preset only when the user asks', () => {
      expect(SKILL).toContain('only when the user asks');
   });

   it('explains the key=value fields, the where filters and window inside points', () => {
      for (const text of [
         'key=value',
         'region=',
         'near=',
         'ROOM_SIDE_NEEDED',
         'inside',
      ]) {
         expect(REFERENCE).toContain(text);
      }
   });
});
