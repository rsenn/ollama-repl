/**
 * replyTrimmer: cuts blank runs at both ends of a streamed reply.
 *
 * ```js
 * const cut = replyTrimmer();
 * cut('\n\nHello ') + cut('world.\n') + cut('\n');   // 'Hello world.'
 * ```
 *
 *   boolean  keepStart  a continuation: the start goes on from shown text, so its leading blanks stay
 *   string   token      the next piece of the reply
 *
 *   returns  the part to show now; trailing whitespace is held back until more text follows, and dropped at the end
 */
export function replyTrimmer(keepStart = false) {
  let opening = !keepStart;
  let held = '';
  return token => {
    let shown = held + (opening ? token.replace(/^\s+/, '') : token);
    if(shown) opening = false;
    held = /\s+$/.exec(shown)?.[0] ?? '';
    return shown.slice(0, shown.length - held.length);
  };
}
