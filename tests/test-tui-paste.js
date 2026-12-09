/* test-tui-paste.js: a pasted block of /commands is split (all but the last run, the last stays in the input line),
   any other paste stays one multi-line prompt */
import { splitPaste } from '../lib/tui/paste.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-tui-paste: ${what}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const block = '/cd /mnt/data/Projects/physical-modelling\n/rename dsp-delegation-test\n/model agnes-2.5-flash\n/delegate add ollama/qwen3:4b-instruct docs';
check('four commands: three run, the last stays', same(splitPaste(block), { commands: ['/cd /mnt/data/Projects/physical-modelling', '/rename dsp-delegation-test', '/model agnes-2.5-flash'], rest: '/delegate add ollama/qwen3:4b-instruct docs' }));
check('CR LF and a trailing newline', same(splitPaste('/a\r\n/b\r\n'), { commands: ['/a'], rest: '/b' }));
check('blank lines are dropped', same(splitPaste('/a\n\n  /b  \n'), { commands: ['/a'], rest: '/b' }));
check('! commands count', same(splitPaste('!ls\n/help'), { commands: ['!ls'], rest: '/help' }));
check('plain text stays one prompt', splitPaste('fix the bug\nin lib/x.js') === null);
check('a prompt with one command-looking line stays one prompt', splitPaste('/cd /tmp\nthen list the files') === null && splitPaste('explain\n/cd /tmp') === null);
check('one line is not split', splitPaste('/cd /tmp') === null && splitPaste('') === null && splitPaste(undefined) === null);

console.log('test-tui-paste: ok');
