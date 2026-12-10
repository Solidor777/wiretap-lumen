import { describe, it, expect, vi, afterEach } from 'vitest';
import { LUMEN_TOOLS } from '~/tools/index.js';
import { registerLumen } from '~/tools/register.js';

/** @type {object} The skill input the module registers. */
const SKILL_INPUT = {
   moduleId: 'wiretap-lumen',
   name: 'lumen',
   files: [
      'skills/wiretap-lumen/SKILL.md',
      'skills/wiretap-lumen/reference.md',
   ],
};

/** @type {object[]} Two fake tools. */
const TOOLS = [
   {
      definition: {
         name: 'one',
         version: '1.0.0',
      },
      handler: () => 1,
   },
   {
      definition: {
         name: 'two',
         version: '1.0.0',
      },
      handler: () => 2,
   },
];

afterEach(() => {
   vi.restoreAllMocks();
});

describe('registerLumen', () => {
   it('registers the five tools with the module id and their handlers, then the guide skill', async () => {
      /** @type {string[]} The calls in order. */
      const calls = [];
      /** @type {object[]} The tool inputs seen. */
      const seen = [];
      /** @type {object[]} The skill inputs seen. */
      const skills = [];
      /** @type {object} The fake API. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => {
            calls.push(input.name);
            seen.push(input);
            return {
               ok: true,
               name: `wiretap-lumen__${input.name}`,
            };
         },
         registerSkill: async (input) => {
            calls.push('skill');
            skills.push(input);
            return {
               ok: true,
               name: 'wiretap-lumen__lumen',
            };
         },
      };
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerLumen(api);
      expect(calls).toEqual([
         'place_lights',
         'find_lights',
         'edit_lights',
         'set_mood',
         'save_preset',
         'skill',
      ]);
      for (const [index, tool] of LUMEN_TOOLS.entries()) {
         expect(seen[index]).toMatchObject({
            ...tool.definition,
            moduleId: 'wiretap-lumen',
         });
         expect(seen[index].handler).toBe(tool.handler);
      }
      expect(skills).toEqual([SKILL_INPUT]);
      expect(result.tools).toHaveLength(5);
      expect(result.skill).toEqual({
         ok: true,
         name: 'wiretap-lumen__lumen',
      });
   });

   it('warns and registers nothing on another API version', async () => {
      /** @type {import('vitest').MockInstance} The console spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      /** @type {import('vitest').Mock} The tool spy. */
      const registerTool = vi.fn();
      /** @type {import('vitest').Mock} The skill spy. */
      const registerSkill = vi.fn();
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerLumen({
         apiVersion: 2,
         registerTool,
         registerSkill,
      }, TOOLS);
      expect(registerTool).not.toHaveBeenCalled();
      expect(registerSkill).not.toHaveBeenCalled();
      expect(result).toEqual({
         tools: [],
         skill: null,
      });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toContain('Wiretap plugin API version 2 is not supported');
      expect(spy.mock.calls[0][0]).toContain('supports version 1');
   });

   it('warns about a refused tool and a refused skill and goes on', async () => {
      /** @type {import('vitest').MockInstance} The console spy. */
      const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      /** @type {string[]} The names offered. */
      const names = [];
      /** @type {object} The fake API refusing the first tool and the skill. */
      const api = {
         apiVersion: 1,
         registerTool: (input) => {
            names.push(input.name);
            return input.name === 'one' ? {
               ok: false,
               reason: 'bad',
            } : {
               ok: true,
               name: input.name,
            };
         },
         registerSkill: async () => ({
            ok: false,
            reason: 'bad file',
         }),
      };
      /** @type {{ tools: object[], skill: object | null }} The outcomes. */
      const result = await registerLumen(api, TOOLS);
      expect(names).toEqual([
         'one',
         'two',
      ]);
      expect(result.tools).toHaveLength(2);
      expect(result.skill).toEqual({
         ok: false,
         reason: 'bad file',
      });
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy.mock.calls[0][0]).toContain('Wiretap refused one: bad');
      expect(spy.mock.calls[1][0]).toContain('Wiretap refused the lumen skill: bad file');
   });
});
