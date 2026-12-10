import { describe, it, expect } from 'vitest';
import { LumenError } from '~/errors.js';

describe('LumenError', () => {
   it('LumenError has its code and the message CODE: text', () => {
      /** @type {LumenError} A refusal with a short text. */
      const error = new LumenError('FIELD_INVALID', 'x');
      expect(error).toBeInstanceOf(Error);
      expect(error.code).toBe('FIELD_INVALID');
      expect(error.message).toBe('FIELD_INVALID: x');
   });

   it('cuts a long message to 256 UTF-8 bytes', () => {
      /** @type {LumenError} A refusal whose text is 600 UTF-8 bytes of two-byte characters. */
      const error = new LumenError('FIELD_INVALID', 'é'.repeat(300));
      expect(new TextEncoder().encode(error.message).length).toBeLessThanOrEqual(256);
      expect(error.message.startsWith('FIELD_INVALID: é')).toBe(true);
      expect(error.code).toBe('FIELD_INVALID');
   });
});
