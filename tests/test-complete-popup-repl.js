/* test-complete-popup-repl.js: Tab twice on an empty line opens the bounded box instead of printing the list;
   Tab moves, Enter takes, Esc closes. Headless: the Tui draws into a file. */
import { open } from 'std';
import { ChatREPL } from '../lib/tui/chat-repl.js';
import { Tui } from '../lib/tui/tui.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-complete-popup-repl: ${what}`);
};

const path = `${process.env.TMPDIR ?? '/tmp'}/phalanx-test-cpr-${Date.now()}.out`;
const repl = new ChatREPL('m', () => {}, '/tmp', () => false, `${path}.hist`);
const tui = new Tui({ status: () => 'status', out: open(path, 'w'), mouse: false });
tui.start();
repl.tui = tui;

repl.handleKey('\t');
repl.handleKey('\t');
check('the box is open', repl.compOpen);
check('the overlay is bounded', tui.overlay.lines.length <= 12);

repl.handleKey('\t');
repl.handleKey('\x1b');
check('Esc closes it', !repl.compOpen && repl.cmd === '');

repl.handleKey('\t');
repl.handleKey('\t');
repl.handleKey('\r');
check('Enter takes the candidate', !repl.compOpen && repl.cmd.length > 0);

console.log('test-complete-popup-repl: ok');
