/** @type {string} The prefix of every line this module logs. */
const PREFIX = 'Wiretap Lumen | ';

/**
 * Write a warning line to the browser console. This is the module's one console sink.
 * @param {string} message - The warning text.
 * @returns {void}
 */
export function warn(message) {
   console.warn(`${PREFIX}${message}`);
}
