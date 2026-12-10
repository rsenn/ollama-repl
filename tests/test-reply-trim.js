/* test-reply-trim.js: a streamed reply loses blank runs at its ends, not inside */
import { replyTrimmer } from '../lib/reply-trim.js';

const run = toks => { const cut = replyTrimmer(); return toks.map(cut).join(''); };
const check = (what, got, want) => {
  if(got !== want) throw new Error(`test-reply-trim: ${what}: ${JSON.stringify(got)}`);
};

check('both ends', run(['\n\nHello ', 'world.\n', '\n']), 'Hello world.');
check('inside kept', run(['a', '\n\n', 'b\n\n']), 'a\n\nb');
check('blank first token', run(['\n', '  ', 'x']), 'x');
check('plain', run(['abc']), 'abc');
console.log('ok');
