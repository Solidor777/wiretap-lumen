import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** @type {URL} The repository root folder. */
const ROOT = new URL('../../', import.meta.url);

/**
 * Read a JSON file of the repository root.
 * @param {string} name - The file name.
 * @returns {object} The parsed file.
 */
function readRootJson(name) {
   return JSON.parse(readFileSync(new URL(name, ROOT), 'utf8'));
}

describe('module.json', () => {
   it('requires Wiretap 0.0.2 or later, the version that ships ctx.core.approveChange', () => {
      expect(readRootJson('module.json').relationships.requires).toEqual([
         {
            id: 'wiretap',
            type: 'module',
            compatibility: { minimum: '0.0.2' },
         },
      ]);
   });

   it('loads dist/index.js and the English texts', () => {
      /** @type {object} The parsed manifest. */
      const manifest = readRootJson('module.json');
      expect(manifest.esmodules).toEqual(['dist/index.js']);
      expect(manifest.languages[0].path).toBe('lang/en.json');
   });

   it('names the same version as package.json', () => {
      expect(readRootJson('module.json').version).toBe('0.0.1');
      expect(readRootJson('package.json').version).toBe('0.0.1');
   });
});
