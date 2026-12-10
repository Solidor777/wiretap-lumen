import { describe, it, expect } from 'vitest';
import { LUMEN_TOOLS } from '~/tools/index.js';

/** @type {number} Wiretap's listed-definition guideline in UTF-8 bytes (its `DEFINITION_MAX_BYTES`). */
const DEFINITION_MAX_BYTES = 800;

/** @type {number} Wiretap's description target in characters; a longer description logs a registry warning. */
const DESCRIPTION_MAX_CHARS = 160;

/** @type {number} The largest safe integer, the bound Wiretap lists for an integer that declares none. */
const SAFE_INTEGER_MAX = Number.MAX_SAFE_INTEGER;

/** @type {TextEncoder} Measures UTF-8 byte lengths. */
const ENCODER = new TextEncoder();

/**
 * Build the listed form of one schema node as Wiretap lists it. Mirrors `listedNode` of Wiretap's
 * `shared/schemaValidate.js` (line 735): the type, the bounds and items of each type, and the description of a
 * property only, since the sidecar's listing drops the description of any other node.
 * @param {Record<string, unknown>} node - A schema node.
 * @returns {Record<string, unknown>} The listed form.
 */
function listedNode(node) {
   /** @type {Record<string, unknown>} The listed form under construction. */
   const listed = { type: node.type };
   /**
    * Copy a keyword the node declares.
    * @param {string} keyword - The schema keyword whose value is copied when the node has it.
    * @returns {void}
    */
   const copy = (keyword) => {
      if (node[keyword] !== undefined) {
         listed[keyword] = node[keyword];
      }
   };
   switch (node.type) {
      case 'string':
         if (node.enum !== undefined) {
            copy('enum');
         } else {
            copy('minLength');
            copy('maxLength');
         }
         break;
      case 'number':
         copy('minimum');
         copy('maximum');
         break;
      case 'integer':
         listed.minimum = node.minimum ?? -SAFE_INTEGER_MAX;
         listed.maximum = node.maximum ?? SAFE_INTEGER_MAX;
         break;
      case 'array':
         listed.items = listedNode(node.items);
         copy('minItems');
         copy('maxItems');
         break;
      case 'object': {
         /** @type {Record<string, Record<string, unknown>>} The listed properties. */
         const properties = {};
         /** @type {Record<string, Record<string, unknown>>} The declared properties. */
         const declared = node.properties ?? {};
         for (const name of Object.keys(declared)) {
            properties[name] = listedNode(declared[name]);
            if (declared[name].description !== undefined) {
               properties[name].description = declared[name].description;
            }
         }
         listed.properties = properties;
         /** @type {string[]} The required names. */
         const required = node.required ?? [];
         if (required.length > 0) {
            listed.required = required;
         }
         if (node.additionalProperties === false) {
            listed.additionalProperties = false;
         }
         break;
      }
      default:
         break;
   }
   return listed;
}

/**
 * Measure a tool's listed definition as Wiretap measures it for its 800-byte guideline. Mirrors Wiretap's client
 * registry (`src/bridge/scripts/registry.js` line 208): `definitionBytes` (`shared/scripts.js` line 343) of the
 * full plugin name `<moduleId>__<name>`, the description and the listed schema that `compileSchema`
 * (`shared/schemaValidate.js` line 918) builds: the draft-07 `$schema` line followed by the listed root node.
 * @param {{ name: string, description: string, inputSchema: Record<string, unknown> }} definition - A tool definition.
 * @returns {number} The UTF-8 bytes Wiretap measures.
 */
function listedBytes(definition) {
   return ENCODER.encode(
      JSON.stringify({
         name: `wiretap-lumen__${definition.name}`,
         description: definition.description,
         inputSchema: {
            $schema: 'http://json-schema.org/draft-07/schema#',
            ...listedNode(definition.inputSchema),
         },
      }),
   ).length;
}

/**
 * List the paths of the array schemas that declare no `maxItems`. Mirrors `compileArray` of Wiretap's
 * `shared/schemaValidate.js` (line 533), which logs the registry warning "an array schema declares no maxItems" for
 * any such array of a tool outside its `UNCAPPED_LIST_TOOLS`; no lumen tool is in that list.
 * @param {Record<string, unknown>} node - A schema node.
 * @param {string} path - The node's dotted path, `[]` marking an array's items.
 * @returns {string[]} The paths of the uncapped arrays at or below the node.
 */
