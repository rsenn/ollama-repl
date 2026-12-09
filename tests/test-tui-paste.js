/* test-tui-paste.js: a pasted block starts with /commands (one line each, run in order), the first other line starts the
   multi-line prompt that is sent last; a block of only commands leaves the last in the input line; other text stays one prompt */
import { splitPaste } from '../lib/tui/paste.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-tui-paste: ${what}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const four = '/cd /mnt/data/Projects/physical-modelling\n/rename dsp-delegation-test\n/model agnes-2.5-flash\n/delegate add ollama/qwen3:4b-instruct docs';
check('only commands: the last stays in the input line', same(splitPaste(four), { commands: ['/cd /mnt/data/Projects/physical-modelling', '/rename dsp-delegation-test', '/model agnes-2.5-flash'], rest: '/delegate add ollama/qwen3:4b-instruct docs', prompt: null }));

const shot = '/cd /mnt/data/Projects/physical-modelling\n/rename dsp-delegation-test\n/system You are an expert...\nTask: I need an overview...\n1. First, use `run_command`...\n\n   2. then list';
const s = splitPaste(shot);
check('the screenshot block: three commands, the rest is the prompt', same(s.commands, ['/cd /mnt/data/Projects/physical-modelling', '/rename dsp-delegation-test', '/system You are an expert...']) && s.rest === '');
check('the prompt keeps its lines, blank line and indentation', s.prompt === 'Task: I need an overview...\n1. First, use `run_command`...\n\n   2. then list');
check('/system is one line, its text never swallows the prompt', s.commands[2] === '/system You are an expert...' && !s.prompt.includes('/system'));

check('a command line inside the prompt stays prompt text', splitPaste('/cd /tmp\nTask: x\n/not a command here').prompt === 'Task: x\n/not a command here');
check('CR LF, a trailing newline and blank lines before the prompt', same(splitPaste('/a\r\n\r\nTask\r\n'), { commands: ['/a'], rest: '', prompt: 'Task' }));
check('! commands count', same(splitPaste('!ls\nthen explain'), { commands: ['!ls'], rest: '', prompt: 'then explain' }));
check('text that starts with a prompt line stays one prompt', splitPaste('fix the bug\n/cd /tmp') === null && splitPaste('fix this\nand that') === null);
check('one line, or empty, is not split', splitPaste('/cd /tmp') === null && splitPaste('') === null && splitPaste(undefined) === null);

console.log('test-tui-paste: ok');
