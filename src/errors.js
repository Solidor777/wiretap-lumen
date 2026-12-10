/** @type {number} The largest message in UTF-8 bytes; Wiretap cuts any longer error message to this size. */
const MESSAGE_MAX_BYTES = 256;

/** @type {TextEncoder} The encoder that measures message sizes in UTF-8 bytes. */
const encoder = new TextEncoder();

/**
 * Cut a text to at most `MESSAGE_MAX_BYTES` UTF-8 bytes without splitting a character.
 * @param {string} text - A message that may be longer than the limit.
 * @returns {string} The text, or its longest whole-character start that fits.
 */
function cutToBytes(text) {
   if (encoder.encode(text).length <= MESSAGE_MAX_BYTES) {
      return text;
   }
   /** @type {number} The bytes of the characters kept so far. */
   let bytes = 0;
   /** @type {string} The characters kept so far. */
   let kept = '';
   for (const char of text) {
      /** @type {number} The UTF-8 size of this character. */
      const size = encoder.encode(char).length;
      if (bytes + size > MESSAGE_MAX_BYTES) {
         break;
      }
      bytes += size;
      kept += char;
   }
   return kept;
}

/**
 * A refusal of this module. The message starts with the code and is at most 256 UTF-8 bytes, so Wiretap passes it to
 * the agent whole instead of cutting it and reporting OP_FAILED.
 * @extends {Error}
 */
export class LumenError extends Error {
   /**
    * Create a refusal.
    * @param {string} code - The short upper-case code, such as `FIELD_INVALID`.
    * @param {string} text - The short explanation that follows the code.
    */
   constructor(code, text) {
      super(cutToBytes(`${code}: ${text}`));
      /** @type {string} The refusal code. */
      this.code = code;
   }
}