function uncappedArrays(node, path) {
   if (node.type === 'array') {
      return [
         ...(node.maxItems === undefined ? [path] : []),
         ...uncappedArrays(node.items, `${path}[]`),
      ];
   }
   if (node.type === 'object') {
      return Object.entries(node.properties ?? {}).flatMap(([name, child]) => {
         return uncappedArrays(child, path === '' ? name : `${path}.${name}`);
      });
   }
   return [];
}

/** @type {{ type: 'string' }} A string schema. */
const S = { type: 'string' };

/** @type {{ type: 'number' }} A number schema. */
const N = { type: 'number' };

/** @type {{ type: 'boolean' }} A boolean schema. */
const B = { type: 'boolean' };

/** @type {Record<string, Record<string, unknown>>} The agreed input schema of each tool, by name. */
const SCHEMAS = {
   place_lights: {
      type: 'object',
      properties: {
         scene: S,
         level: S,
         lights: {
            type: 'array',
            items: {
               type: 'object',
               properties: {
                  at: {
                     type: 'array',
                     items: N,
                     maxItems: 2,
                  },
                  preset: S,
                  fields: {
                     type: 'array',
                     items: S,
                     maxItems: 24,
                  },
                  hidden: B,
                  wall: S,
                  window: {
                     type: 'array',
                     items: N,
                     maxItems: 4,
                  },
               },
               additionalProperties: false,
            },
            maxItems: 100,
         },
      },
      required: ['lights'],
      additionalProperties: false,
   },
   find_lights: {
      type: 'object',
      properties: {
         scene: S,
         level: S,
         where: {
            type: 'array',
            items: S,
            maxItems: 5,
         },
         cursor: S,
      },
      additionalProperties: false,
   },
   edit_lights: {
      type: 'object',
      properties: {
         scene: S,
         level: S,
         lights: {
            type: 'array',
            items: S,
            maxItems: 500,
         },
         where: {
            type: 'array',
            items: S,
            maxItems: 5,
         },
         turn: {
            type: 'string',
            enum: [
               'on',
               'off',
            ],
         },
         apply: S,
         move: {
            type: 'array',
            items: N,
            maxItems: 2,
         },
         fields: {
            type: 'array',
            items: S,
            maxItems: 24,
         },
         delete: B,
         reason: S,
      },
      additionalProperties: false,
   },
   set_mood: {
      type: 'object',
      properties: {
         scene: S,
         mood: S,
         fields: {
            type: 'array',
            items: S,
            maxItems: 24,
         },
         globalLight: B,
         reason: S,
      },
      additionalProperties: false,
   },
   save_preset: {
      type: 'object',
      properties: {
         kind: {
            type: 'string',
            enum: [
               'light',
               'mood',
            ],
         },
         name: S,
         fields: {
            type: 'array',
            items: S,
            maxItems: 24,
         },
         reason: S,
      },
      required: [
         'kind',
         'name',
      ],
      additionalProperties: false,
   },
};

/** @type {object[]} The definition of every lumen tool, in registration order. */
const DEFINITIONS = LUMEN_TOOLS.map((tool) => tool.definition);

describe('tool definitions', () => {
   it('lists the five tools in order with mutates false only for find_lights', () => {
      expect(DEFINITIONS.map((definition) => [
         definition.name,
         definition.mutates,
      ])).toEqual([
         [
            'place_lights',
            true,
         ],
         [
            'find_lights',
            false,
         ],
         [
            'edit_lights',
            true,
         ],
         [
            'set_mood',
            true,
         ],
         [
            'save_preset',
            true,
         ],
      ]);
   });

   it.each(DEFINITIONS)('$name lists within 800 bytes', (definition) => {
      expect(listedBytes(definition)).toBeLessThanOrEqual(DEFINITION_MAX_BYTES);
   });

   it.each(DEFINITIONS)('$name declares a maxItems on every array', (definition) => {
      expect(uncappedArrays(definition.inputSchema, '')).toEqual([]);
   });

   it.each(DEFINITIONS)('$name has a one-line description within 160 characters', (definition) => {
      expect(definition.description).not.toMatch(/[\r\n]/);
      expect(definition.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX_CHARS);
   });

   it.each(DEFINITIONS)('$name has exactly the agreed input schema', (definition) => {
      expect(definition.inputSchema).toEqual(SCHEMAS[definition.name]);
   });

   it.each(DEFINITIONS)('$name asks for the api and a 4000-byte result budget, version 1.0.0', (definition) => {
      expect(definition.requires).toBe('api');
      expect(definition.result).toEqual({ budgetBytes: 4000 });
      expect(definition.version).toBe('1.0.0');
   });
});
