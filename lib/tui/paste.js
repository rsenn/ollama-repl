/**
 * paste: what a bracketed paste of several lines becomes (doc/ARCHITECTURE.md, "Paste").
 *
 * ```js
 * splitPaste('/cd /tmp\n/rename x\n/model a')  // { commands: ['/cd /tmp', '/rename x'], rest: '/model a' }
 * splitPaste('fix this\nand that')               // null: one multi-line prompt, inserted as it is
 * ```
 *
 * A block whose every non-empty line starts with / or ! is a list of commands: all lines but the last are run in
 * order (queued behind a running request), the last stays in the input line for the user to look at and send.
 */

/** { commands, rest } for a pasted block of commands, null for anything else (one line, or a prompt) */
export function splitPaste(text) {
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(l => l.trimEnd())
    .filter(l => l.trim() !== '');

  if(lines.length < 2 || !lines.every(l => /^\s*[/!]/.test(l))) return null;

  return { commands: lines.slice(0, -1).map(l => l.trim()), rest: lines.at(-1).trim() };
}
