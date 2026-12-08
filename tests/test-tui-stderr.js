/* test-tui-stderr.js: console.warn/console.error write to std.err; while the TUI runs that goes into the transcript, not raw onto the prompt row */
import { open } from 'std';
import { Tui } from '../lib/tui/tui.js';

const check = (what, ok) => {
  if(!ok) throw new Error(`test-tui-stderr: ${what}`);
};
const plain = s => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

const raw = [];
const err = { puts: s => void raw.push(s) };
const out = open('/tmp/phalanx-test-tui-stderr.out', 'w');
const tui = new Tui({ status: () => 'status', out, err, mouse: false });

tui.start();
tui.write('before\n');
err.puts('warning: file not found: sources.list - check the path\n');
tui.write('after\n');

const lines = tui.transcript.map(plain);
check('the warning is in the transcript between the lines', lines.join('|').startsWith('before|warning: file not found: sources.list - check the path|after'));
check('nothing went raw to the stream', raw.length === 0);

/* a line wider than the window is wrapped inside the client region, not drawn past it */
err.puts(`warning: ${'x'.repeat(300)}\n`);
check('a long warning wraps within the width', tui.transcript.map(plain).every(l => l.length <= tui.cols));

tui.close();
err.puts('after close\n');
check('after close the stream is raw again', raw.length === 1 && raw[0] === 'after close\n');

console.log('test-tui-stderr: ok');
