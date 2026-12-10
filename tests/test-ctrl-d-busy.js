/* test-ctrl-d-busy.js: Ctrl-D on an empty line while a request runs force-quits (status 1, "force quit" line);
   idle it is the base behaviour. The force quit ends the process, so the check runs in a child. */
import { popen, getenv, out } from 'std';
import { ChatREPL } from '../lib/tui/chat-repl.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-ctrl-d-busy: ${what}`);
};

if(scriptArgs.includes('child')) {
  const repl = new ChatREPL('m', () => new Promise(() => {}), '/tmp', () => false, `${getenv('TMPDIR') ?? '/tmp'}/phalanx-test-ctrl-d.hist`);
  repl.handleCmd('hello'); /* onLine never settles: busy */
  check('busy', repl.busy);
  repl.controlD();
  out.puts('NOT-QUIT\n');
  out.flush();
} else {
  const p = popen(`qjsm ${scriptArgs[0]} child 2>&1`, 'r');
  const text = p.readAsString();
  const status = p.close();
  check(`exit status 1 (got ${status}: ${text})`, status === 256); /* wait status: 1 << 8 */
  check(`"force quit" line (${text})`, text.includes('force quit (Ctrl-D while a request runs)'));
  check('nothing ran after it', !text.includes('NOT-QUIT'));
  console.log('test-ctrl-d-busy: ok');
}
